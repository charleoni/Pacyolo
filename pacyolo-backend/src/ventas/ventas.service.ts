import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash } from 'crypto';
import { Repository, DataSource, Like } from 'typeorm';
import {
  FacturaVenta,
  TipoFacturaVenta,
  CondicionPagoVenta,
  EstadoFacturaVenta,
} from './entities/factura-venta.entity.js';
import { FacturaVentaLinea } from './entities/factura-venta-linea.entity.js';
import {
  NotaCreditoVenta,
  NotaCreditoVentaLinea,
  MotivoNotaCredito,
  TipoReembolsoNotaCredito,
} from './entities/nota-credito-venta.entity.js';
import { PosCuentaEspera } from './entities/pos-cuenta-espera.entity.js';
import { ResolucionDian } from './entities/resolucion-dian.entity.js';
import { DocumentoComercialB2B, DocumentoComercialB2BLinea } from './entities/documento-b2b.entity.js';
import {
  NotaDebitoVenta,
  EstadoNotaDebitoVenta,
} from './entities/nota-debito-venta.entity.js';
import { Empresa } from '../empresas/entities/empresa.entity.js';
import { Articulo, TipoArticulo } from '../inventarios/entities/articulo.entity.js';
import { SaldoBodega } from '../inventarios/entities/saldo-bodega.entity.js';
import { KardexMovimiento } from '../inventarios/entities/kardex-movimiento.entity.js';
import { LoteArticulo } from '../inventarios/entities/lote-articulo.entity.js';
import { PresentacionArticulo } from '../inventarios/entities/presentacion-articulo.entity.js';
import { ComboComponente } from '../inventarios/entities/combo-componente.entity.js';
import { Bodega } from '../parametros/entities/bodega.entity.js';
import { Tercero } from '../terceros/entities/tercero.entity.js';
import { PucCuenta, ClaseCuenta } from '../puc/entities/puc.entity.js';
import { CuentaPorCobrar, EstadoCuentaPorCobrar } from '../cxc/entities/cuenta-por-cobrar.entity.js';
import { RecaudoCxc, MetodoRecaudo } from '../cxc/entities/recaudo-cxc.entity.js';
import { AsientosService } from '../asientos/asientos.service.js';
import { AuditoriaService } from '../auditoria/auditoria.service.js';
import { TipoComprobante } from '../asientos/entities/asiento.entity.js';
import {
  CreateFacturaVentaDto,
  CreateNotaCreditoDto,
  UpsertPosCuentaEsperaDto,
  CreateResolucionDianDto,
  CreateDocumentoB2BDto,
  ConvertirDocumentoB2BDto,
  CreateNotaDebitoDto,
} from './dto/ventas.dto.js';
import {
  calcularCufeDianUbl,
  construirXmlUbl21Factura,
  generarQrDianUrl,
} from './ventas-ubl.helper.js';

@Injectable()
export class VentasService {
  constructor(
    @InjectRepository(FacturaVenta)
    private readonly facturaRepo: Repository<FacturaVenta>,
    @InjectRepository(FacturaVentaLinea)
    private readonly lineaRepo: Repository<FacturaVentaLinea>,
    @InjectRepository(NotaCreditoVenta)
    private readonly ncRepo: Repository<NotaCreditoVenta>,
    @InjectRepository(NotaCreditoVentaLinea)
    private readonly ncLineaRepo: Repository<NotaCreditoVentaLinea>,
    @InjectRepository(Articulo)
    private readonly articuloRepo: Repository<Articulo>,
    @InjectRepository(SaldoBodega)
    private readonly saldoBodegaRepo: Repository<SaldoBodega>,
    @InjectRepository(KardexMovimiento)
    private readonly kardexRepo: Repository<KardexMovimiento>,
    @InjectRepository(Bodega)
    private readonly bodegaRepo: Repository<Bodega>,
    @InjectRepository(Tercero)
    private readonly terceroRepo: Repository<Tercero>,
    @InjectRepository(PucCuenta)
    private readonly pucRepo: Repository<PucCuenta>,
    @InjectRepository(CuentaPorCobrar)
    private readonly cxcRepo: Repository<CuentaPorCobrar>,
    @InjectRepository(RecaudoCxc)
    private readonly recaudoRepo: Repository<RecaudoCxc>,
    private readonly asientosService: AsientosService,
    private readonly auditoriaService: AuditoriaService,
    private readonly dataSource: DataSource,
    @Optional()
    @InjectRepository(PosCuentaEspera)
    private readonly esperaRepo?: Repository<PosCuentaEspera>,
    @Optional()
    @InjectRepository(LoteArticulo)
    private readonly loteRepo?: Repository<LoteArticulo>,
    @Optional()
    @InjectRepository(PresentacionArticulo)
    private readonly presentacionRepo?: Repository<PresentacionArticulo>,
    @Optional()
    @InjectRepository(ComboComponente)
    private readonly comboRepo?: Repository<ComboComponente>,
    @Optional()
    @InjectRepository(ResolucionDian)
    private readonly resolucionRepo?: Repository<ResolucionDian>,
    @Optional()
    @InjectRepository(DocumentoComercialB2B)
    private readonly b2bRepo?: Repository<DocumentoComercialB2B>,
    @Optional()
    @InjectRepository(DocumentoComercialB2BLinea)
    private readonly b2bLineaRepo?: Repository<DocumentoComercialB2BLinea>,
    @Optional()
    @InjectRepository(Empresa)
    private readonly empresaRepo?: Repository<Empresa>,
    @Optional()
    @InjectRepository(NotaDebitoVenta)
    private readonly ndRepo?: Repository<NotaDebitoVenta>,
  ) {}

  async listarFacturas(empresaId: string, search?: string): Promise<FacturaVenta[]> {
    const qb = this.facturaRepo
      .createQueryBuilder('f')
      .leftJoinAndSelect('f.cliente', 'c')
      .leftJoinAndSelect('f.asiento', 'a')
      .leftJoinAndSelect('f.asiento_costo', 'ac')
      .leftJoinAndSelect('f.lineas', 'l')
      .leftJoinAndSelect('l.articulo', 'art')
      .leftJoinAndSelect('l.bodega', 'b')
      .where('f.empresa_id = :empresaId', { empresaId });

    if (search && search.trim()) {
      qb.andWhere(
        '(f.consecutivo ILIKE :search OR c.razon_social ILIKE :search OR c.numero_identificacion ILIKE :search)',
        { search: `%${search.trim()}%` },
      );
    }

    return await qb.orderBy('f.created_at', 'DESC').getMany();
  }

  async obtenerFacturaPorId(empresaId: string, id: string): Promise<FacturaVenta> {
    const factura = await this.facturaRepo
      .createQueryBuilder('f')
      .leftJoinAndSelect('f.cliente', 'c')
      .leftJoinAndSelect('f.asiento', 'a')
      .leftJoinAndSelect('a.lineas', 'al')
      .leftJoinAndSelect('al.cuenta', 'alc')
      .leftJoinAndSelect('al.tercero', 'alt')
      .leftJoinAndSelect('f.asiento_costo', 'ac')
      .leftJoinAndSelect('ac.lineas', 'acl')
      .leftJoinAndSelect('acl.cuenta', 'aclc')
      .leftJoinAndSelect('f.lineas', 'l')
      .leftJoinAndSelect('l.articulo', 'art')
      .leftJoinAndSelect('l.bodega', 'b')
      .where('f.id = :id AND f.empresa_id = :empresaId', { id, empresaId })
      .getOne();

    if (!factura) {
      throw new NotFoundException(`Factura de venta con ID ${id} no encontrada.`);
    }

    return factura;
  }

  async emitirFactura(empresaId: string, dto: CreateFacturaVentaDto, usuario?: any): Promise<FacturaVenta> {
    // 1. Validar cliente
    const cliente = await this.terceroRepo.findOne({
      where: { id: dto.cliente_id, empresa_id: empresaId },
    });
    if (!cliente) {
      throw new NotFoundException(`El cliente seleccionado no existe en esta empresa.`);
    }

    // 2. Resolver Resolución DIAN (si aplica o existe predeterminada activa) & consecutivo
    const tipoDoc = dto.tipo_documento || TipoFacturaVenta.FACTURA_VENTA;
    let resolucionUsada: ResolucionDian | null = null;
    if (this.resolucionRepo) {
      if (dto.resolucion_dian_id) {
        resolucionUsada = await this.resolucionRepo.findOne({
          where: { id: dto.resolucion_dian_id, empresa_id: empresaId },
        });
        if (!resolucionUsada) {
          throw new NotFoundException(`La resolución DIAN '${dto.resolucion_dian_id}' no existe en esta empresa.`);
        }
      } else {
        resolucionUsada = await this.resolucionRepo.findOne({
          where: { empresa_id: empresaId, tipo_documento: tipoDoc as any, activa: true, predeterminada: true },
        });
      }
    }

    let consecutivo = '';
    if (resolucionUsada) {
      if (!resolucionUsada.activa) {
        throw new BadRequestException(`La resolución DIAN ${resolucionUsada.prefijo} está inactiva.`);
      }
      if (
        dto.fecha_emision < resolucionUsada.fecha_vigencia_desde ||
        dto.fecha_emision > resolucionUsada.fecha_vigencia_hasta
      ) {
        throw new BadRequestException(
          `La fecha de emisión (${dto.fecha_emision}) está fuera de la vigencia de la resolución ${resolucionUsada.prefijo} (${resolucionUsada.fecha_vigencia_desde} a ${resolucionUsada.fecha_vigencia_hasta}).`,
        );
      }
      const baseNum = Math.max(Number(resolucionUsada.rango_desde || 1) - 1, Number(resolucionUsada.consecutivo_actual || 0));
      const siguiente = baseNum + 1;
      if (siguiente > Number(resolucionUsada.rango_hasta || 999999)) {
        throw new BadRequestException(
          `La resolución ${resolucionUsada.prefijo} agotó su rango autorizado hasta ${resolucionUsada.rango_hasta}.`,
        );
      }
      resolucionUsada.consecutivo_actual = siguiente;
      await this.resolucionRepo!.save(resolucionUsada);
      consecutivo = `${resolucionUsada.prefijo.toUpperCase()}-${String(siguiente).padStart(4, '0')}`;
    } else {
      const prefijo = tipoDoc === TipoFacturaVenta.TIQUETE_POS ? 'POS' : 'FAC';
      const totalDocs = await this.facturaRepo.count({
        where: { empresa_id: empresaId, tipo_documento: tipoDoc },
      });
      consecutivo = `${prefijo}-${String(totalDocs + 1).padStart(4, '0')}`;
    }

    // 3. Procesar y tasar líneas
    let subtotalGeneral = 0;
    let totalDescuentosGeneral = 0;
    let totalIvaGeneral = 0;
    let totalIncGeneral = 0;
    let costoTotalGeneral = 0;

    const lineasProcesadas: Partial<FacturaVentaLinea>[] = [];
    const movimientosKardex: {
      lineaIndex: number;
      articulo: Articulo;
      bodegaId: string;
      cantidad: number;
      costoUnitario: number;
      costoTotal: number;
    }[] = [];

    // Bodega por defecto si no se especificó en líneas
    const bodegaDefault = await this.bodegaRepo.findOne({
      where: { empresa_id: empresaId, activo: true },
      order: { created_at: 'ASC' },
    });

    const stockVirtualMap = new Map<string, number>();
    const obtenerYDescontarStockVirtual = async (artObj: Articulo, targetBodId: string, reqQty: number) => {
      const kKey = `${artObj.id}::${targetBodId}`;
      let disp = stockVirtualMap.get(kKey);
      if (disp === undefined) {
        const saldoBodega = await this.saldoBodegaRepo.findOne({
          where: { articulo_id: artObj.id, bodega_id: targetBodId },
        });
        disp = Number(saldoBodega?.stock_actual ?? artObj.stock_actual ?? 0);
      }
      if (disp < reqQty - 0.0001) {
        throw new BadRequestException(
          `Stock insuficiente para el artículo [${artObj.codigo} - ${artObj.nombre}]. Disponible: ${disp}, Requerido: ${reqQty}.`,
        );
      }
      stockVirtualMap.set(kKey, Number((disp - reqQty).toFixed(4)));
    };

    for (let idxLinea = 0; idxLinea < dto.lineas.length; idxLinea++) {
      const item = dto.lineas[idxLinea];
      const art = await this.articuloRepo.findOne({
        where: { id: item.articulo_id, empresa_id: empresaId },
      });
      if (!art) {
        throw new NotFoundException(`Artículo con ID ${item.articulo_id} no encontrado.`);
      }

      let presentacionId: string | null = null;
      let presentacionNombre: string | null = null;
      let factorConversion = 1;
      if (item.presentacion_id && this.presentacionRepo) {
        const pres = await this.presentacionRepo.findOne({
          where: { id: item.presentacion_id, empresa_id: empresaId, articulo_id: art.id },
        });
        if (!pres) {
          throw new NotFoundException(`Presentación '${item.presentacion_id}' no encontrada para el artículo.`);
        }
        presentacionId = pres.id;
        presentacionNombre = pres.nombre;
        factorConversion = Number(pres.factor_conversion || 1);
      }

      const cantidad = Number(item.cantidad);
      const cantidadInventario = Number((cantidad * factorConversion).toFixed(4));
      const precioUnit = Number(item.precio_unitario);
      const descPorc = Number(item.porcentaje_descuento || 0);
      const subtotalLinea = Number((cantidad * precioUnit).toFixed(2));
      const montoDescuento = Number(((subtotalLinea * descPorc) / 100).toFixed(2));
      const baseGravable = subtotalLinea - montoDescuento;

      const tarifaIva = Number(item.tarifa_iva ?? art.tarifa_iva ?? 0);
      const montoIva = Number(((baseGravable * tarifaIva) / 100).toFixed(2));

      const tarifaInc = Number(item.tarifa_inc ?? art.tarifa_inc ?? 0);
      const montoInc = Number(((baseGravable * tarifaInc) / 100).toFixed(2));

      const totalLinea = baseGravable + montoIva + montoInc;

      let costoUnitario = 0;
      let costoLineaTotal = 0;
      let targetBodegaId: string | null = null;

      // Si es combo con componentes definidos, descontar componentes del inventario
      const componentesCombo =
        art.es_combo && this.comboRepo
          ? await this.comboRepo.find({
              where: { empresa_id: empresaId, combo_articulo_id: art.id },
              relations: { componente_articulo: true },
            })
          : [];

      if (componentesCombo.length > 0) {
        targetBodegaId = item.bodega_id || (bodegaDefault ? bodegaDefault.id : null);
        for (const comp of componentesCombo) {
          const compArt =
            comp.componente_articulo ||
            (await this.articuloRepo.findOne({ where: { id: comp.componente_articulo_id, empresa_id: empresaId } }));
          if (!compArt || compArt.tipo_articulo !== 'INVENTARIABLE') continue;
          if (!targetBodegaId) {
            throw new BadRequestException(
              `El combo [${art.codigo}] contiene componentes inventariables y requiere una bodega válida.`,
            );
          }
          const cantComp = Number((Number(comp.cantidad) * cantidadInventario).toFixed(4));
          await obtenerYDescontarStockVirtual(compArt, targetBodegaId, cantComp);
          const cuComp = Number(compArt.costo_promedio || 0);
          const ctComp = Number((cuComp * cantComp).toFixed(2));
          costoLineaTotal = Number((costoLineaTotal + ctComp).toFixed(2));
          movimientosKardex.push({
            lineaIndex: idxLinea,
            articulo: compArt,
            bodegaId: targetBodegaId,
            cantidad: cantComp,
            costoUnitario: cuComp,
            costoTotal: ctComp,
          });
        }
        costoUnitario = cantidad > 0 ? Number((costoLineaTotal / cantidad).toFixed(2)) : 0;
        costoTotalGeneral = Number((costoTotalGeneral + costoLineaTotal).toFixed(2));
      } else if (art.tipo_articulo === 'INVENTARIABLE' && !dto.reutilizar_salida_remision) {
        targetBodegaId = item.bodega_id || (bodegaDefault ? bodegaDefault.id : null);
        if (!targetBodegaId) {
          throw new BadRequestException(
            `El artículo inventariable [${art.codigo}] requiere una bodega válida para la salida de stock.`,
          );
        }

        await obtenerYDescontarStockVirtual(art, targetBodegaId, cantidadInventario);

        const cuBase = Number(art.costo_promedio || 0);
        costoLineaTotal = Number((cuBase * cantidadInventario).toFixed(2));
        costoUnitario = cantidad > 0 ? Number((costoLineaTotal / cantidad).toFixed(2)) : cuBase;
        costoTotalGeneral = Number((costoTotalGeneral + costoLineaTotal).toFixed(2));

        movimientosKardex.push({
          lineaIndex: idxLinea,
          articulo: art,
          bodegaId: targetBodegaId,
          cantidad: cantidadInventario,
          costoUnitario: cuBase,
          costoTotal: costoLineaTotal,
        });
      }

      subtotalGeneral += subtotalLinea;
      totalDescuentosGeneral += montoDescuento;
      totalIvaGeneral += montoIva;
      totalIncGeneral += montoInc;

      lineasProcesadas.push({
        articulo_id: art.id,
        bodega_id: targetBodegaId,
        cantidad,
        precio_unitario: precioUnit,
        porcentaje_descuento: descPorc,
        monto_descuento: montoDescuento,
        tarifa_iva: tarifaIva,
        monto_iva: montoIva,
        tarifa_inc: tarifaInc,
        monto_inc: montoInc,
        subtotal: subtotalLinea,
        total: totalLinea,
        costo_unitario: costoUnitario,
        costo_total: costoLineaTotal,
        presentacion_id: presentacionId,
        presentacion_nombre: presentacionNombre,
        factor_conversion: factorConversion,
        nota_linea: item.nota_linea?.trim() || null,
      });
    }

    const propina = Number(dto.propina || 0);
    const retefuente = Number(dto.retefuente || 0);
    const reteica = Number(dto.reteica || 0);
    const reteiva = Number(dto.reteiva || 0);
    const totalRetenciones = retefuente + reteica + reteiva;

    const totalFactura = Number(
      (subtotalGeneral - totalDescuentosGeneral + totalIvaGeneral + totalIncGeneral + propina - totalRetenciones).toFixed(2),
    );

    // 3b. Validar Cupo de Crédito / Fiado Rápido si hay saldo a crédito
    let porcionCredito = 0;
    if (dto.pagos_mixtos && dto.pagos_mixtos.length > 0) {
      porcionCredito = dto.pagos_mixtos
        .filter((p) => p.medio === 'CREDITO')
        .reduce((s, p) => s + Number(p.monto || 0), 0);
    } else if ((dto.condicion_pago || CondicionPagoVenta.CONTADO) === CondicionPagoVenta.CREDITO) {
      porcionCredito = totalFactura;
    }

    if (porcionCredito > 0.01 && (cliente as any).aplica_cupo_credito) {
      const cupoAutorizado = Number((cliente as any).cupo_credito || 0);
      const rawSaldo = await this.cxcRepo
        .createQueryBuilder('cxc')
        .where('cxc.empresa_id = :empresaId AND cxc.tercero_id = :clienteId', {
          empresaId,
          clienteId: cliente.id,
        })
        .andWhere('cxc.estado != :anulada', { anulada: EstadoCuentaPorCobrar.ANULADA })
        .select('COALESCE(SUM(cxc.saldo_pendiente), 0)', 'suma')
        .getRawOne()
        .catch(() => ({ suma: 0 }));

      const saldoActual = Number(rawSaldo?.suma || 0);
      const disponible = Math.max(0, Number((cupoAutorizado - saldoActual).toFixed(2)));
      if (saldoActual + porcionCredito > cupoAutorizado + 0.01) {
        throw new BadRequestException(
          `El cliente '${cliente.razon_social || cliente.nombre_completo}' excede su cupo de fiado/crédito. Cupo autorizado: $${cupoAutorizado.toLocaleString('es-CO')}, Cartera actual: $${saldoActual.toLocaleString('es-CO')}, Disponible: $${disponible.toLocaleString('es-CO')}, Solicitado: $${porcionCredito.toLocaleString('es-CO')}.`,
        );
      }
    }

    // 3c. Calcular CUFE SHA-384 + QR (soporte nativo incluso sin autorización DIAN previa)
    const empresaObj = this.empresaRepo
      ? await this.empresaRepo.findOne({ where: { id: empresaId } }).catch(() => null)
      : null;
    const ambienteResolucion = resolucionUsada?.ambiente || 'SIN_AUTORIZACION';
    const cufe = calcularCufeDianUbl({
      numeroFactura: consecutivo,
      fechaEmision: dto.fecha_emision,
      horaEmision: '12:00:00-05:00',
      subtotalSinImpuestos: Number((subtotalGeneral - totalDescuentosGeneral).toFixed(2)),
      valorIva: totalIvaGeneral,
      valorInc: totalIncGeneral,
      totalFactura,
      nitEmisor: empresaObj?.nit || '900000000',
      docAdquiriente: cliente.numero_identificacion,
      claveTecnica: resolucionUsada?.clave_tecnica,
      ambiente: ambienteResolucion,
    });
    const qrUrl = generarQrDianUrl(cufe, ambienteResolucion);
    const estadoDian =
      ambienteResolucion === 'PRODUCCION'
        ? 'LISTA_UBL'
        : ambienteResolucion === 'PRUEBAS_HABILITACION'
          ? 'ENVIADA_HABILITACION'
          : 'SIN_AUTORIZACION';

    // 4. Iniciar transacción atómica para guardar factura, kardex y asientos contables
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      // 4.1 Crear entidad factura
      const factura = queryRunner.manager.create(FacturaVenta, {
        empresa_id: empresaId,
        consecutivo,
        tipo_documento: tipoDoc,
        cliente_id: cliente.id,
        fecha_emision: dto.fecha_emision,
        fecha_vencimiento: dto.fecha_vencimiento,
        condicion_pago: dto.condicion_pago || CondicionPagoVenta.CONTADO,
        medio_pago: dto.medio_pago || 'EFECTIVO',
        subtotal: subtotalGeneral,
        total_descuentos: totalDescuentosGeneral,
        total_iva: totalIvaGeneral,
        total_inc: totalIncGeneral,
        propina,
        retefuente,
        reteica,
        reteiva,
        total_factura: totalFactura,
        costo_total_ventas: costoTotalGeneral,
        caja_mayor_id: dto.caja_mayor_id || null,
        turno_caja_id: dto.turno_caja_id || null,
        monto_recibido: dto.monto_recibido ?? null,
        estado: EstadoFacturaVenta.EMITIDA,
        observaciones: dto.observaciones,
        resolucion_dian_id: resolucionUsada?.id || null,
        cufe,
        qr_url: qrUrl,
        estado_dian: estadoDian,
        documento_b2b_origen_id: dto.documento_b2b_origen_id || null,
        lista_precio_id: dto.lista_precio_id || null,
        usuario_id: usuario?.id,
        creado_por: usuario?.email || usuario?.nombre || 'Usuario Sistema',
      });

      const facturaGuardada = await queryRunner.manager.save(FacturaVenta, factura);

      // Guardar líneas
      for (const lineaData of lineasProcesadas) {
        lineaData.factura_id = facturaGuardada.id;
        const lineaEntity = queryRunner.manager.create(FacturaVentaLinea, lineaData);
        await queryRunner.manager.save(FacturaVentaLinea, lineaEntity);
      }

      // 4.2 Descontar stock (con FEFO si aplica lotes) y registrar movimientos en Kardex
      const lotesUsadosPorLinea = new Map<number, { primerLoteId: string | null; lotes: string[] }>();

      for (const mov of movimientosKardex) {
        // Descuento FEFO automático en inv_lotes (primero el lote más próximo a vencer)
        if (this.loteRepo) {
          const lotesDisponibles = await this.loteRepo
            .createQueryBuilder('l')
            .where('l.empresa_id = :empresaId AND l.articulo_id = :artId AND l.bodega_id = :bodId', {
              empresaId,
              artId: mov.articulo.id,
              bodId: mov.bodegaId,
            })
            .andWhere('l.activo = true AND l.cantidad_disponible > 0')
            .orderBy('l.fecha_vencimiento', 'ASC', 'NULLS LAST')
            .addOrderBy('l.fecha_ingreso', 'ASC')
            .getMany()
            .catch(() => []);

          let restanteFefo = Number(mov.cantidad);
          const infoLinea = lotesUsadosPorLinea.get(mov.lineaIndex) || { primerLoteId: null, lotes: [] };

          for (const lote of lotesDisponibles) {
            if (restanteFefo <= 0.0001) break;
            const dispLote = Number(lote.cantidad_disponible || 0);
            const tomar = Math.min(dispLote, restanteFefo);
            lote.cantidad_disponible = Number((dispLote - tomar).toFixed(4));
            await queryRunner.manager.save(LoteArticulo, lote).catch(() => null);
            if (!infoLinea.primerLoteId) infoLinea.primerLoteId = lote.id;
            infoLinea.lotes.push(`${lote.numero_lote} (${tomar})`);
            restanteFefo = Number((restanteFefo - tomar).toFixed(4));
          }

          if (infoLinea.lotes.length > 0) {
            lotesUsadosPorLinea.set(mov.lineaIndex, infoLinea);
          }
        }

        // Disminuir saldo bodega
        const saldo = await queryRunner.manager.findOne(SaldoBodega, {
          where: { articulo_id: mov.articulo.id, bodega_id: mov.bodegaId },
        });
        const nuevoStockBodega = Number(saldo?.stock_actual || 0) - mov.cantidad;
        if (saldo) {
          saldo.stock_actual = nuevoStockBodega;
          await queryRunner.manager.save(SaldoBodega, saldo);
        }

        // Disminuir stock actual artículo
        const nuevoStockTotal = Number(mov.articulo.stock_actual || 0) - mov.cantidad;
        mov.articulo.stock_actual = nuevoStockTotal;
        await queryRunner.manager.save(Articulo, mov.articulo);

        // Movimiento de Kardex
        const kardex = queryRunner.manager.create(KardexMovimiento, {
          empresa_id: empresaId,
          articulo_id: mov.articulo.id,
          bodega_id: mov.bodegaId,
          naturaleza: 'SALIDA',
          fecha_movimiento: dto.fecha_emision,
          documento_referencia: consecutivo,
          cantidad_entrada: 0,
          costo_unitario_entrada: 0,
          costo_total_entrada: 0,
          cantidad_salida: mov.cantidad,
          costo_unitario_salida: mov.costoUnitario,
          costo_total_salida: mov.costoTotal,
          saldo_cantidad_resultante: nuevoStockTotal,
          costo_unitario_promedio_resultante: mov.costoUnitario,
          saldo_costo_total_resultante: Number((nuevoStockTotal * mov.costoUnitario).toFixed(2)),
          observaciones: `Venta factura ${consecutivo} a ${cliente.razon_social}`,
        });
        await queryRunner.manager.save(KardexMovimiento, kardex);
      }

      // Actualizar referencia de lote FEFO consumido en las líneas ya guardadas si aplica
      if (lotesUsadosPorLinea.size > 0 && typeof (queryRunner.manager as any).update === 'function') {
        const lineasSaved = await this.lineaRepo
          .find({ where: { factura_id: facturaGuardada.id }, order: { id: 'ASC' } })
          .catch(() => []);
        for (let i = 0; i < lineasSaved.length; i++) {
          const infoLote = lotesUsadosPorLinea.get(i);
          if (infoLote) {
            await queryRunner.manager
              .update(FacturaVentaLinea, lineasSaved[i].id, {
                lote_id: infoLote.primerLoteId,
                numero_lote: infoLote.lotes.join(', ').slice(0, 120),
              })
              .catch(() => null);
          }
        }
      }

      await queryRunner.commitTransaction();

      // Marcar cuenta en espera como COBRADA si venía de mesa / orden retenida
      if (dto.cuenta_espera_id && this.esperaRepo) {
        await this.esperaRepo
          .update(
            { id: dto.cuenta_espera_id, empresa_id: empresaId },
            { estado: 'COBRADA' },
          )
          .catch(() => null);
      }

      // 5. Generar Asiento Contable de Costeo de Ventas (Débito 61 <-> Crédito 14) si no viene pre-costeado por Remisión B2B
      let asientoCostoId: string | null = null;
      if (costoTotalGeneral > 0 && !dto.reutilizar_salida_remision) {
        try {
          const cuentaCosto = await this.buscarCuentaPuc(empresaId, ['613505', '6135', '61'], ClaseCuenta.COSTO);
          const cuentaInv = await this.buscarCuentaPuc(empresaId, ['143505', '1435', '14'], ClaseCuenta.ACTIVO);

          const asientoCosto = await this.asientosService.create({
            empresa_id: empresaId,
            tipo_comprobante: TipoComprobante.DIA,
            fecha_contable: dto.fecha_emision,
            glosa_general: `Costeo de ventas NIIF factura ${consecutivo} - ${cliente.razon_social}`,
            origen_sistema: 'VENTAS_COSTO',
            origen_documento_id: facturaGuardada.id,
            lineas: [
              {
                cuenta_id: cuentaCosto.id,
                tercero_id: cliente.id,
                debito: costoTotalGeneral,
                credito: 0,
                glosa_detalle: `Costo de ventas ${consecutivo}`,
              },
              {
                cuenta_id: cuentaInv.id,
                tercero_id: cliente.id,
                debito: 0,
                credito: costoTotalGeneral,
                glosa_detalle: `Salida de inventario mercancías ${consecutivo}`,
              },
            ],
          });
          asientoCostoId = asientoCosto.id;
        } catch (err: any) {
          console.warn(`[VentasService] No se pudo generar asiento de costo: ${err.message}`);
        }
      }

      // 6. Generar Asiento Contable de la Venta (Partida Doble)
      let asientoVentaId: string | null = null;
      try {
        const lineasAsiento: any[] = [];
        const netoVentas = Number((subtotalGeneral - totalDescuentosGeneral).toFixed(2));

        // Crédito: Ingresos
        const baseIvaGravada = Number(
          lineasProcesadas
            .filter((l) => Number(l.tarifa_iva || 0) > 0)
            .reduce((acc, l) => acc + (Number(l.subtotal || 0) - Number(l.monto_descuento || 0)), 0)
            .toFixed(2),
        );
        const cuentaIngreso = await this.buscarCuentaPuc(empresaId, ['413505', '4135', '41'], ClaseCuenta.INGRESO);
        lineasAsiento.push({
          cuenta_id: cuentaIngreso.id,
          tercero_id: cliente.id,
          debito: 0,
          credito: netoVentas,
          base_impuesto: netoVentas,
          glosa_detalle: `Venta según ${consecutivo}`,
        });

        // Crédito: IVA generado si aplica
        if (totalIvaGeneral > 0) {
          const cuentaIva = await this.buscarCuentaPuc(empresaId, ['240805', '2408'], ClaseCuenta.PASIVO);
          lineasAsiento.push({
            cuenta_id: cuentaIva.id,
            tercero_id: cliente.id,
            debito: 0,
            credito: totalIvaGeneral,
            base_impuesto: baseIvaGravada || netoVentas,
            glosa_detalle: `IVA generado en ${consecutivo}`,
          });
        }

        // Crédito: Impuesto Nacional al Consumo si aplica
        if (totalIncGeneral > 0) {
          const cuentaInc = await this.buscarCuentaPuc(empresaId, ['249505', '2495', '24'], ClaseCuenta.PASIVO);
          lineasAsiento.push({
            cuenta_id: cuentaInc.id,
            tercero_id: cliente.id,
            debito: 0,
            credito: totalIncGeneral,
            base_impuesto: netoVentas,
            glosa_detalle: `Impuesto al consumo en ${consecutivo}`,
          });
        }

        // Crédito: Propina si aplica
        if (propina > 0) {
          const cuentaPropina = await this.buscarCuentaPuc(empresaId, ['281505', '2815', '28'], ClaseCuenta.PASIVO);
          lineasAsiento.push({
            cuenta_id: cuentaPropina.id,
            tercero_id: cliente.id,
            debito: 0,
            credito: propina,
            glosa_detalle: `Propina voluntaria ${consecutivo}`,
          });
        }

        // Débito: Retefuente anticipo cliente
        if (retefuente > 0) {
          const cuentaRete = await this.buscarCuentaPuc(empresaId, ['135515', '1355'], ClaseCuenta.ACTIVO);
          lineasAsiento.push({
            cuenta_id: cuentaRete.id,
            tercero_id: cliente.id,
            debito: retefuente,
            credito: 0,
            base_impuesto: netoVentas,
            glosa_detalle: `Anticipo Retefuente ${consecutivo}`,
          });
        }

        // Débito: ReteICA anticipo cliente
        if (reteica > 0) {
          const cuentaReteIca = await this.buscarCuentaPuc(empresaId, ['135518', '1355'], ClaseCuenta.ACTIVO);
          lineasAsiento.push({
            cuenta_id: cuentaReteIca.id,
            tercero_id: cliente.id,
            debito: reteica,
            credito: 0,
            base_impuesto: netoVentas,
            glosa_detalle: `Anticipo ReteICA ${consecutivo}`,
          });
        }

        // Débito: ReteIVA anticipo cliente
        if (reteiva > 0) {
          const cuentaReteIva = await this.buscarCuentaPuc(empresaId, ['135517', '1355'], ClaseCuenta.ACTIVO);
          lineasAsiento.push({
            cuenta_id: cuentaReteIva.id,
            tercero_id: cliente.id,
            debito: reteiva,
            credito: 0,
            base_impuesto: totalIvaGeneral,
            glosa_detalle: `Anticipo ReteIVA ${consecutivo}`,
          });
        }

        // Débito: Cartera o Caja/Banco (Soporte medios de pago mixtos y cuenta específica)
        let saldoCarteraInicial = 0;
        let esTotalmentePagado = false;
        const pagosRegistrados: { cuentaId: string; monto: number; metodo: string }[] = [];

        if (dto.pagos_mixtos && dto.pagos_mixtos.length > 0) {
          const sumaPagos = dto.pagos_mixtos.reduce((acc, p) => acc + Number(p.monto), 0);
          if (Math.abs(sumaPagos - totalFactura) > 0.05) {
            throw new BadRequestException(
              `La suma de los medios de pago mixtos ($${sumaPagos.toFixed(2)}) no coincide con el total de la factura ($${totalFactura.toFixed(2)}).`,
            );
          }

          for (const pago of dto.pagos_mixtos) {
            const montoPago = Number(pago.monto);
            if (pago.medio === 'CREDITO') {
              saldoCarteraInicial += montoPago;
              const cuentaCartera = await this.buscarCuentaPuc(empresaId, ['130505', '1305'], ClaseCuenta.ACTIVO);
              lineasAsiento.push({
                cuenta_id: cuentaCartera.id,
                tercero_id: cliente.id,
                debito: montoPago,
                credito: 0,
                glosa_detalle: `Porción a crédito según ${consecutivo}`,
              });
            } else {
              const codigos = pago.medio === 'EFECTIVO' ? ['110505', '1105'] : ['111005', '1110'];
              const cuentaPago = pago.cuenta_id
                ? await this.pucRepo.findOne({ where: { id: pago.cuenta_id, empresa_id: empresaId } })
                : await this.buscarCuentaPuc(empresaId, codigos, ClaseCuenta.ACTIVO);
              const cuentaFinalId = cuentaPago?.id || (await this.buscarCuentaPuc(empresaId, codigos, ClaseCuenta.ACTIVO)).id;
              lineasAsiento.push({
                cuenta_id: cuentaFinalId,
                tercero_id: cliente.id,
                debito: montoPago,
                credito: 0,
                glosa_detalle: `Pago ${pago.medio} según ${consecutivo}`,
              });
              pagosRegistrados.push({ cuentaId: cuentaFinalId, monto: montoPago, metodo: pago.medio });
            }
          }
          esTotalmentePagado = saldoCarteraInicial <= 0.01;
        } else {
          const esContado = dto.condicion_pago === CondicionPagoVenta.CONTADO;
          const medio = (dto.medio_pago || 'EFECTIVO').toUpperCase();
          const codigosCobro = esContado
            ? medio === 'EFECTIVO'
              ? ['110505', '1105', '111005']
              : ['111005', '1110', '110505']
            : ['130505', '1305'];
          const cuentaExplicita =
            esContado && dto.cuenta_recaudo_id
              ? await this.pucRepo.findOne({ where: { id: dto.cuenta_recaudo_id, empresa_id: empresaId } })
              : null;
          const cuentaCobro = cuentaExplicita || (await this.buscarCuentaPuc(empresaId, codigosCobro, ClaseCuenta.ACTIVO));

          lineasAsiento.push({
            cuenta_id: cuentaCobro.id,
            tercero_id: cliente.id,
            debito: totalFactura,
            credito: 0,
            glosa_detalle: esContado ? `Ingreso de contado (${medio}) ${consecutivo}` : `Cartera clientes ${consecutivo}`,
          });
          saldoCarteraInicial = esContado ? 0 : totalFactura;
          esTotalmentePagado = esContado;
          if (esContado && totalFactura > 0) {
            pagosRegistrados.push({ cuentaId: cuentaCobro.id, monto: totalFactura, metodo: medio });
          }
        }

        const asientoVenta = await this.asientosService.create({
          empresa_id: empresaId,
          tipo_comprobante: TipoComprobante.CAU,
          fecha_contable: dto.fecha_emision,
          glosa_general: `Venta factura ${consecutivo} - ${cliente.razon_social}`,
          origen_sistema: 'VENTAS',
          origen_documento_id: facturaGuardada.id,
          lineas: lineasAsiento,
        });
        asientoVentaId = asientoVenta.id;

        // 7. Reconocimiento de Cartera (CxC)
        const cuentaCarteraAux = await this.buscarCuentaPuc(empresaId, ['130505', '1305'], ClaseCuenta.ACTIVO);
        const cxc = this.cxcRepo.create({
          empresa_id: empresaId,
          tercero_id: cliente.id,
          asiento_id: asientoVentaId,
          cuenta_activo_id: cuentaCarteraAux.id,
          numero_factura: consecutivo,
          fecha_emision: dto.fecha_emision,
          fecha_vencimiento: dto.fecha_vencimiento,
          subtotal: subtotalGeneral - totalDescuentosGeneral,
          total_impuestos: totalIvaGeneral + totalIncGeneral + propina,
          total_retenciones: totalRetenciones,
          total_factura: totalFactura,
          saldo_pendiente: saldoCarteraInicial,
          estado: esTotalmentePagado
            ? EstadoCuentaPorCobrar.COBRADA_TOTAL
            : (saldoCarteraInicial < totalFactura ? EstadoCuentaPorCobrar.COBRADA_PARCIAL : EstadoCuentaPorCobrar.PENDIENTE),
          origen_sistema: 'VENTAS_PACYOLO',
          origen_documento_id: facturaGuardada.id,
          observaciones: dto.observaciones,
        });
        const cxcGuardada = await this.cxcRepo.save(cxc);

        // Si recibió pagos inmediatos (contado o abono mixto), registrar Recibo(s) de Caja RC-XXXX formales
        if (pagosRegistrados.length > 0) {
          let seqRc = await this.recaudoRepo.count({ where: { empresa_id: empresaId } });
          const mapMetodo = (m: string): MetodoRecaudo => {
            if (m === 'EFECTIVO') return MetodoRecaudo.EFECTIVO;
            if (m === 'TARJETA' || m === 'PASARELA_PAGO') return MetodoRecaudo.PASARELA_PAGO;
            if (m === 'CONSIGNACION') return MetodoRecaudo.CONSIGNACION;
            if (m === 'CHEQUE') return MetodoRecaudo.CHEQUE;
            return MetodoRecaudo.TRANSFERENCIA;
          };
          for (const leg of pagosRegistrados) {
            seqRc += 1;
            const numRc = `RC-${String(seqRc).padStart(4, '0')}`;
            const recaudo = this.recaudoRepo.create({
              empresa_id: empresaId,
              cuenta_por_cobrar_id: cxcGuardada.id,
              asiento_id: asientoVentaId,
              cuenta_banco_id: leg.cuentaId,
              numero_recibo: numRc,
              monto_recaudo: leg.monto,
              fecha_recaudo: dto.fecha_emision,
              metodo_recaudo: mapMetodo(leg.metodo),
              referencia_transaccion: consecutivo,
              origen_sistema: 'VENTAS_CONTADO',
              origen_documento_id: facturaGuardada.id,
              estado: 'APLICADO',
              glosa: `Recibo de caja ${numRc} por venta ${consecutivo} (${leg.metodo})`,
            });
            await this.recaudoRepo.save(recaudo);
          }
        }
      } catch (err: any) {
        console.warn(`[VentasService] Advertencia en contabilización de venta: ${err.message}`);
      }

      // Actualizar ids de asientos en la factura
      if (asientoVentaId || asientoCostoId) {
        facturaGuardada.asiento_id = asientoVentaId;
        facturaGuardada.asiento_costo_id = asientoCostoId;
        await this.facturaRepo.save(facturaGuardada);
      }

      // 8. Auditoría inmutable
      try {
        await this.auditoriaService.registrarLog({
          empresa_id: empresaId,
          usuario_id: usuario?.id,
          usuario_email: usuario?.email || 'sistema',
          accion: 'CREAR_FACTURA_VENTA',
          modulo: 'VENTAS',
          entidad_id: facturaGuardada.id,
          datos_nuevos: {
            consecutivo,
            tipo_documento: tipoDoc,
            cliente: cliente.razon_social,
            total_factura: totalFactura,
            costo_total_ventas: costoTotalGeneral,
            asiento_id: asientoVentaId,
            asiento_costo_id: asientoCostoId,
          },
        });
      } catch (e) {
        // Log error suppressed
      }

      return await this.obtenerFacturaPorId(empresaId, facturaGuardada.id);
    } catch (err) {
      await queryRunner.rollbackTransaction();
      throw err;
    } finally {
      await queryRunner.release();
    }
  }

  async anularFactura(empresaId: string, id: string, motivo: string, usuario?: any): Promise<FacturaVenta> {
    const factura = await this.obtenerFacturaPorId(empresaId, id);
    if (factura.estado === EstadoFacturaVenta.ANULADA) {
      throw new BadRequestException(`La factura ${factura.consecutivo} ya se encuentra anulada.`);
    }

    // Verificar si tiene cobros asociados en CxC distintos a la causación inicial
    const cxc = await this.cxcRepo.findOne({
      where: { empresa_id: empresaId, origen_documento_id: factura.id },
    });

    if (cxc && factura.condicion_pago === CondicionPagoVenta.CREDITO && cxc.estado === EstadoCuentaPorCobrar.COBRADA_PARCIAL) {
      throw new BadRequestException(
        `No se puede anular la factura ${factura.consecutivo} porque tiene recaudos o abonos registrados en cartera. Anule primero los recibos de caja.`,
      );
    }

    // Reingresar stock al inventario en Kardex (considerando presentaciones, lotes y combos)
    for (const linea of factura.lineas) {
      const factor = Number((linea as any).factor_conversion || 1);
      const qtyBase = Number((Number(linea.cantidad) * factor).toFixed(4));

      if (linea.articulo?.es_combo && this.comboRepo && linea.bodega_id) {
        const comps = await this.comboRepo
          .find({
            where: { empresa_id: empresaId, combo_articulo_id: linea.articulo_id },
            relations: { componente_articulo: true },
          })
          .catch(() => []);
        for (const comp of comps) {
          if (comp.componente_articulo?.tipo_articulo !== 'INVENTARIABLE') continue;
          const reingComp = Number((Number(comp.cantidad) * qtyBase).toFixed(4));
          const saldo = await this.saldoBodegaRepo.findOne({
            where: { articulo_id: comp.componente_articulo_id, bodega_id: linea.bodega_id },
          });
          if (saldo) {
            saldo.stock_actual = Number(saldo.stock_actual || 0) + reingComp;
            await this.saldoBodegaRepo.save(saldo);
          }
          const compArt = await this.articuloRepo.findOne({ where: { id: comp.componente_articulo_id } });
          if (compArt) {
            compArt.stock_actual = Number(compArt.stock_actual || 0) + reingComp;
            await this.articuloRepo.save(compArt);
          }
          await this.kardexRepo.save(
            this.kardexRepo.create({
              empresa_id: empresaId,
              articulo_id: comp.componente_articulo_id,
              bodega_id: linea.bodega_id,
              naturaleza: 'ENTRADA',
              fecha_movimiento: new Date().toISOString().split('T')[0],
              documento_referencia: `ANUL-${factura.consecutivo}`,
              cantidad_entrada: reingComp,
              costo_unitario_entrada: Number(compArt?.costo_promedio || 0),
              costo_total_entrada: Number((reingComp * Number(compArt?.costo_promedio || 0)).toFixed(2)),
              cantidad_salida: 0,
              costo_unitario_salida: 0,
              costo_total_salida: 0,
              saldo_cantidad_resultante: compArt ? compArt.stock_actual : 0,
              costo_unitario_promedio_resultante: Number(compArt?.costo_promedio || 0),
              saldo_costo_total_resultante: compArt
                ? Number((compArt.stock_actual * Number(compArt.costo_promedio || 0)).toFixed(2))
                : 0,
              observaciones: `Reingreso componente combo por anulación ${factura.consecutivo}. Motivo: ${motivo}`,
            }),
          );
        }
        continue;
      }

      if (linea.articulo?.tipo_articulo === 'INVENTARIABLE' && linea.bodega_id) {
        if ((linea as any).lote_id && this.loteRepo) {
          const lote = await this.loteRepo.findOne({ where: { id: (linea as any).lote_id } }).catch(() => null);
          if (lote) {
            lote.cantidad_disponible = Number((Number(lote.cantidad_disponible || 0) + qtyBase).toFixed(4));
            await this.loteRepo.save(lote);
          }
        }
        const saldo = await this.saldoBodegaRepo.findOne({
          where: { articulo_id: linea.articulo_id, bodega_id: linea.bodega_id },
        });
        const nuevoStockBodega = Number(saldo?.stock_actual || 0) + qtyBase;
        if (saldo) {
          saldo.stock_actual = nuevoStockBodega;
          await this.saldoBodegaRepo.save(saldo);
        }

        const art = await this.articuloRepo.findOne({ where: { id: linea.articulo_id } });
        if (art) {
          art.stock_actual = Number(art.stock_actual || 0) + qtyBase;
          await this.articuloRepo.save(art);
        }

        const costoUnitBase = qtyBase > 0 ? Number((Number(linea.costo_total || 0) / qtyBase).toFixed(2)) : Number(linea.costo_unitario || 0);
        const kardex = this.kardexRepo.create({
          empresa_id: empresaId,
          articulo_id: linea.articulo_id,
          bodega_id: linea.bodega_id,
          naturaleza: 'ENTRADA',
          fecha_movimiento: new Date().toISOString().split('T')[0],
          documento_referencia: `ANUL-${factura.consecutivo}`,
          cantidad_entrada: qtyBase,
          costo_unitario_entrada: costoUnitBase,
          costo_total_entrada: Number(linea.costo_total),
          cantidad_salida: 0,
          costo_unitario_salida: 0,
          costo_total_salida: 0,
          saldo_cantidad_resultante: art ? art.stock_actual : 0,
          costo_unitario_promedio_resultante: costoUnitBase,
          saldo_costo_total_resultante: art ? Number((art.stock_actual * costoUnitBase).toFixed(2)) : 0,
          observaciones: `Reingreso por anulación de factura ${factura.consecutivo}. Motivo: ${motivo}`,
        });
        await this.kardexRepo.save(kardex);
      }
    }

    // Anular asientos si existen
    if (factura.asiento_id) {
      try {
        await this.asientosService.anular(factura.asiento_id, motivo, usuario?.id);
      } catch (e) {
        // ignore
      }
    }
    if (factura.asiento_costo_id) {
      try {
        await this.asientosService.anular(factura.asiento_costo_id, motivo, usuario?.id);
      } catch (e) {
        // ignore
      }
    }

    // Actualizar estado de factura y cartera
    factura.estado = EstadoFacturaVenta.ANULADA;
    factura.observaciones = `${factura.observaciones || ''} [ANULADA: ${motivo}]`;
    await this.facturaRepo.save(factura);

    if (cxc) {
      cxc.estado = EstadoCuentaPorCobrar.ANULADA;
      cxc.saldo_pendiente = 0;
      await this.cxcRepo.save(cxc);
    }

    // Auditoría
    try {
      await this.auditoriaService.registrarLog({
        empresa_id: empresaId,
        usuario_id: usuario?.id,
        usuario_email: usuario?.email || 'sistema',
        accion: 'ANULAR_FACTURA_VENTA',
        modulo: 'VENTAS',
        entidad_id: factura.id,
        datos_nuevos: { consecutivo: factura.consecutivo, motivo },
      });
    } catch (e) {
      // ignore
    }

    return factura;
  }

  async listarNotasCredito(empresaId: string, search?: string): Promise<NotaCreditoVenta[]> {
    const qb = this.ncRepo
      .createQueryBuilder('nc')
      .leftJoinAndSelect('nc.cliente', 'c')
      .leftJoinAndSelect('nc.factura', 'f')
      .leftJoinAndSelect('nc.asiento', 'a')
      .leftJoinAndSelect('nc.asiento_costo', 'ac')
      .leftJoinAndSelect('nc.lineas', 'l')
      .leftJoinAndSelect('l.articulo', 'art')
      .leftJoinAndSelect('l.bodega', 'b')
      .where('nc.empresa_id = :empresaId', { empresaId });

    if (search && search.trim()) {
      qb.andWhere(
        '(nc.consecutivo ILIKE :search OR f.consecutivo ILIKE :search OR c.razon_social ILIKE :search OR c.numero_identificacion ILIKE :search)',
        { search: `%${search.trim()}%` },
      );
    }

    return await qb.orderBy('nc.created_at', 'DESC').getMany();
  }

  async obtenerNotaCreditoPorId(empresaId: string, id: string): Promise<NotaCreditoVenta> {
    const nc = await this.ncRepo
      .createQueryBuilder('nc')
      .leftJoinAndSelect('nc.cliente', 'c')
      .leftJoinAndSelect('nc.factura', 'f')
      .leftJoinAndSelect('nc.asiento', 'a')
      .leftJoinAndSelect('a.lineas', 'al')
      .leftJoinAndSelect('al.cuenta', 'alc')
      .leftJoinAndSelect('nc.asiento_costo', 'ac')
      .leftJoinAndSelect('ac.lineas', 'acl')
      .leftJoinAndSelect('acl.cuenta', 'aclc')
      .leftJoinAndSelect('nc.lineas', 'l')
      .leftJoinAndSelect('l.articulo', 'art')
      .leftJoinAndSelect('l.bodega', 'b')
      .where('nc.id = :id AND nc.empresa_id = :empresaId', { id, empresaId })
      .getOne();

    if (!nc) {
      throw new NotFoundException(`Nota Crédito con ID ${id} no encontrada.`);
    }

    return nc;
  }

  async emitirNotaCredito(
    empresaId: string,
    dto: CreateNotaCreditoDto,
    usuario?: any,
  ): Promise<NotaCreditoVenta> {
    const factura = await this.facturaRepo.findOne({
      where: { id: dto.factura_id, empresa_id: empresaId },
      relations: { cliente: true, lineas: { articulo: true, bodega: true } },
    });

    if (!factura) {
      throw new NotFoundException(`La factura de venta a reversar no existe.`);
    }

    if (
      factura.estado === EstadoFacturaVenta.ANULADA ||
      factura.estado === EstadoFacturaVenta.REVERSADA_TOTAL
    ) {
      throw new BadRequestException(
        `La factura ${factura.consecutivo} ya fue anulada o totalmente reversada con anterioridad.`,
      );
    }

    if (!dto.lineas || dto.lineas.length === 0) {
      throw new BadRequestException(`Debe especificar al menos una línea para la Nota Crédito.`);
    }

    // 1. Generar consecutivo oficial NC-XXXX
    const ultimo = await this.ncRepo
      .createQueryBuilder('nc')
      .where('nc.empresa_id = :empresaId', { empresaId })
      .orderBy('nc.created_at', 'DESC')
      .getOne();

    let siguienteNumero = 1;
    if (ultimo && ultimo.consecutivo) {
      const match = ultimo.consecutivo.match(/\d+$/);
      if (match) {
        siguienteNumero = parseInt(match[0], 10) + 1;
      }
    }
    const consecutivo = `NC-${String(siguienteNumero).padStart(4, '0')}`;

    // 2. Procesar líneas y validar contra líneas de la factura
    let subtotalGeneral = 0;
    let totalIvaGeneral = 0;
    let totalIncGeneral = 0;
    let costoTotalRevertido = 0;
    const lineasProcesadas: any[] = [];
    const movimientosKardex: any[] = [];

    const esDevolucionFisica = dto.motivo_dian !== MotivoNotaCredito.AJUSTE_PRECIO_DESCUENTO;

    for (const itemDto of dto.lineas) {
      const facturaLinea = factura.lineas.find((fl) => fl.articulo_id === itemDto.articulo_id);
      if (!facturaLinea) {
        throw new BadRequestException(
          `El artículo ${itemDto.articulo_id} no pertenece a la factura original ${factura.consecutivo}.`,
        );
      }

      const cantidadADevolver = Number(itemDto.cantidad);
      if (cantidadADevolver > Number(facturaLinea.cantidad) + 0.0001) {
        throw new BadRequestException(
          `La cantidad a devolver (${cantidadADevolver}) supera la cantidad facturada (${facturaLinea.cantidad}) para el artículo ${facturaLinea.articulo?.nombre}.`,
        );
      }

      const precioUnit = Number(itemDto.precio_unitario || facturaLinea.precio_unitario);
      const subtotalLinea = Number((cantidadADevolver * precioUnit).toFixed(2));
      const tarifaIva = Number(itemDto.tarifa_iva !== undefined ? itemDto.tarifa_iva : facturaLinea.tarifa_iva || 0);
      const montoIva = Number(((subtotalLinea * tarifaIva) / 100).toFixed(2));
      const tarifaInc = Number(itemDto.tarifa_inc !== undefined ? itemDto.tarifa_inc : facturaLinea.tarifa_inc || 0);
      const montoInc = Number(((subtotalLinea * tarifaInc) / 100).toFixed(2));
      const totalLinea = Number((subtotalLinea + montoIva + montoInc).toFixed(2));

      const costoUnitario = Number(facturaLinea.costo_unitario || 0);
      const costoLinea = Number((costoUnitario * cantidadADevolver).toFixed(2));

      subtotalGeneral += subtotalLinea;
      totalIvaGeneral += montoIva;
      totalIncGeneral += montoInc;

      const targetBodegaId = itemDto.bodega_id || facturaLinea.bodega_id;

      lineasProcesadas.push({
        articulo_id: itemDto.articulo_id,
        bodega_id: targetBodegaId,
        cantidad: cantidadADevolver,
        precio_unitario: precioUnit,
        tarifa_iva: tarifaIva,
        monto_iva: montoIva,
        tarifa_inc: tarifaInc,
        monto_inc: montoInc,
        subtotal: subtotalLinea,
        total: totalLinea,
        costo_unitario: costoUnitario,
        costo_total: costoLinea,
      });

      if (esDevolucionFisica && facturaLinea.articulo?.tipo_articulo === 'INVENTARIABLE' && targetBodegaId) {
        costoTotalRevertido += costoLinea;
        movimientosKardex.push({
          articulo: facturaLinea.articulo,
          bodegaId: targetBodegaId,
          cantidad: cantidadADevolver,
          costoUnitario,
          costoTotal: costoLinea,
        });
      }
    }

    const ratioNc = Number(factura.subtotal || 0) > 0 ? Math.min(1, subtotalGeneral / Number(factura.subtotal)) : 0;
    const retefuenteNc = Number((Number(factura.retefuente || 0) * ratioNc).toFixed(2));
    const reteicaNc = Number((Number(factura.reteica || 0) * ratioNc).toFixed(2));
    const reteivaNc = Number((Number(factura.reteiva || 0) * ratioNc).toFixed(2));
    const totalRetNc = Number((retefuenteNc + reteicaNc + reteivaNc).toFixed(2));
    const totalNota = Number((subtotalGeneral + totalIvaGeneral + totalIncGeneral - totalRetNc).toFixed(2));

    // Iniciar transacción para guardar Nota Crédito, Kardex y Asientos
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const ncEntity = queryRunner.manager.create(NotaCreditoVenta, {
        empresa_id: empresaId,
        consecutivo,
        factura_id: factura.id,
        cliente_id: factura.cliente_id,
        fecha_emision: dto.fecha_emision,
        motivo_dian: dto.motivo_dian,
        tipo_reembolso: dto.tipo_reembolso,
        cuenta_reembolso_id: dto.cuenta_reembolso_id || null,
        subtotal: subtotalGeneral,
        total_iva: totalIvaGeneral,
        total_inc: totalIncGeneral,
        total_nota: totalNota,
        costo_total_revertido: costoTotalRevertido,
        observaciones: dto.observaciones,
        usuario_id: usuario?.id,
        creado_por: usuario?.email || usuario?.nombre || 'Usuario Sistema',
      });

      const ncGuardada = await queryRunner.manager.save(NotaCreditoVenta, ncEntity);

      for (const lin of lineasProcesadas) {
        lin.nota_credito_id = ncGuardada.id;
        const lineaEntity = queryRunner.manager.create(NotaCreditoVentaLinea, lin);
        await queryRunner.manager.save(NotaCreditoVentaLinea, lineaEntity);
      }

      // Reingreso físico a Kardex y Bodega si aplica
      for (const mov of movimientosKardex) {
        const saldo = await queryRunner.manager.findOne(SaldoBodega, {
          where: { articulo_id: mov.articulo.id, bodega_id: mov.bodegaId },
        });
        const nuevoStockBodega = Number(saldo?.stock_actual || 0) + mov.cantidad;
        if (saldo) {
          saldo.stock_actual = nuevoStockBodega;
          await queryRunner.manager.save(SaldoBodega, saldo);
        }

        const nuevoStockTotal = Number(mov.articulo.stock_actual || 0) + mov.cantidad;
        mov.articulo.stock_actual = nuevoStockTotal;
        await queryRunner.manager.save(Articulo, mov.articulo);

        const kardex = queryRunner.manager.create(KardexMovimiento, {
          empresa_id: empresaId,
          articulo_id: mov.articulo.id,
          bodega_id: mov.bodegaId,
          naturaleza: 'ENTRADA',
          fecha_movimiento: dto.fecha_emision,
          documento_referencia: consecutivo,
          cantidad_entrada: mov.cantidad,
          costo_unitario_entrada: mov.costoUnitario,
          costo_total_entrada: mov.costoTotal,
          cantidad_salida: 0,
          costo_unitario_salida: 0,
          costo_total_salida: 0,
          saldo_cantidad_resultante: nuevoStockTotal,
          costo_unitario_promedio_resultante: mov.costoUnitario,
          saldo_costo_total_resultante: Number((nuevoStockTotal * mov.costoUnitario).toFixed(2)),
          observaciones: `Reingreso por devolución en venta según ${consecutivo} de factura ${factura.consecutivo}`,
        });
        await queryRunner.manager.save(KardexMovimiento, kardex);
      }

      await queryRunner.commitTransaction();

      // 4. Asiento Contable de Reversión de Costo (Débito 14 <-> Crédito 61)
      let asientoCostoId: string | null = null;
      if (costoTotalRevertido > 0) {
        try {
          const cuentaInv = await this.buscarCuentaPuc(empresaId, ['143505', '1435', '14'], ClaseCuenta.ACTIVO);
          const cuentaCosto = await this.buscarCuentaPuc(empresaId, ['613505', '6135', '61'], ClaseCuenta.COSTO);

          const asientoCosto = await this.asientosService.create({
            empresa_id: empresaId,
            tipo_comprobante: TipoComprobante.DIA,
            fecha_contable: dto.fecha_emision,
            glosa_general: `Reversión costeo ventas NIIF ${consecutivo} - Factura ${factura.consecutivo}`,
            origen_sistema: 'NC_VENTAS_COSTO',
            origen_documento_id: ncGuardada.id,
            lineas: [
              {
                cuenta_id: cuentaInv.id,
                tercero_id: factura.cliente_id,
                debito: costoTotalRevertido,
                credito: 0,
                glosa_detalle: `Reingreso inventario por ${consecutivo}`,
              },
              {
                cuenta_id: cuentaCosto.id,
                tercero_id: factura.cliente_id,
                debito: 0,
                credito: costoTotalRevertido,
                glosa_detalle: `Disminución costo ventas por ${consecutivo}`,
              },
            ],
          });
          asientoCostoId = asientoCosto.id;
        } catch (e: any) {
          console.warn(`[VentasService] Error en asiento de costo NC: ${e.message}`);
        }
      }

      // 5. Asiento Contable Comercial de la Nota Crédito (Partida Doble)
      let asientoNcId: string | null = null;
      try {
        const lineasAsiento: any[] = [];

        // Débito: Devoluciones en ventas (4175)
        const baseIvaNc = Number(
          lineasProcesadas
            .filter((l) => Number(l.tarifa_iva || 0) > 0)
            .reduce((acc, l) => acc + Number(l.subtotal || 0), 0)
            .toFixed(2),
        );
        const cuentaDevolucion = await this.buscarCuentaPuc(
          empresaId,
          ['417505', '4175', '41'],
          ClaseCuenta.INGRESO,
        );
        lineasAsiento.push({
          cuenta_id: cuentaDevolucion.id,
          tercero_id: factura.cliente_id,
          debito: subtotalGeneral,
          credito: 0,
          base_impuesto: subtotalGeneral,
          glosa_detalle: `Devolución en venta según ${consecutivo} de ${factura.consecutivo}`,
        });

        // Débito: Reversión IVA generado (240805)
        if (totalIvaGeneral > 0) {
          const cuentaIva = await this.buscarCuentaPuc(empresaId, ['240805', '2408'], ClaseCuenta.PASIVO);
          lineasAsiento.push({
            cuenta_id: cuentaIva.id,
            tercero_id: factura.cliente_id,
            debito: totalIvaGeneral,
            credito: 0,
            base_impuesto: baseIvaNc || subtotalGeneral,
            glosa_detalle: `Reversión IVA generado según ${consecutivo}`,
          });
        }

        // Débito: Reversión INC (249505)
        if (totalIncGeneral > 0) {
          const cuentaInc = await this.buscarCuentaPuc(empresaId, ['249505', '2495', '24'], ClaseCuenta.PASIVO);
          lineasAsiento.push({
            cuenta_id: cuentaInc.id,
            tercero_id: factura.cliente_id,
            debito: totalIncGeneral,
            credito: 0,
            base_impuesto: subtotalGeneral,
            glosa_detalle: `Reversión Impuesto al consumo según ${consecutivo}`,
          });
        }

        // Crédito: Reversión proporcional de retenciones a favor (1355) si la factura las practicó
        if (retefuenteNc > 0) {
          const ctaRete = await this.buscarCuentaPuc(empresaId, ['135515', '1355'], ClaseCuenta.ACTIVO);
          lineasAsiento.push({
            cuenta_id: ctaRete.id,
            tercero_id: factura.cliente_id,
            debito: 0,
            credito: retefuenteNc,
            base_impuesto: subtotalGeneral,
            glosa_detalle: `Reversión anticipo Retefuente ${consecutivo}`,
          });
        }
        if (reteicaNc > 0) {
          const ctaReteIca = await this.buscarCuentaPuc(empresaId, ['135518', '1355'], ClaseCuenta.ACTIVO);
          lineasAsiento.push({
            cuenta_id: ctaReteIca.id,
            tercero_id: factura.cliente_id,
            debito: 0,
            credito: reteicaNc,
            base_impuesto: subtotalGeneral,
            glosa_detalle: `Reversión anticipo ReteICA ${consecutivo}`,
          });
        }
        if (reteivaNc > 0) {
          const ctaReteIva = await this.buscarCuentaPuc(empresaId, ['135517', '1355'], ClaseCuenta.ACTIVO);
          lineasAsiento.push({
            cuenta_id: ctaReteIva.id,
            tercero_id: factura.cliente_id,
            debito: 0,
            credito: reteivaNc,
            base_impuesto: totalIvaGeneral,
            glosa_detalle: `Reversión anticipo ReteIVA ${consecutivo}`,
          });
        }

        // Crédito según destino del reembolso
        if (dto.tipo_reembolso === TipoReembolsoNotaCredito.CARTERA) {
          const cuentaCartera = await this.buscarCuentaPuc(empresaId, ['130505', '1305'], ClaseCuenta.ACTIVO);
          lineasAsiento.push({
            cuenta_id: cuentaCartera.id,
            tercero_id: factura.cliente_id,
            debito: 0,
            credito: totalNota,
            glosa_detalle: `Abono a cartera por ${consecutivo}`,
          });

          // Disminuir saldo en CxC
          const cxc = await this.cxcRepo.findOne({
            where: { empresa_id: empresaId, origen_documento_id: factura.id },
          });
          if (cxc) {
            const nuevoSaldoCxc = Math.max(0, Number((Number(cxc.saldo_pendiente) - totalNota).toFixed(2)));
            cxc.saldo_pendiente = nuevoSaldoCxc;
            if (nuevoSaldoCxc <= 0.01) {
              cxc.estado = EstadoCuentaPorCobrar.COBRADA_TOTAL;
            } else {
              cxc.estado = EstadoCuentaPorCobrar.COBRADA_PARCIAL;
            }
            await this.cxcRepo.save(cxc);
          }
        } else if (dto.tipo_reembolso === TipoReembolsoNotaCredito.DEVOLUCION_DINERO) {
          const cuentaDinero = dto.cuenta_reembolso_id
            ? await this.pucRepo.findOne({ where: { id: dto.cuenta_reembolso_id, empresa_id: empresaId } })
            : await this.buscarCuentaPuc(empresaId, ['110505', '1105', '111005', '1110'], ClaseCuenta.ACTIVO);
          lineasAsiento.push({
            cuenta_id: cuentaDinero?.id,
            tercero_id: factura.cliente_id,
            debito: 0,
            credito: totalNota,
            glosa_detalle: `Reembolso dinero por ${consecutivo}`,
          });
        } else {
          // ANTICIPO_SALDO_FAVOR (2805)
          const cuentaAnticipo = await this.buscarCuentaPuc(
            empresaId,
            ['280505', '2805', '28'],
            ClaseCuenta.PASIVO,
          );
          lineasAsiento.push({
            cuenta_id: cuentaAnticipo.id,
            tercero_id: factura.cliente_id,
            debito: 0,
            credito: totalNota,
            glosa_detalle: `Saldo a favor cliente (anticipo) por ${consecutivo}`,
          });
        }

        const asientoNc = await this.asientosService.create({
          empresa_id: empresaId,
          tipo_comprobante: TipoComprobante.DIA,
          fecha_contable: dto.fecha_emision,
          glosa_general: `Nota Crédito ${consecutivo} a ${factura.cliente?.razon_social} por ${dto.motivo_dian}`,
          origen_sistema: 'NOTA_CREDITO_VENTA',
          origen_documento_id: ncGuardada.id,
          lineas: lineasAsiento,
        });
        asientoNcId = asientoNc.id;
      } catch (e: any) {
        console.warn(`[VentasService] Error en asiento comercial NC: ${e.message}`);
      }

      // Actualizar asientos en la Nota Crédito
      ncGuardada.asiento_id = asientoNcId;
      ncGuardada.asiento_costo_id = asientoCostoId;
      await this.ncRepo.save(ncGuardada);

      // 6. Actualizar estado de la factura original
      const totalDevueltoHistorico = await this.ncRepo
        .createQueryBuilder('nc')
        .where('nc.empresa_id = :empresaId AND nc.factura_id = :facturaId', {
          empresaId,
          facturaId: factura.id,
        })
        .select('SUM(nc.total_nota)', 'suma')
        .getRawOne();

      const totalAcumuladoNC = Number(totalDevueltoHistorico?.suma || totalNota);
      if (totalAcumuladoNC >= Number(factura.total_factura) - 0.05) {
        factura.estado = EstadoFacturaVenta.REVERSADA_TOTAL;
      } else {
        factura.estado = EstadoFacturaVenta.REVERSADA_PARCIAL;
      }
      await this.facturaRepo.save(factura);

      // 7. Auditoría
      try {
        await this.auditoriaService.registrarLog({
          empresa_id: empresaId,
          usuario_id: usuario?.id,
          usuario_email: usuario?.email || 'sistema',
          accion: 'EMITIR_NOTA_CREDITO_VENTA',
          modulo: 'VENTAS',
          entidad_id: ncGuardada.id,
          datos_nuevos: {
            consecutivo,
            factura: factura.consecutivo,
            cliente: factura.cliente?.razon_social,
            total_nota: totalNota,
            motivo_dian: dto.motivo_dian,
            tipo_reembolso: dto.tipo_reembolso,
            asiento_id: asientoNcId,
            asiento_costo_id: asientoCostoId,
          },
        });
      } catch (e) {
        // ignore
      }

      return await this.obtenerNotaCreditoPorId(empresaId, ncGuardada.id);
    } catch (err) {
      await queryRunner.rollbackTransaction();
      throw err;
    } finally {
      await queryRunner.release();
    }
  }

  async obtenerReporteComercial(empresaId: string, fechaInicio?: string, fechaFin?: string) {
    const hoy = new Date().toISOString().slice(0, 10);
    const inicio = fechaInicio || `${hoy.slice(0, 7)}-01`;
    const fin = fechaFin || hoy;

    const facturas = await this.facturaRepo
      .createQueryBuilder('f')
      .leftJoinAndSelect('f.cliente', 'c')
      .leftJoinAndSelect('f.lineas', 'l')
      .leftJoinAndSelect('l.articulo', 'art')
      .where('f.empresa_id = :empresaId', { empresaId })
      .andWhere('f.estado != :anulada', { anulada: EstadoFacturaVenta.ANULADA })
      .andWhere('f.fecha_emision >= :inicio AND f.fecha_emision <= :fin', { inicio, fin })
      .orderBy('f.fecha_emision', 'ASC')
      .getMany();

    const notas = await this.ncRepo
      .createQueryBuilder('nc')
      .where('nc.empresa_id = :empresaId', { empresaId })
      .andWhere('nc.fecha_emision >= :inicio AND nc.fecha_emision <= :fin', { inicio, fin })
      .getMany();

    let ventasBrutas = 0;
    let descuentos = 0;
    let ivaTotal = 0;
    let incTotal = 0;
    let totalFacturado = 0;
    let costoTotal = 0;

    const porMedioMap = new Map<string, { medio: string; cantidad: number; total: number }>();
    const porTipoMap = new Map<string, { tipo: string; cantidad: number; total: number }>();
    const porClienteMap = new Map<string, { cliente_id: string; nit: string; nombre: string; facturas: number; neto: number; total: number }>();
    const porArticuloMap = new Map<string, { articulo_id: string; codigo: string; nombre: string; cantidad: number; venta_neta: number; costo: number; margen: number; margen_pct: number }>();
    const porDiaMap = new Map<string, { fecha: string; facturas: number; venta_neta: number; total: number; costo: number }>();

    for (const f of facturas) {
      const sub = Number(f.subtotal || 0);
      const desc = Number(f.total_descuentos || 0);
      const net = Number((sub - desc).toFixed(2));
      const iva = Number(f.total_iva || 0);
      const inc = Number(f.total_inc || 0);
      const tot = Number(f.total_factura || 0);
      const cost = Number(f.costo_total_ventas || 0);

      ventasBrutas += sub;
      descuentos += desc;
      ivaTotal += iva;
      incTotal += inc;
      totalFacturado += tot;
      costoTotal += cost;

      const medioKey = (f.medio_pago || 'EFECTIVO').toUpperCase();
      const prevMedio = porMedioMap.get(medioKey) || { medio: medioKey, cantidad: 0, total: 0 };
      prevMedio.cantidad += 1;
      prevMedio.total = Number((prevMedio.total + tot).toFixed(2));
      porMedioMap.set(medioKey, prevMedio);

      const tipoKey = f.tipo_documento || 'FACTURA_VENTA';
      const prevTipo = porTipoMap.get(tipoKey) || { tipo: tipoKey, cantidad: 0, total: 0 };
      prevTipo.cantidad += 1;
      prevTipo.total = Number((prevTipo.total + tot).toFixed(2));
      porTipoMap.set(tipoKey, prevTipo);

      const cliKey = f.cliente_id;
      const prevCli = porClienteMap.get(cliKey) || {
        cliente_id: cliKey,
        nit: f.cliente?.numero_identificacion || '',
        nombre: f.cliente?.razon_social || f.cliente?.nombre_completo || 'Cliente',
        facturas: 0,
        neto: 0,
        total: 0,
      };
      prevCli.facturas += 1;
      prevCli.neto = Number((prevCli.neto + net).toFixed(2));
      prevCli.total = Number((prevCli.total + tot).toFixed(2));
      porClienteMap.set(cliKey, prevCli);

      const diaKey = String(f.fecha_emision).slice(0, 10);
      const prevDia = porDiaMap.get(diaKey) || { fecha: diaKey, facturas: 0, venta_neta: 0, total: 0, costo: 0 };
      prevDia.facturas += 1;
      prevDia.venta_neta = Number((prevDia.venta_neta + net).toFixed(2));
      prevDia.total = Number((prevDia.total + tot).toFixed(2));
      prevDia.costo = Number((prevDia.costo + cost).toFixed(2));
      porDiaMap.set(diaKey, prevDia);

      for (const l of f.lineas || []) {
        const artKey = l.articulo_id;
        const lineaVenta = Number(l.subtotal || 0) - Number(l.monto_descuento || 0);
        const lineaCosto = Number(l.costo_total || 0);
        const prevArt = porArticuloMap.get(artKey) || {
          articulo_id: artKey,
          codigo: l.articulo?.codigo || '',
          nombre: l.articulo?.nombre || 'Artículo',
          cantidad: 0,
          venta_neta: 0,
          costo: 0,
          margen: 0,
          margen_pct: 0,
        };
        prevArt.cantidad = Number((prevArt.cantidad + Number(l.cantidad || 0)).toFixed(2));
        prevArt.venta_neta = Number((prevArt.venta_neta + lineaVenta).toFixed(2));
        prevArt.costo = Number((prevArt.costo + lineaCosto).toFixed(2));
        prevArt.margen = Number((prevArt.venta_neta - prevArt.costo).toFixed(2));
        prevArt.margen_pct = prevArt.venta_neta > 0 ? Number(((prevArt.margen / prevArt.venta_neta) * 100).toFixed(2)) : 0;
        porArticuloMap.set(artKey, prevArt);
      }
    }

    const totalNotasCredito = Number(notas.reduce((s, n) => s + Number(n.total_nota || 0), 0).toFixed(2));
    const ventasNetas = Number((ventasBrutas - descuentos).toFixed(2));
    const margenBruto = Number((ventasNetas - costoTotal).toFixed(2));
    const margenPct = ventasNetas > 0 ? Number(((margenBruto / ventasNetas) * 100).toFixed(2)) : 0;

    return {
      fecha_inicio: inicio,
      fecha_fin: fin,
      kpis: {
        cantidad_facturas: facturas.length,
        ventas_brutas: Number(ventasBrutas.toFixed(2)),
        descuentos: Number(descuentos.toFixed(2)),
        ventas_netas: ventasNetas,
        iva_generado: Number(ivaTotal.toFixed(2)),
        inc_generado: Number(incTotal.toFixed(2)),
        total_facturado: Number(totalFacturado.toFixed(2)),
        notas_credito_total: totalNotasCredito,
        costo_ventas: Number(costoTotal.toFixed(2)),
        margen_bruto: margenBruto,
        margen_pct: margenPct,
      },
      por_medio_pago: Array.from(porMedioMap.values()),
      por_tipo_documento: Array.from(porTipoMap.values()),
      top_clientes: Array.from(porClienteMap.values()).sort((a, b) => b.total - a.total),
      por_articulo: Array.from(porArticuloMap.values()).sort((a, b) => b.venta_neta - a.venta_neta),
      por_dia: Array.from(porDiaMap.values()),
    };
  }

  private async buscarCuentaPuc(
    empresaId: string,
    codigosPrioritarios: (string | null | undefined)[],
    clasePreferida?: ClaseCuenta,
  ): Promise<PucCuenta> {
    const limpios = codigosPrioritarios.filter((c): c is string => !!c && c.trim().length > 0);
    for (const cod of limpios) {
      let c = await this.pucRepo.findOne({
        where: { empresa_id: empresaId, codigo: cod.trim(), permite_movimiento: true },
      });
      if (c) return c;

      c = await this.pucRepo.findOne({
        where: { empresa_id: empresaId, codigo: Like(`${cod.trim()}%`), permite_movimiento: true },
        order: { codigo: 'ASC' },
      });
      if (c) return c;
    }

    if (clasePreferida) {
      const c = await this.pucRepo.findOne({
        where: { empresa_id: empresaId, clase: clasePreferida, permite_movimiento: true },
        order: { codigo: 'ASC' },
      });
      if (c) return c;
    }

    throw new BadRequestException(
      `No se encontró una cuenta contable auxiliar en el PUC para [${limpios.join(', ')}]. Verifique el catálogo de cuentas.`,
    );
  }

  // =========================================================================
  // SPRINT 21: CUENTAS EN ESPERA / MESAS POS & CUPO FIADO RÁPIDO
  // =========================================================================

  async listarCuentasEspera(empresaId: string): Promise<PosCuentaEspera[]> {
    if (!this.esperaRepo) return [];
    return await this.esperaRepo.find({
      where: { empresa_id: empresaId, estado: 'ABIERTA' },
      order: { updated_at: 'DESC' },
    });
  }

  async guardarCuentaEspera(
    empresaId: string,
    dto: UpsertPosCuentaEsperaDto,
    usuario?: any,
  ): Promise<PosCuentaEspera> {
    if (!this.esperaRepo) {
      throw new BadRequestException('Repositorio de cuentas en espera no disponible.');
    }
    let entidad: PosCuentaEspera;
    if (dto.id) {
      const existente = await this.esperaRepo.findOne({ where: { id: dto.id, empresa_id: empresaId } });
      if (!existente) {
        throw new NotFoundException(`Cuenta en espera '${dto.id}' no encontrada.`);
      }
      entidad = existente;
    } else {
      entidad = this.esperaRepo.create({
        empresa_id: empresaId,
        estado: 'ABIERTA',
        usuario_id: usuario?.id || null,
        creado_por: usuario?.email || usuario?.nombre || 'POS',
      });
    }

    entidad.etiqueta = dto.etiqueta.trim();
    entidad.canal = dto.canal || 'MOSTRADOR';
    entidad.cliente_id = dto.cliente_id || null;
    entidad.bodega_id = dto.bodega_id || null;
    entidad.caja_mayor_id = dto.caja_mayor_id || null;
    entidad.propina = Number(dto.propina || 0);
    entidad.lineas = dto.lineas || [];
    entidad.observaciones = dto.observaciones || null;
    entidad.total_estimado = Number(dto.total_estimado || 0);
    entidad.estado = 'ABIERTA';

    const guardada = await this.esperaRepo.save(entidad);
    await this.auditoriaService
      .registrarLog({
        empresa_id: empresaId,
        usuario_id: usuario?.id,
        usuario_email: usuario?.email || 'pos',
        accion: dto.id ? 'ACTUALIZAR_CUENTA_ESPERA_POS' : 'CREAR_CUENTA_ESPERA_POS',
        modulo: 'VENTAS',
        entidad_id: guardada.id,
        datos_nuevos: {
          etiqueta: guardada.etiqueta,
          canal: guardada.canal,
          total_estimado: guardada.total_estimado,
          lineas_count: guardada.lineas?.length || 0,
        },
      })
      .catch(() => null);

    return (
      (await this.esperaRepo.findOne({ where: { id: guardada.id } })) ||
      guardada
    );
  }

  async cancelarCuentaEspera(empresaId: string, id: string, usuario?: any) {
    if (!this.esperaRepo) {
      throw new BadRequestException('Repositorio de cuentas en espera no disponible.');
    }
    const cuenta = await this.esperaRepo.findOne({ where: { id, empresa_id: empresaId } });
    if (!cuenta) {
      throw new NotFoundException(`Cuenta en espera '${id}' no encontrada.`);
    }
    cuenta.estado = 'CANCELADA';
    await this.esperaRepo.save(cuenta);
    await this.auditoriaService
      .registrarLog({
        empresa_id: empresaId,
        usuario_id: usuario?.id,
        usuario_email: usuario?.email || 'pos',
        accion: 'CANCELAR_CUENTA_ESPERA_POS',
        modulo: 'VENTAS',
        entidad_id: id,
        datos_anteriores: { etiqueta: cuenta.etiqueta, total_estimado: cuenta.total_estimado },
      })
      .catch(() => null);
    return { cancelada: true, id };
  }

  async obtenerResumenFiadoCliente(empresaId: string, clienteId: string) {
    const cliente = await this.terceroRepo.findOne({
      where: { id: clienteId, empresa_id: empresaId },
    });
    if (!cliente) {
      throw new NotFoundException(`Cliente '${clienteId}' no encontrado en la empresa.`);
    }

    const pendientes = await this.cxcRepo.find({
      where: { empresa_id: empresaId, tercero_id: clienteId },
      order: { fecha_vencimiento: 'ASC' },
    });
    const activas = pendientes.filter(
      (c) => c.estado !== EstadoCuentaPorCobrar.ANULADA && Number(c.saldo_pendiente || 0) > 0.01,
    );
    const saldoFiadoActual = Number(
      activas.reduce((s, c) => s + Number(c.saldo_pendiente || 0), 0).toFixed(2),
    );
    const aplicaCupo = Boolean((cliente as any).aplica_cupo_credito);
    const cupoCredito = Number((cliente as any).cupo_credito || 0);
    const cupoDisponible = aplicaCupo
      ? Math.max(0, Number((cupoCredito - saldoFiadoActual).toFixed(2)))
      : null;

    return {
      cliente_id: cliente.id,
      nombre_cliente: cliente.razon_social || cliente.nombre_completo,
      numero_identificacion: cliente.numero_identificacion,
      aplica_cupo_credito: aplicaCupo,
      cupo_credito: cupoCredito,
      dias_credito: Number((cliente as any).dias_credito || 30),
      saldo_fiado_actual: saldoFiadoActual,
      cupo_disponible: cupoDisponible,
      facturas_pendientes: activas,
    };
  }

  // =========================================================================
  // SPRINT 22: RESOLUCIONES DIAN, XML UBL 2.1 / CUFE / QR & CICLO B2B
  // =========================================================================

  async listarResolucionesDian(empresaId: string) {
    if (!this.resolucionRepo) return [];
    const lista = await this.resolucionRepo.find({
      where: { empresa_id: empresaId },
      order: { created_at: 'DESC' },
    });
    const ids = lista.map((r) => r.id);
    const usoMap = new Map<string, number>();
    if (ids.length > 0) {
      const rows: any[] = await this.dataSource
        .query(
          `SELECT resolucion_dian_id, COUNT(1)::int AS total FROM contabilidad.ventas_facturas WHERE resolucion_dian_id = ANY($1) GROUP BY resolucion_dian_id`,
          [ids],
        )
        .catch(() => []);
      for (const row of rows || []) {
        usoMap.set(row.resolucion_dian_id, Number(row.total || 0));
      }
    }
    return lista.map((r) => ({
      ...r,
      en_uso: (usoMap.get(r.id) || 0) > 0,
      usos_count: usoMap.get(r.id) || 0,
    }));
  }

  async crearResolucionDian(empresaId: string, dto: CreateResolucionDianDto, usuario?: any) {
    if (!this.resolucionRepo) {
      throw new BadRequestException('Repositorio de resoluciones DIAN no inicializado.');
    }
    if (Number(dto.rango_hasta) < Number(dto.rango_desde)) {
      throw new BadRequestException('El rango_hasta debe ser mayor o igual al rango_desde.');
    }
    const tipo = dto.tipo_documento || 'FACTURA_VENTA';
    if (dto.predeterminada) {
      await this.resolucionRepo.update(
        { empresa_id: empresaId, tipo_documento: tipo },
        { predeterminada: false },
      );
    }

    const creada = await this.resolucionRepo.save(
      this.resolucionRepo.create({
        empresa_id: empresaId,
        tipo_documento: tipo,
        prefijo: dto.prefijo.trim().toUpperCase(),
        numero_resolucion: dto.numero_resolucion?.trim() || 'SIN-AUTORIZACION-LOCAL',
        fecha_resolucion: dto.fecha_resolucion,
        fecha_vigencia_desde: dto.fecha_vigencia_desde,
        fecha_vigencia_hasta: dto.fecha_vigencia_hasta,
        rango_desde: Number(dto.rango_desde),
        rango_hasta: Number(dto.rango_hasta),
        consecutivo_actual: Number(dto.consecutivo_actual ?? Number(dto.rango_desde) - 1),
        clave_tecnica: dto.clave_tecnica?.trim() || null,
        software_id: dto.software_id?.trim() || null,
        software_pin: dto.software_pin?.trim() || null,
        ambiente: dto.ambiente || 'SIN_AUTORIZACION',
        activa: dto.activa ?? true,
        predeterminada: dto.predeterminada ?? false,
        observaciones: dto.observaciones?.trim() || null,
      }),
    );

    await this.auditoriaService
      .registrarLog({
        empresa_id: empresaId,
        usuario_id: usuario?.id,
        usuario_email: usuario?.email || 'sistema',
        accion: 'CREAR_RESOLUCION_DIAN',
        modulo: 'VENTAS',
        entidad_id: creada.id,
        datos_nuevos: {
          prefijo: creada.prefijo,
          numero_resolucion: creada.numero_resolucion,
          ambiente: creada.ambiente,
          rango: `${creada.rango_desde}-${creada.rango_hasta}`,
        },
      })
      .catch(() => null);

    return creada;
  }

  async actualizarResolucionDian(
    empresaId: string,
    id: string,
    dto: Partial<CreateResolucionDianDto>,
    usuario?: any,
  ) {
    if (!this.resolucionRepo) {
      throw new BadRequestException('Repositorio de resoluciones DIAN no inicializado.');
    }
    const res = await this.resolucionRepo.findOne({ where: { id, empresa_id: empresaId } });
    if (!res) {
      throw new NotFoundException(`Resolución DIAN '${id}' no encontrada.`);
    }
    const anterior = {
      prefijo: res.prefijo,
      ambiente: res.ambiente,
      activa: res.activa,
      predeterminada: res.predeterminada,
      fecha_vigencia_hasta: res.fecha_vigencia_hasta,
    };

    if (dto.predeterminada) {
      await this.resolucionRepo.update(
        { empresa_id: empresaId, tipo_documento: dto.tipo_documento || res.tipo_documento },
        { predeterminada: false },
      );
    }

    Object.assign(res, {
      ...(dto.prefijo !== undefined ? { prefijo: dto.prefijo.trim().toUpperCase() } : {}),
      ...(dto.numero_resolucion !== undefined ? { numero_resolucion: dto.numero_resolucion?.trim() || 'SIN-AUTORIZACION-LOCAL' } : {}),
      ...(dto.fecha_resolucion !== undefined ? { fecha_resolucion: dto.fecha_resolucion } : {}),
      ...(dto.fecha_vigencia_desde !== undefined ? { fecha_vigencia_desde: dto.fecha_vigencia_desde } : {}),
      ...(dto.fecha_vigencia_hasta !== undefined ? { fecha_vigencia_hasta: dto.fecha_vigencia_hasta } : {}),
      ...(dto.rango_desde !== undefined ? { rango_desde: Number(dto.rango_desde) } : {}),
      ...(dto.rango_hasta !== undefined ? { rango_hasta: Number(dto.rango_hasta) } : {}),
      ...(dto.consecutivo_actual !== undefined ? { consecutivo_actual: Number(dto.consecutivo_actual) } : {}),
      ...(dto.clave_tecnica !== undefined ? { clave_tecnica: dto.clave_tecnica?.trim() || null } : {}),
      ...(dto.software_id !== undefined ? { software_id: dto.software_id?.trim() || null } : {}),
      ...(dto.software_pin !== undefined ? { software_pin: dto.software_pin?.trim() || null } : {}),
      ...(dto.ambiente !== undefined ? { ambiente: dto.ambiente } : {}),
      ...(dto.activa !== undefined ? { activa: dto.activa } : {}),
      ...(dto.predeterminada !== undefined ? { predeterminada: dto.predeterminada } : {}),
      ...(dto.observaciones !== undefined ? { observaciones: dto.observaciones?.trim() || null } : {}),
    });

    const guardada = await this.resolucionRepo.save(res);
    await this.auditoriaService
      .registrarLog({
        empresa_id: empresaId,
        usuario_id: usuario?.id,
        usuario_email: usuario?.email || 'sistema',
        accion: 'ACTUALIZAR_RESOLUCION_DIAN',
        modulo: 'VENTAS',
        entidad_id: guardada.id,
        datos_anteriores: anterior,
        datos_nuevos: {
          prefijo: guardada.prefijo,
          ambiente: guardada.ambiente,
          activa: guardada.activa,
          predeterminada: guardada.predeterminada,
        },
      })
      .catch(() => null);
    return guardada;
  }

  async eliminarResolucionDian(empresaId: string, id: string, usuario?: any) {
    if (!this.resolucionRepo) {
      throw new BadRequestException('Repositorio de resoluciones DIAN no inicializado.');
    }
    const res = await this.resolucionRepo.findOne({ where: { id, empresa_id: empresaId } });
    if (!res) {
      throw new NotFoundException(`Resolución DIAN '${id}' no encontrada.`);
    }
    const rows: any[] = await this.dataSource
      .query(`SELECT COUNT(1)::int AS total FROM contabilidad.ventas_facturas WHERE resolucion_dian_id = $1`, [id])
      .catch(() => [{ total: 0 }]);
    if (Number(rows?.[0]?.total || 0) > 0) {
      throw new BadRequestException(
        `La resolución '${res.prefijo}' tiene ${rows[0].total} factura(s) emitida(s). Inactívela en lugar de eliminarla.`,
      );
    }
    await this.resolucionRepo.delete(id);
    await this.auditoriaService
      .registrarLog({
        empresa_id: empresaId,
        usuario_id: usuario?.id,
        usuario_email: usuario?.email || 'sistema',
        accion: 'ELIMINAR_RESOLUCION_DIAN',
        modulo: 'VENTAS',
        entidad_id: id,
        datos_anteriores: { prefijo: res.prefijo, numero_resolucion: res.numero_resolucion },
      })
      .catch(() => null);
    return { eliminada: true, id };
  }

  async obtenerXmlUblFactura(empresaId: string, facturaId: string) {
    const factura = await this.obtenerFacturaPorId(empresaId, facturaId);
    const empresaObj = this.empresaRepo
      ? await this.empresaRepo.findOne({ where: { id: empresaId } }).catch(() => null)
      : null;
    const resolucion =
      factura.resolucion_dian_id && this.resolucionRepo
        ? await this.resolucionRepo.findOne({ where: { id: factura.resolucion_dian_id } }).catch(() => null)
        : null;

    const ambiente = resolucion?.ambiente || 'SIN_AUTORIZACION';
    const cufe =
      factura.cufe ||
      calcularCufeDianUbl({
        numeroFactura: factura.consecutivo,
        fechaEmision: String(factura.fecha_emision).slice(0, 10),
        horaEmision: '12:00:00-05:00',
        subtotalSinImpuestos: Number((Number(factura.subtotal || 0) - Number(factura.total_descuentos || 0)).toFixed(2)),
        valorIva: Number(factura.total_iva || 0),
        valorInc: Number(factura.total_inc || 0),
        totalFactura: Number(factura.total_factura || 0),
        nitEmisor: empresaObj?.nit || '900000000',
        docAdquiriente: factura.cliente?.numero_identificacion || '222222222222',
        claveTecnica: resolucion?.clave_tecnica,
        ambiente,
      });
    const qrUrl = factura.qr_url || generarQrDianUrl(cufe, ambiente);
    const { xml, xmlHash } = construirXmlUbl21Factura({
      factura,
      empresa: empresaObj,
      resolucion,
      cufe,
      qrUrl,
    });

    if (!factura.cufe || !factura.xml_ubl_hash) {
      await this.facturaRepo
        .update(factura.id, {
          cufe,
          qr_url: qrUrl,
          xml_ubl_hash: xmlHash,
        })
        .catch(() => null);
    }

    return {
      factura_id: factura.id,
      consecutivo: factura.consecutivo,
      ambiente,
      estado_dian: factura.estado_dian || 'SIN_AUTORIZACION',
      autorizado_dian: ambiente === 'PRODUCCION' && Boolean(resolucion?.clave_tecnica),
      mensaje_modo:
        ambiente === 'SIN_AUTORIZACION' || !resolucion?.clave_tecnica
          ? 'Documento XML UBL 2.1 y CUFE generados localmente sin transmisión a DIAN (empresa aún sin autorización/clave técnica DIAN).'
          : `Documento UBL 2.1 listo para transmisión en ambiente ${ambiente}.`,
      cufe,
      qr_url: qrUrl,
      xml_hash: xmlHash,
      xml_ubl: xml,
    };
  }

  async listarDocumentosB2B(
    empresaId: string,
    filtro?: { tipo?: string; estado?: string; search?: string },
  ) {
    if (!this.b2bRepo) return [];
    const qb = this.b2bRepo
      .createQueryBuilder('d')
      .leftJoinAndSelect('d.cliente', 'c')
      .leftJoinAndSelect('d.bodega', 'b')
      .leftJoinAndSelect('d.lineas', 'l')
      .leftJoinAndSelect('l.articulo', 'art')
      .where('d.empresa_id = :empresaId', { empresaId });

    if (filtro?.tipo) qb.andWhere('d.tipo_documento = :tipo', { tipo: filtro.tipo });
    if (filtro?.estado) qb.andWhere('d.estado = :estado', { estado: filtro.estado });
    if (filtro?.search?.trim()) {
      qb.andWhere(
        '(d.consecutivo ILIKE :s OR c.nombre_completo ILIKE :s OR c.numero_identificacion ILIKE :s)',
        { s: `%${filtro.search.trim()}%` },
      );
    }
    return await qb.orderBy('d.created_at', 'DESC').getMany();
  }

  async crearDocumentoB2B(empresaId: string, dto: CreateDocumentoB2BDto, usuario?: any) {
    if (!this.b2bRepo || !this.b2bLineaRepo) {
      throw new BadRequestException('Repositorio B2B no inicializado.');
    }
    const cliente = await this.terceroRepo.findOne({ where: { id: dto.cliente_id, empresa_id: empresaId } });
    if (!cliente) {
      throw new NotFoundException(`Cliente '${dto.cliente_id}' no encontrado en la empresa.`);
    }
    if (!dto.lineas || dto.lineas.length === 0) {
      throw new BadRequestException('El documento B2B debe tener al menos una línea.');
    }

    const pref = dto.tipo_documento === 'COTIZACION' ? 'COT' : dto.tipo_documento === 'PEDIDO' ? 'PED' : 'REM';
    const seq =
      (await this.b2bRepo.count({ where: { empresa_id: empresaId, tipo_documento: dto.tipo_documento } })) + 1;
    const consecutivo = `${pref}-${String(seq).padStart(4, '0')}`;

    const bodegaDefault = await this.bodegaRepo.findOne({
      where: { empresa_id: empresaId, activo: true },
      order: { created_at: 'ASC' },
    });
    const bodegaIdDoc = dto.bodega_id || bodegaDefault?.id || null;

    let subtotalGen = 0;
    let descGen = 0;
    let ivaGen = 0;
    let incGen = 0;
    let costoTotalDespachado = 0;
    const lineasSave: Partial<DocumentoComercialB2BLinea>[] = [];
    const salidasRemision: Array<{ articulo: Articulo; bodegaId: string; cantidad: number; costoUnit: number; costoTotal: number }> = [];

    for (const item of dto.lineas) {
      const art = await this.articuloRepo.findOne({ where: { id: item.articulo_id, empresa_id: empresaId } });
      if (!art) {
        throw new NotFoundException(`Artículo '${item.articulo_id}' no encontrado.`);
      }
      const cant = Number(item.cantidad);
      const precio = Number(item.precio_unitario);
      const descPct = Number(item.porcentaje_descuento || 0);
      const sub = Number((cant * precio).toFixed(2));
      const descMonto = Number(((sub * descPct) / 100).toFixed(2));
      const base = sub - descMonto;
      const tIva = Number(item.tarifa_iva ?? art.tarifa_iva ?? 0);
      const tInc = Number(item.tarifa_inc ?? art.tarifa_inc ?? 0);
      const mIva = Number(((base * tIva) / 100).toFixed(2));
      const mInc = Number(((base * tInc) / 100).toFixed(2));
      const totLin = Number((base + mIva + mInc).toFixed(2));

      let presNombre: string | null = null;
      let factor = 1;
      if (item.presentacion_id && this.presentacionRepo) {
        const pres = await this.presentacionRepo.findOne({ where: { id: item.presentacion_id, empresa_id: empresaId } });
        if (pres) {
          presNombre = pres.nombre;
          factor = Number(pres.factor_conversion || 1);
        }
      }

      const cuBase = Number(art.costo_promedio || 0);
      const qtyBase = Number((cant * factor).toFixed(4));
      const cTot = Number((cuBase * qtyBase).toFixed(2));
      const bodLin = item.bodega_id || bodegaIdDoc;

      if (dto.tipo_documento === 'REMISION' && art.tipo_articulo === 'INVENTARIABLE') {
        if (!bodLin) {
          throw new BadRequestException(`La remisión del artículo '${art.nombre}' requiere una bodega.`);
        }
        const saldo = await this.saldoBodegaRepo.findOne({ where: { articulo_id: art.id, bodega_id: bodLin } });
        const disp = Number(saldo?.stock_actual ?? art.stock_actual ?? 0);
        if (disp < qtyBase) {
          throw new BadRequestException(`Stock insuficiente para remitir [${art.codigo}]. Disponible: ${disp}, Requerido: ${qtyBase}.`);
        }
        costoTotalDespachado = Number((costoTotalDespachado + cTot).toFixed(2));
        salidasRemision.push({ articulo: art, bodegaId: bodLin, cantidad: qtyBase, costoUnit: cuBase, costoTotal: cTot });
      }

      subtotalGen += sub;
      descGen += descMonto;
      ivaGen += mIva;
      incGen += mInc;
      lineasSave.push({
        articulo_id: art.id,
        bodega_id: bodLin,
        presentacion_id: item.presentacion_id || null,
        presentacion_nombre: presNombre,
        cantidad: cant,
        precio_unitario: precio,
        porcentaje_descuento: descPct,
        tarifa_iva: tIva,
        tarifa_inc: tInc,
        subtotal: sub,
        total: totLin,
        costo_unitario: cuBase,
        costo_total: cTot,
        nota_linea: item.nota_linea?.trim() || null,
      });
    }

    const totalDoc = Number((subtotalGen - descGen + ivaGen + incGen).toFixed(2));
    const doc = await this.b2bRepo.save(
      this.b2bRepo.create({
        empresa_id: empresaId,
        tipo_documento: dto.tipo_documento,
        consecutivo,
        cliente_id: cliente.id,
        bodega_id: bodegaIdDoc,
        documento_origen_id: dto.documento_origen_id || null,
        lista_precio_id: dto.lista_precio_id || null,
        fecha_emision: dto.fecha_emision,
        fecha_vencimiento: dto.fecha_vencimiento,
        condicion_pago: dto.condicion_pago || 'CREDITO',
        subtotal: Number(subtotalGen.toFixed(2)),
        total_descuentos: Number(descGen.toFixed(2)),
        total_iva: Number(ivaGen.toFixed(2)),
        total_inc: Number(incGen.toFixed(2)),
        total: totalDoc,
        costo_total_despachado: costoTotalDespachado,
        estado: dto.tipo_documento === 'REMISION' ? 'ENTREGADA' : 'APROBADO',
        observaciones: dto.observaciones?.trim() || null,
        usuario_id: usuario?.id || null,
        creado_por: usuario?.email || usuario?.nombre || 'Sistema',
      }),
    );

    for (const l of lineasSave) {
      await this.b2bLineaRepo.save(this.b2bLineaRepo.create({ ...l, documento_id: doc.id }));
    }

    // Si es REMISION, descontar inventario en Kardex y contabilizar salida NIIF (6135 vs 1435)
    if (dto.tipo_documento === 'REMISION' && salidasRemision.length > 0) {
      for (const s of salidasRemision) {
        const saldo = await this.saldoBodegaRepo.findOne({ where: { articulo_id: s.articulo.id, bodega_id: s.bodegaId } });
        if (saldo) {
          saldo.stock_actual = Number((Number(saldo.stock_actual) - s.cantidad).toFixed(4));
          await this.saldoBodegaRepo.save(saldo);
        }
        s.articulo.stock_actual = Number((Number(s.articulo.stock_actual) - s.cantidad).toFixed(4));
        await this.articuloRepo.save(s.articulo);
        await this.kardexRepo.save(
          this.kardexRepo.create({
            empresa_id: empresaId,
            articulo_id: s.articulo.id,
            bodega_id: s.bodegaId,
            naturaleza: 'SALIDA',
            fecha_movimiento: dto.fecha_emision,
            documento_referencia: consecutivo,
            cantidad_entrada: 0,
            costo_unitario_entrada: 0,
            costo_total_entrada: 0,
            cantidad_salida: s.cantidad,
            costo_unitario_salida: s.costoUnit,
            costo_total_salida: s.costoTotal,
            saldo_cantidad_resultante: s.articulo.stock_actual,
            costo_unitario_promedio_resultante: s.costoUnit,
            saldo_costo_total_resultante: Number((s.articulo.stock_actual * s.costoUnit).toFixed(2)),
            observaciones: `Despacho Remisión B2B ${consecutivo} - ${cliente.razon_social || cliente.nombre_completo}`,
          }),
        );
      }

      if (costoTotalDespachado > 0) {
        try {
          const ctaCosto = await this.buscarCuentaPuc(empresaId, ['613505', '6135', '61'], ClaseCuenta.COSTO);
          const ctaInv = await this.buscarCuentaPuc(empresaId, ['143505', '1435', '14'], ClaseCuenta.ACTIVO);
          const asientoCosto = await this.asientosService.create({
            empresa_id: empresaId,
            tipo_comprobante: TipoComprobante.DIA,
            fecha_contable: dto.fecha_emision,
            glosa_general: `Despacho Remisión B2B ${consecutivo} - ${cliente.razon_social || cliente.nombre_completo}`,
            origen_sistema: 'REMISION_B2B',
            origen_documento_id: doc.id,
            lineas: [
              { cuenta_id: ctaCosto.id, tercero_id: cliente.id, debito: costoTotalDespachado, credito: 0, glosa_detalle: `Costo mercancía remitida ${consecutivo}` },
              { cuenta_id: ctaInv.id, tercero_id: cliente.id, debito: 0, credito: costoTotalDespachado, glosa_detalle: `Salida inventario remisión ${consecutivo}` },
            ],
          });
          doc.asiento_costo_id = asientoCosto.id;
          await this.b2bRepo.save(doc);
        } catch {
          // ignore warning if PUC unavailable
        }
      }
    }

    await this.auditoriaService
      .registrarLog({
        empresa_id: empresaId,
        usuario_id: usuario?.id,
        usuario_email: usuario?.email || 'sistema',
        accion: `CREAR_${dto.tipo_documento}_B2B`,
        modulo: 'VENTAS',
        entidad_id: doc.id,
        datos_nuevos: { consecutivo, tipo: dto.tipo_documento, cliente: cliente.nombre_completo, total: totalDoc },
      })
      .catch(() => null);

    return (await this.b2bRepo.findOne({ where: { id: doc.id }, relations: { cliente: true, bodega: true, lineas: { articulo: true } } })) || doc;
  }

  async convertirDocumentoB2B(
    empresaId: string,
    id: string,
    dto: ConvertirDocumentoB2BDto,
    usuario?: any,
  ) {
    if (!this.b2bRepo) throw new BadRequestException('Repositorio B2B no inicializado.');
    const doc = await this.b2bRepo.findOne({
      where: { id, empresa_id: empresaId },
      relations: { cliente: true, lineas: { articulo: true } },
    });
    if (!doc) throw new NotFoundException(`Documento B2B '${id}' no encontrado.`);
    if (doc.estado === 'ANULADO' || doc.estado === 'FACTURADO' || doc.estado === 'CONVERTIDO') {
      throw new BadRequestException(`El documento ${doc.consecutivo} se encuentra en estado ${doc.estado} y no puede convertirse nuevamente.`);
    }

    const hoy = new Date().toISOString().slice(0, 10);
    const fechaEmision = dto.fecha_emision || hoy;
    const fechaVenc = dto.fecha_vencimiento || doc.fecha_vencimiento || fechaEmision;

    if (dto.destino === 'PEDIDO' || dto.destino === 'REMISION') {
      if (doc.tipo_documento === 'REMISION') {
        throw new BadRequestException('Una Remisión solo puede convertirse en Factura de Venta.');
      }
      if (doc.tipo_documento === 'PEDIDO' && dto.destino === 'PEDIDO') {
        throw new BadRequestException('El documento ya es un Pedido.');
      }
      const nuevoDoc = await this.crearDocumentoB2B(
        empresaId,
        {
          tipo_documento: dto.destino,
          cliente_id: doc.cliente_id,
          bodega_id: doc.bodega_id || undefined,
          documento_origen_id: doc.id,
          lista_precio_id: doc.lista_precio_id || undefined,
          fecha_emision: fechaEmision,
          fecha_vencimiento: fechaVenc,
          condicion_pago: doc.condicion_pago,
          observaciones: `Generado desde ${doc.consecutivo}. ${doc.observaciones || ''}`.trim(),
          lineas: (doc.lineas || []).map((l) => ({
            articulo_id: l.articulo_id,
            bodega_id: l.bodega_id || doc.bodega_id || undefined,
            presentacion_id: l.presentacion_id || undefined,
            cantidad: Number(l.cantidad),
            precio_unitario: Number(l.precio_unitario),
            porcentaje_descuento: Number(l.porcentaje_descuento || 0),
            tarifa_iva: Number(l.tarifa_iva || 0),
            tarifa_inc: Number(l.tarifa_inc || 0),
            nota_linea: l.nota_linea || undefined,
          })),
        },
        usuario,
      );
      doc.estado = 'CONVERTIDO';
      await this.b2bRepo.save(doc);
      return { documento_origen: doc, documento_generado: nuevoDoc };
    }

    // Conversión a FACTURA_VENTA (reutiliza stock/costo si viene de REMISION)
    const esDesdeRemision = doc.tipo_documento === 'REMISION';
    const factura = await this.emitirFactura(
      empresaId,
      {
        cliente_id: doc.cliente_id,
        tipo_documento: TipoFacturaVenta.FACTURA_VENTA,
        fecha_emision: fechaEmision,
        fecha_vencimiento: fechaVenc,
        condicion_pago: dto.condicion_pago || (doc.condicion_pago as CondicionPagoVenta) || CondicionPagoVenta.CREDITO,
        medio_pago: dto.medio_pago || (doc.condicion_pago === 'CONTADO' ? 'EFECTIVO' : 'CREDITO'),
        resolucion_dian_id: dto.resolucion_dian_id,
        cuenta_recaudo_id: dto.cuenta_recaudo_id,
        lista_precio_id: doc.lista_precio_id || undefined,
        documento_b2b_origen_id: doc.id,
        reutilizar_salida_remision: esDesdeRemision,
        observaciones: `Facturación B2B desde ${doc.consecutivo}. ${doc.observaciones || ''}`.trim(),
        lineas: (doc.lineas || []).map((l) => ({
          articulo_id: l.articulo_id,
          bodega_id: l.bodega_id || doc.bodega_id || undefined,
          presentacion_id: l.presentacion_id || undefined,
          cantidad: Number(l.cantidad),
          precio_unitario: Number(l.precio_unitario),
          porcentaje_descuento: Number(l.porcentaje_descuento || 0),
          tarifa_iva: Number(l.tarifa_iva || 0),
          tarifa_inc: Number(l.tarifa_inc || 0),
          nota_linea: l.nota_linea || undefined,
        })),
      },
      usuario,
    );

    if (esDesdeRemision) {
      await this.facturaRepo
        .update(factura.id, {
          costo_total_ventas: Number(doc.costo_total_despachado || 0),
          asiento_costo_id: doc.asiento_costo_id || null,
        })
        .catch(() => null);
    }

    doc.estado = 'FACTURADO';
    doc.factura_venta_id = factura.id;
    await this.b2bRepo.save(doc);

    return { documento_origen: doc, factura_generada: factura };
  }

  async anularDocumentoB2B(empresaId: string, id: string, motivo: string, usuario?: any) {
    if (!this.b2bRepo) throw new BadRequestException('Repositorio B2B no inicializado.');
    const doc = await this.b2bRepo.findOne({
      where: { id, empresa_id: empresaId },
      relations: { lineas: { articulo: true } },
    });
    if (!doc) throw new NotFoundException(`Documento B2B '${id}' no encontrado.`);
    if (doc.estado === 'ANULADO') {
      throw new BadRequestException(`El documento ${doc.consecutivo} ya está anulado.`);
    }
    if (doc.estado === 'FACTURADO' || doc.estado === 'CONVERTIDO') {
      throw new BadRequestException(
        `No se puede anular ${doc.consecutivo} porque ya fue ${doc.estado.toLowerCase()}. Anule primero el documento sucesor.`,
      );
    }

    if (doc.tipo_documento === 'REMISION') {
      for (const lin of doc.lineas || []) {
        if (lin.articulo?.tipo_articulo === 'INVENTARIABLE' && lin.bodega_id) {
          const saldo = await this.saldoBodegaRepo.findOne({
            where: { articulo_id: lin.articulo_id, bodega_id: lin.bodega_id },
          });
          if (saldo) {
            saldo.stock_actual = Number((Number(saldo.stock_actual) + Number(lin.cantidad)).toFixed(4));
            await this.saldoBodegaRepo.save(saldo);
          }
          const art = await this.articuloRepo.findOne({ where: { id: lin.articulo_id } });
          if (art) {
            art.stock_actual = Number((Number(art.stock_actual) + Number(lin.cantidad)).toFixed(4));
            await this.articuloRepo.save(art);
          }
          await this.kardexRepo.save(
            this.kardexRepo.create({
              empresa_id: empresaId,
              articulo_id: lin.articulo_id,
              bodega_id: lin.bodega_id,
              naturaleza: 'ENTRADA',
              fecha_movimiento: new Date().toISOString().slice(0, 10),
              documento_referencia: `ANUL-${doc.consecutivo}`,
              cantidad_entrada: Number(lin.cantidad),
              costo_unitario_entrada: Number(lin.costo_unitario || 0),
              costo_total_entrada: Number(lin.costo_total || 0),
              cantidad_salida: 0,
              costo_unitario_salida: 0,
              costo_total_salida: 0,
              saldo_cantidad_resultante: art ? art.stock_actual : 0,
              costo_unitario_promedio_resultante: Number(lin.costo_unitario || 0),
              saldo_costo_total_resultante: art ? Number((art.stock_actual * Number(lin.costo_unitario || 0)).toFixed(2)) : 0,
              observaciones: `Reingreso por anulación de remisión ${doc.consecutivo}: ${motivo}`,
            }),
          );
        }
      }
      if (doc.asiento_costo_id) {
        await this.asientosService.anular(doc.asiento_costo_id, motivo, usuario?.id).catch(() => null);
      }
    }

    doc.estado = 'ANULADO';
    doc.observaciones = `${doc.observaciones || ''} [ANULADO: ${motivo}]`.trim();
    const guardado = await this.b2bRepo.save(doc);

    await this.auditoriaService
      .registrarLog({
        empresa_id: empresaId,
        usuario_id: usuario?.id,
        usuario_email: usuario?.email || 'sistema',
        accion: 'ANULAR_DOCUMENTO_B2B',
        modulo: 'VENTAS',
        entidad_id: doc.id,
        datos_nuevos: { consecutivo: doc.consecutivo, motivo },
      })
      .catch(() => null);

    return guardado;
  }

  // ============================================================================
  // NOTAS DÉBITO DE VENTAS (ND-XXXX — Incremento Cartera CxC / Intereses / Mayor Valor)
  // ============================================================================

  async listarNotasDebito(empresaId: string): Promise<NotaDebitoVenta[]> {
    if (!this.ndRepo) return [];
    return await this.ndRepo.find({
      where: { empresa_id: empresaId },
      relations: { cliente: true, factura: true, cuenta_ingreso: true, asiento: true },
      order: { created_at: 'DESC' },
    });
  }

  async emitirNotaDebito(
    empresaId: string,
    dto: CreateNotaDebitoDto,
    usuario?: any,
  ): Promise<NotaDebitoVenta> {
    if (!this.ndRepo) throw new BadRequestException('Repositorio de Notas Débito no disponible.');

    const cliente = await this.terceroRepo.findOne({ where: { id: dto.cliente_id, empresa_id: empresaId } });
    if (!cliente) throw new NotFoundException('Cliente no encontrado.');

    const ctaIngreso = await this.pucRepo.findOne({
      where: { id: dto.cuenta_ingreso_id, empresa_id: empresaId, permite_movimiento: true },
    });
    if (!ctaIngreso) {
      throw new BadRequestException('La cuenta de ingreso para la Nota Débito debe ser auxiliar válida.');
    }

    let factura: FacturaVenta | null = null;
    if (dto.factura_id) {
      factura = await this.facturaRepo.findOne({ where: { id: dto.factura_id, empresa_id: empresaId } });
      if (!factura) throw new NotFoundException('Factura de venta asociada no encontrada.');
      if (factura.estado === EstadoFacturaVenta.ANULADA) {
        throw new BadRequestException('No se puede emitir Nota Débito sobre una factura anulada.');
      }
    }

    const subtotal = Number(Number(dto.subtotal).toFixed(2));
    const pctIva = Number(dto.porcentaje_iva || 0);
    const totalIva = Number(((subtotal * pctIva) / 100).toFixed(2));
    const totalNd = Number((subtotal + totalIva).toFixed(2));

    let ctaIva: PucCuenta | null = null;
    if (totalIva > 0) {
      ctaIva = dto.cuenta_iva_id
        ? await this.pucRepo.findOne({ where: { id: dto.cuenta_iva_id, empresa_id: empresaId, permite_movimiento: true } })
        : await this.pucRepo.findOne({
            where: { empresa_id: empresaId, codigo: Like('2408%'), permite_movimiento: true },
            order: { codigo: 'ASC' },
          });
      if (!ctaIva) {
        throw new BadRequestException('Se liquidó IVA en la Nota Débito pero no se encontró cuenta auxiliar 2408.');
      }
    }

    const ctaCxc = await this.pucRepo.findOne({
      where: { empresa_id: empresaId, codigo: Like('1305%'), permite_movimiento: true },
      order: { codigo: 'ASC' },
    });
    if (!ctaCxc) {
      throw new BadRequestException('No existe cuenta auxiliar de Clientes (1305%) para debitar la Nota Débito.');
    }

    const totalPrevias = await this.ndRepo.count({ where: { empresa_id: empresaId } });
    const consecutivo = `ND-${String(totalPrevias + 1).padStart(4, '0')}`;

    const lineasAsiento: any[] = [
      {
        cuenta_id: ctaCxc.id,
        tercero_id: cliente.id,
        debito: totalNd,
        credito: 0,
        glosa_detalle: `${consecutivo} ${dto.concepto} - ${cliente.razon_social || cliente.nombre_completo}`,
        documento_referencia: consecutivo,
      },
      {
        cuenta_id: ctaIngreso.id,
        tercero_id: ctaIngreso.exige_tercero ? cliente.id : undefined,
        debito: 0,
        credito: subtotal,
        glosa_detalle: `Ingreso Nota Débito ${consecutivo}: ${dto.observaciones}`,
        documento_referencia: consecutivo,
      },
    ];
    if (totalIva > 0 && ctaIva) {
      lineasAsiento.push({
        cuenta_id: ctaIva.id,
        tercero_id: ctaIva.exige_tercero ? cliente.id : undefined,
        debito: 0,
        credito: totalIva,
        base_impuesto: subtotal,
        glosa_detalle: `IVA generado ${pctIva}% sobre ${consecutivo}`,
        documento_referencia: consecutivo,
      });
    }

    const asiento = await this.asientosService.create({
      empresa_id: empresaId,
      tipo_comprobante: TipoComprobante.CAU,
      fecha_contable: dto.fecha_emision,
      glosa_general: `Nota Débito Ventas ${consecutivo} (${dto.concepto}) - ${dto.observaciones}`,
      origen_sistema: 'VENTAS_NOTA_DEBITO',
      origen_documento_tipo: 'NOTA_DEBITO_VENTA',
      origen_documento_id: `${empresaId}_${consecutivo}`,
      created_by: usuario?.id || usuario?.sub,
      lineas: lineasAsiento,
    });

    // Actualizar CuentaPorCobrar vinculada o crear nueva CxC por ND
    let cxc: CuentaPorCobrar | null = null;
    if (factura) {
      cxc = await this.cxcRepo.findOne({
        where: { empresa_id: empresaId, numero_factura: factura.consecutivo, tercero_id: cliente.id },
      });
    }
    if (cxc && cxc.estado !== EstadoCuentaPorCobrar.ANULADA) {
      cxc.total_factura = Number((Number(cxc.total_factura) + totalNd).toFixed(2));
      cxc.saldo_pendiente = Number((Number(cxc.saldo_pendiente) + totalNd).toFixed(2));
      if (cxc.estado === EstadoCuentaPorCobrar.COBRADA_TOTAL) {
        cxc.estado = EstadoCuentaPorCobrar.COBRADA_PARCIAL;
      }
      await this.cxcRepo.save(cxc);
    } else {
      cxc = await this.cxcRepo.save(
        this.cxcRepo.create({
          empresa_id: empresaId,
          tercero_id: cliente.id,
          asiento_id: asiento.id,
          cuenta_activo_id: ctaCxc.id,
          numero_factura: consecutivo,
          fecha_emision: dto.fecha_emision,
          fecha_vencimiento: dto.fecha_emision,
          subtotal,
          total_impuestos: totalIva,
          total_retenciones: 0,
          total_factura: totalNd,
          saldo_pendiente: totalNd,
          estado: EstadoCuentaPorCobrar.PENDIENTE,
        }),
      );
    }

    const cude = createHash('sha384')
      .update(`${empresaId}|${consecutivo}|${dto.fecha_emision}|${totalNd}|${cliente.numero_identificacion}`)
      .digest('hex');

    const nd = this.ndRepo.create({
      empresa_id: empresaId,
      consecutivo,
      factura_id: factura?.id || null,
      cliente_id: cliente.id,
      fecha_emision: dto.fecha_emision,
      concepto: dto.concepto,
      observaciones: dto.observaciones.trim(),
      subtotal,
      porcentaje_iva: pctIva,
      total_iva: totalIva,
      total_nd: totalNd,
      cude,
      cuenta_ingreso_id: ctaIngreso.id,
      cuenta_iva_id: ctaIva?.id || null,
      asiento_id: asiento.id,
      cxc_id: cxc.id,
      estado: EstadoNotaDebitoVenta.EMITIDA,
      creado_por: usuario?.email || 'SISTEMA',
    });

    const guardada = await this.ndRepo.save(nd);
    await this.auditoriaService
      .registrarLog({
        empresa_id: empresaId,
        usuario_id: usuario?.id,
        usuario_email: usuario?.email || 'sistema',
        accion: 'EMITIR_NOTA_DEBITO_VENTA',
        modulo: 'VENTAS',
        entidad_id: guardada.id,
        datos_nuevos: { consecutivo, total_nd: totalNd, cude, cxc_id: cxc.id },
      })
      .catch(() => null);

    return guardada;
  }

  async anularNotaDebito(
    empresaId: string,
    id: string,
    motivo: string,
    usuario?: any,
  ): Promise<NotaDebitoVenta> {
    if (!this.ndRepo) throw new BadRequestException('Repositorio de Notas Débito no disponible.');
    const nd = await this.ndRepo.findOne({ where: { id, empresa_id: empresaId } });
    if (!nd) throw new NotFoundException('Nota Débito no encontrada.');
    if (nd.estado === EstadoNotaDebitoVenta.ANULADA) {
      throw new BadRequestException('La Nota Débito ya está anulada.');
    }

    if (nd.cxc_id) {
      const cxc = await this.cxcRepo.findOne({ where: { id: nd.cxc_id, empresa_id: empresaId } });
      if (cxc && cxc.estado !== EstadoCuentaPorCobrar.ANULADA) {
        if (Number(cxc.saldo_pendiente) + 0.01 < Number(nd.total_nd)) {
          throw new BadRequestException(
            'Regla LIFO: no se puede anular la Nota Débito porque su saldo en cartera ya fue recaudado total o parcialmente.',
          );
        }
        cxc.saldo_pendiente = Number(Math.max(0, Number(cxc.saldo_pendiente) - Number(nd.total_nd)).toFixed(2));
        cxc.total_factura = Number(Math.max(0, Number(cxc.total_factura) - Number(nd.total_nd)).toFixed(2));
        if (cxc.numero_factura === nd.consecutivo && cxc.saldo_pendiente <= 0) {
          cxc.estado = EstadoCuentaPorCobrar.ANULADA;
        } else if (cxc.saldo_pendiente <= 0 && cxc.total_factura > 0) {
          cxc.estado = EstadoCuentaPorCobrar.COBRADA_TOTAL;
        }
        await this.cxcRepo.save(cxc);
      }
    }

    if (nd.asiento_id) {
      await this.asientosService.anular(nd.asiento_id, motivo, usuario?.id || usuario?.sub, true);
    }

    nd.estado = EstadoNotaDebitoVenta.ANULADA;
    nd.observaciones = `${nd.observaciones} [ANULADA: ${motivo}]`;
    const guardada = await this.ndRepo.save(nd);

    await this.auditoriaService
      .registrarLog({
        empresa_id: empresaId,
        usuario_id: usuario?.id,
        usuario_email: usuario?.email || 'sistema',
        accion: 'ANULAR_NOTA_DEBITO_VENTA',
        modulo: 'VENTAS',
        entidad_id: nd.id,
        datos_nuevos: { consecutivo: nd.consecutivo, motivo },
      })
      .catch(() => null);

    return guardada;
  }
}
