import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, IsNull, Like } from 'typeorm';
import { Articulo } from './entities/articulo.entity.js';
import { SaldoBodega } from './entities/saldo-bodega.entity.js';
import { KardexMovimiento } from './entities/kardex-movimiento.entity.js';
import { EntradaAlmacen } from './entities/entrada-almacen.entity.js';
import { EntradaAlmacenLinea } from './entities/entrada-almacen-linea.entity.js';
import { NotaAjuste } from './entities/nota-ajuste.entity.js';
import { NotaAjusteLinea } from './entities/nota-ajuste-linea.entity.js';
import { LoteArticulo } from './entities/lote-articulo.entity.js';
import { PresentacionArticulo } from './entities/presentacion-articulo.entity.js';
import { ComboComponente } from './entities/combo-componente.entity.js';
import { ListaPrecio, ListaPrecioItem } from './entities/lista-precio.entity.js';
import { Bodega } from '../parametros/entities/bodega.entity.js';
import { TipoMovimiento } from '../parametros/entities/tipo-movimiento.entity.js';
import { OrdenCompra, OrdenCompraLinea } from '../compras/entities/orden-compra.entity.js';
import { CxpService } from '../cxp/cxp.service.js';
import { CuentaPorPagar, EstadoCuentaPorPagar } from '../cxp/entities/cuenta-por-pagar.entity.js';
import { PagoCxp } from '../cxp/entities/pago-cxp.entity.js';
import { PucCuenta, ClaseCuenta } from '../puc/entities/puc.entity.js';
import { AsientosService } from '../asientos/asientos.service.js';
import { AuditoriaService } from '../auditoria/auditoria.service.js';
import { TipoComprobante, EstadoAsiento, Asiento } from '../asientos/entities/asiento.entity.js';
import { CreateAsientoDto } from '../asientos/dto/create-asiento.dto.js';
import { CreateAsientoLineaDto } from '../asientos/dto/create-asiento-linea.dto.js';
import {
  CreateArticuloDto,
  UpdateArticuloDto,
  CreateEntradaAlmacenDto,
  CreateNotaAjusteDto,
  CreateTrasladoDto,
  CreateLoteArticuloDto,
  CreatePresentacionDto,
  UpdatePresentacionDto,
  SetComboComponentesDto,
  RegistrarConteoFisicoDto,
  CreateListaPrecioDto,
  UpdateListaPrecioDto,
  SetListaPrecioItemsDto,
} from './dto/inventarios.dto.js';

@Injectable()
export class InventariosService {
  constructor(
    @InjectRepository(Articulo)
    private readonly articuloRepo: Repository<Articulo>,
    @InjectRepository(SaldoBodega)
    private readonly saldoBodegaRepo: Repository<SaldoBodega>,
    @InjectRepository(KardexMovimiento)
    private readonly kardexRepo: Repository<KardexMovimiento>,
    @InjectRepository(EntradaAlmacen)
    private readonly entradaRepo: Repository<EntradaAlmacen>,
    @InjectRepository(EntradaAlmacenLinea)
    private readonly entradaLineaRepo: Repository<EntradaAlmacenLinea>,
    @InjectRepository(NotaAjuste)
    private readonly notaAjusteRepo: Repository<NotaAjuste>,
    @InjectRepository(NotaAjusteLinea)
    private readonly notaAjusteLineaRepo: Repository<NotaAjusteLinea>,
    @InjectRepository(Bodega)
    private readonly bodegaRepo: Repository<Bodega>,
    @InjectRepository(TipoMovimiento)
    private readonly tipoMovimientoRepo: Repository<TipoMovimiento>,
    @InjectRepository(PucCuenta)
    private readonly pucRepo: Repository<PucCuenta>,
    private readonly cxpService: CxpService,
    private readonly asientosService: AsientosService,
    private readonly auditoriaService: AuditoriaService,
    private readonly dataSource: DataSource,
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
    @InjectRepository(ListaPrecio)
    private readonly listaPrecioRepo?: Repository<ListaPrecio>,
    @Optional()
    @InjectRepository(ListaPrecioItem)
    private readonly listaPrecioItemRepo?: Repository<ListaPrecioItem>,
  ) {}

  // =========================================================================
  // CATÁLOGO MAESTRO DE ARTÍCULOS (NIC 2)
  // =========================================================================

  async listarArticulos(empresaId?: string, filtro?: { tipo?: string; busqueda?: string }): Promise<Articulo[]> {
    const qb = this.articuloRepo.createQueryBuilder('a')
      .leftJoinAndSelect('a.categoria', 'cat')
      .leftJoinAndSelect('a.unidad_medida', 'um');

    if (empresaId) {
      qb.where('(a.empresa_id = :empresaId OR a.empresa_id IS NULL)', { empresaId });
    } else {
      qb.where('a.empresa_id IS NULL');
    }

    if (filtro?.tipo) {
      qb.andWhere('a.tipo_articulo = :tipo', { tipo: filtro.tipo });
    }

    if (filtro?.busqueda) {
      qb.andWhere('(LOWER(a.codigo) LIKE LOWER(:q) OR LOWER(a.nombre) LIKE LOWER(:q) OR a.codigo_barras LIKE :q)', {
        q: `%${filtro.busqueda}%`,
      });
    }

    return await qb.orderBy('a.nombre', 'ASC').getMany();
  }

  async obtenerArticulo(id: string): Promise<Articulo> {
    const art = await this.articuloRepo.findOne({ where: { id } });
    if (!art) {
      throw new NotFoundException(`El artículo con ID '${id}' no existe.`);
    }
    return art;
  }

  async crearArticulo(dto: CreateArticuloDto): Promise<Articulo> {
    const existe = await this.articuloRepo.findOne({
      where: {
        codigo: dto.codigo.toUpperCase(),
        empresa_id: dto.empresa_id ? dto.empresa_id : IsNull(),
      },
    });

    if (existe) {
      throw new ConflictException(`El artículo con código '${dto.codigo}' ya existe.`);
    }

    const nuevo = this.articuloRepo.create({
      ...dto,
      codigo: dto.codigo.toUpperCase(),
      costo_promedio: dto.costo_promedio || 0,
      ultimo_costo_compra: dto.costo_promedio || 0,
      stock_actual: 0,
    });

    return await this.articuloRepo.save(nuevo);
  }

  async actualizarArticulo(id: string, dto: UpdateArticuloDto): Promise<Articulo> {
    const art = await this.obtenerArticulo(id);
    // Blindaje de seguridad: eliminar cualquier intento de mutar campos inmutables
    delete (dto as any).id;
    delete (dto as any).empresa_id;
    delete (dto as any).codigo;
    delete (dto as any).tipo_articulo;
    delete (dto as any).costo_promedio;
    delete (dto as any).stock_actual;
    delete (dto as any).ultimo_costo_compra;
    delete (dto as any).created_at;
    delete (dto as any).updated_at;

    Object.assign(art, dto);
    return await this.articuloRepo.save(art);
  }

  async cambiarEstadoArticulo(id: string, activo: boolean): Promise<Articulo> {
    const art = await this.obtenerArticulo(id);
    art.activo = activo;
    return await this.articuloRepo.save(art);
  }

  // =========================================================================
  // ENTRADAS DE ALMACÉN & MOTOR DE KARDEX (COSTEO PROMEDIO PONDERADO MÓVIL)
  // =========================================================================

  async listarEntradasAlmacen(empresaId?: string): Promise<EntradaAlmacen[]> {
    const qb = this.entradaRepo.createQueryBuilder('e')
      .leftJoinAndSelect('e.proveedor', 'p')
      .leftJoinAndSelect('e.bodega', 'b')
      .leftJoinAndSelect('e.tipo_movimiento', 'tm')
      .leftJoinAndSelect('e.orden_compra', 'oc')
      .leftJoinAndSelect('oc.cxp', 'oc_cxp')
      .leftJoinAndSelect('e.cxp', 'cxp')
      .leftJoinAndSelect('e.lineas', 'l')
      .leftJoinAndSelect('l.articulo', 'art');

    if (empresaId) {
      qb.where('e.empresa_id = :empresaId', { empresaId });
    }

    return await qb.orderBy('e.created_at', 'DESC').getMany();
  }

  async registrarEntradaAlmacen(dto: CreateEntradaAlmacenDto): Promise<EntradaAlmacen> {
    const empresaIdVal = dto.empresa_id;
    if (!empresaIdVal) {
      throw new BadRequestException('empresa_id es obligatorio para registrar una entrada de almacén.');
    }
    if (!dto.lineas || dto.lineas.length === 0) {
      throw new BadRequestException('La entrada de almacén debe tener al menos una línea de producto.');
    }

    // Verificar bodega
    const bodega = await this.bodegaRepo.findOne({ where: { id: dto.bodega_id } });
    if (!bodega) {
      throw new NotFoundException(`La bodega con ID '${dto.bodega_id}' no existe.`);
    }

    // Generar consecutivo si no viene dado
    let numeroEntrada = dto.numero_entrada;
    if (!numeroEntrada) {
      const conteo = await this.entradaRepo.count({
        where: { empresa_id: empresaIdVal },
      });
      numeroEntrada = `EA-${String(conteo + 1).padStart(4, '0')}`;
    }

    // Obtener tipo movimiento por defecto si no viene
    let tipoMovId = dto.tipo_movimiento_id;
    if (!tipoMovId) {
      const tm = await this.tipoMovimientoRepo.findOne({ where: { codigo: 'ENT_COMPRA' } });
      if (tm) tipoMovId = tm.id;
    }

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      // 1. Validaciones estrictas: no permitir negativos ni cantidades en cero
      for (const lin of dto.lineas) {
        const cantidad = Number(lin.cantidad);
        const costoUnitario = Number(lin.costo_unitario);
        if (isNaN(cantidad) || cantidad <= 0) {
          throw new BadRequestException('La cantidad a ingresar debe ser un número positivo mayor a cero.');
        }
        if (isNaN(costoUnitario) || costoUnitario < 0) {
          throw new BadRequestException('El costo unitario no puede ser negativo.');
        }
        if (lin.porcentaje_iva !== undefined && (isNaN(Number(lin.porcentaje_iva)) || Number(lin.porcentaje_iva) < 0)) {
          throw new BadRequestException('El porcentaje de IVA no puede ser un valor negativo.');
        }
      }

      // 2. Control estricto de Orden de Compra: no permitir sobrerecepciones
      let ordenVinculada: OrdenCompra | null = null;
      if (dto.orden_compra_id) {
        ordenVinculada = await queryRunner.manager.findOne(OrdenCompra, {
          where: { id: dto.orden_compra_id },
          relations: { lineas: { articulo: true } },
        });

        if (!ordenVinculada) {
          throw new NotFoundException(`La orden de compra vinculada con ID '${dto.orden_compra_id}' no existe.`);
        }
        if (ordenVinculada.estado === 'RECIBIDA_TOTAL') {
          throw new BadRequestException(
            `La orden de compra '${ordenVinculada.numero_orden}' ya fue recibida en su totalidad y no admite más recepciones.`
          );
        }
        if (ordenVinculada.estado === 'CANCELADA') {
          throw new BadRequestException(
            `La orden de compra '${ordenVinculada.numero_orden}' se encuentra cancelada y no admite recepciones.`
          );
        }

        for (const entLinea of dto.lineas) {
          const oLinea = ordenVinculada.lineas.find((ol) => ol.articulo_id === entLinea.articulo_id);
          if (!oLinea) {
            throw new BadRequestException(
              `El artículo '${entLinea.articulo_id}' no forma parte de la Orden de Compra '${ordenVinculada.numero_orden}'.`
            );
          }
          const solicitada = Number(oLinea.cantidad_solicitada);
          const yaRecibida = Number(oLinea.cantidad_recibida || 0);
          const pendiente = Number((solicitada - yaRecibida).toFixed(2));
          const aRecibir = Number(entLinea.cantidad);

          if (aRecibir > pendiente) {
            const nombreArt = oLinea.articulo?.nombre || entLinea.articulo_id;
            throw new BadRequestException(
              `No es posible ingresar ${aRecibir} unidades de '${nombreArt}'. La Orden de Compra '${ordenVinculada.numero_orden}' solo tiene pendiente ${pendiente} unidad(es) (Solicitado: ${solicitada}, Ya recibido: ${yaRecibida}). No se permiten recepciones en exceso.`
            );
          }
        }
      }

      let totalValorado = 0;
      let totalIva = 0;
      let totalConIva = 0;
      const lineasEntrada: EntradaAlmacenLinea[] = [];

      for (const lin of dto.lineas) {
        const articulo = await queryRunner.manager.findOne(Articulo, { where: { id: lin.articulo_id } });
        if (!articulo) {
          throw new NotFoundException(`El artículo con ID '${lin.articulo_id}' no existe.`);
        }

        const cantidad = Number(lin.cantidad);
        const costoUnitario = Number(lin.costo_unitario);
        const costoTotal = Number((cantidad * costoUnitario).toFixed(2));
        const porcentajeIva = lin.porcentaje_iva !== undefined ? Number(lin.porcentaje_iva) : Number(articulo.tarifa_iva ?? 19);
        const valorIva = Number((costoTotal * (porcentajeIva / 100)).toFixed(2));
        const totalLineaConIva = Number((costoTotal + valorIva).toFixed(2));

        totalValorado += costoTotal;
        totalIva += valorIva;
        totalConIva += totalLineaConIva;

        // 1. Crear línea de entrada
        const loteNum =
          lin.numero_lote?.trim() ||
          (lin.fecha_vencimiento || articulo.maneja_lotes ? `L-${numeroEntrada}-${articulo.codigo}` : null);
        const nuevaLinea = queryRunner.manager.create(EntradaAlmacenLinea, {
          articulo_id: articulo.id,
          cantidad,
          costo_unitario: costoUnitario,
          costo_total: costoTotal,
          porcentaje_iva: porcentajeIva,
          valor_iva: valorIva,
          total_con_iva: totalLineaConIva,
          numero_lote: loteNum,
          fecha_vencimiento: lin.fecha_vencimiento || null,
        });
        lineasEntrada.push(nuevaLinea);

        if (loteNum) {
          let lote = await queryRunner.manager.findOne(LoteArticulo, {
            where: {
              empresa_id: empresaIdVal,
              articulo_id: articulo.id,
              bodega_id: dto.bodega_id,
              numero_lote: loteNum,
            },
          });
          if (!lote) {
            lote = queryRunner.manager.create(LoteArticulo, {
              empresa_id: empresaIdVal,
              articulo_id: articulo.id,
              bodega_id: dto.bodega_id,
              numero_lote: loteNum,
              fecha_ingreso: dto.fecha_entrada,
              fecha_vencimiento: lin.fecha_vencimiento || null,
              cantidad_inicial: cantidad,
              cantidad_disponible: cantidad,
              costo_unitario: costoUnitario,
              activo: true,
            });
          } else {
            lote.cantidad_inicial = Number((Number(lote.cantidad_inicial) + cantidad).toFixed(4));
            lote.cantidad_disponible = Number((Number(lote.cantidad_disponible) + cantidad).toFixed(4));
            if (lin.fecha_vencimiento) lote.fecha_vencimiento = lin.fecha_vencimiento;
            lote.costo_unitario = costoUnitario;
          }
          await queryRunner.manager.save(LoteArticulo, lote).catch(() => null);
        }

        // 2. Actualizar saldo por bodega
        let saldoBodega = await queryRunner.manager.findOne(SaldoBodega, {
          where: {
            empresa_id: empresaIdVal,
            bodega_id: dto.bodega_id,
            articulo_id: articulo.id,
          },
        });

        const stockPrevio = saldoBodega ? Number(saldoBodega.stock_actual) : 0;
        const costoPromedioPrevio = saldoBodega ? Number(saldoBodega.costo_promedio) : Number(articulo.costo_promedio);

        // Fórmula NIIF Costo Promedio Ponderado Móvil
        const nuevoStockBodega = stockPrevio + cantidad;
        let nuevoCostoPromedio = costoUnitario;
        if (nuevoStockBodega > 0) {
          nuevoCostoPromedio = Number(
            ((stockPrevio * costoPromedioPrevio + cantidad * costoUnitario) / nuevoStockBodega).toFixed(2),
          );
        }

        if (!saldoBodega) {
          saldoBodega = queryRunner.manager.create(SaldoBodega, {
            empresa_id: empresaIdVal,
            bodega_id: dto.bodega_id,
            articulo_id: articulo.id,
            stock_actual: nuevoStockBodega,
            costo_promedio: nuevoCostoPromedio,
          });
        } else {
          saldoBodega.stock_actual = nuevoStockBodega;
          saldoBodega.costo_promedio = nuevoCostoPromedio;
        }
        await queryRunner.manager.save(saldoBodega);

        // 3. Actualizar stock global del artículo
        const stockGlobalPrevio = Number(articulo.stock_actual);
        const nuevoStockGlobal = stockGlobalPrevio + cantidad;
        const nuevoCostoPromedioGlobal = nuevoStockGlobal > 0
          ? Number(((stockGlobalPrevio * Number(articulo.costo_promedio) + cantidad * costoUnitario) / nuevoStockGlobal).toFixed(2))
          : costoUnitario;

        articulo.stock_actual = nuevoStockGlobal;
        articulo.costo_promedio = nuevoCostoPromedioGlobal;
        articulo.ultimo_costo_compra = costoUnitario;
        await queryRunner.manager.save(articulo);

        // 4. Registrar movimiento en Kardex inmutable
        const kardex = queryRunner.manager.create(KardexMovimiento, {
          empresa_id: empresaIdVal,
          articulo_id: articulo.id,
          bodega_id: dto.bodega_id,
          tipo_movimiento_id: tipoMovId,
          naturaleza: 'ENTRADA',
          fecha_movimiento: dto.fecha_entrada,
          documento_referencia: numeroEntrada,
          cantidad_entrada: cantidad,
          costo_unitario_entrada: costoUnitario,
          costo_total_entrada: costoTotal,
          cantidad_salida: 0,
          costo_unitario_salida: 0,
          costo_total_salida: 0,
          saldo_cantidad_resultante: nuevoStockBodega,
          costo_unitario_promedio_resultante: nuevoCostoPromedio,
          saldo_costo_total_resultante: Number((nuevoStockBodega * nuevoCostoPromedio).toFixed(2)),
          observaciones: dto.observaciones || `Entrada por compra ${numeroEntrada}`,
        });
        await queryRunner.manager.save(kardex);
      }

      // 5. Determinar número secuencial de entrega y actualizar orden de compra
      let numeroEntrega = 1;
      let esEntregaFinal = false;

      if (ordenVinculada) {
        const conteoPrevias = await queryRunner.manager.count(EntradaAlmacen, {
          where: {
            orden_compra_id: ordenVinculada.id,
            empresa_id: empresaIdVal,
          },
        });
        numeroEntrega = conteoPrevias + 1;

        let todasCompletas = true;
        let algunaRecibida = false;

        for (const oLinea of ordenVinculada.lineas) {
          const entLinea = dto.lineas.find((l) => l.articulo_id === oLinea.articulo_id);
          if (entLinea) {
            oLinea.cantidad_recibida = Number(
              (Number(oLinea.cantidad_recibida || 0) + Number(entLinea.cantidad)).toFixed(2),
            );
            await queryRunner.manager.save(oLinea);
          }
          if (Number(oLinea.cantidad_recibida) > 0) algunaRecibida = true;
          if (Number(oLinea.cantidad_recibida) < Number(oLinea.cantidad_solicitada)) {
            todasCompletas = false;
          }
        }

        if (todasCompletas) {
          ordenVinculada.estado = 'RECIBIDA_TOTAL';
          esEntregaFinal = true;
        } else if (algunaRecibida) {
          ordenVinculada.estado = 'RECIBIDA_PARCIAL';
        }
        await queryRunner.manager.save(ordenVinculada);
      }

      totalValorado = Number(totalValorado.toFixed(2));
      totalIva = Number(totalIva.toFixed(2));
      totalConIva = Number((totalValorado + totalIva).toFixed(2));

      // 6. Crear cabecera EntradaAlmacen
      const entrada = queryRunner.manager.create(EntradaAlmacen, {
        empresa_id: empresaIdVal,
        numero_entrada: numeroEntrada,
        orden_compra_id: dto.orden_compra_id || null,
        proveedor_id: dto.proveedor_id,
        bodega_id: dto.bodega_id,
        tipo_movimiento_id: tipoMovId,
        numero_remision_proveedor: dto.numero_remision_proveedor || null,
        numero_factura_proveedor: dto.numero_factura_proveedor || null,
        fecha_entrada: dto.fecha_entrada,
        estado: 'CONFIRMADA',
        subtotal: totalValorado,
        total_iva: totalIva,
        total_con_iva: totalConIva,
        total_valorado: totalValorado,
        numero_entrega: numeroEntrega,
        es_entrega_final: esEntregaFinal,
        observaciones: dto.observaciones || null,
        lineas: lineasEntrada,
      });

      const guardada = await queryRunner.manager.save(entrada);
      await queryRunner.commitTransaction();

      // 7. Si se solicitó causación inmediata con factura de proveedor
      if (dto.causar_cxp && dto.numero_factura_proveedor) {
        try {
          let subtotalCausar = Number(totalValorado);
          let ivaCausar = Number(totalIva);
          let puenteReclasificar = 0;
          let glosa = `Recepción entrada ${guardada.numero_entrada} - Factura ${dto.numero_factura_proveedor}`;
          let entradasPrevias: EntradaAlmacen[] = [];

          if (dto.orden_compra_id) {
            // Barrer todas las entradas confirmadas previas vinculadas a esta OC que no hayan sido causadas aún
            entradasPrevias = await this.entradaRepo.find({
              where: {
                orden_compra_id: dto.orden_compra_id,
                empresa_id: empresaIdVal,
                estado: 'CONFIRMADA',
              },
            });

            entradasPrevias = entradasPrevias.filter(
              (e) => e.id !== guardada.id && !e.cxp_id,
            );

            if (entradasPrevias.length > 0) {
              const sumaPrevias = entradasPrevias.reduce(
                (sum, e) => sum + Number(e.total_valorado || 0),
                0,
              );
              const sumaIvaPrevias = entradasPrevias.reduce(
                (sum, e) => sum + Number(e.total_iva || 0),
                0,
              );
              puenteReclasificar = entradasPrevias
                .filter((e) => !!e.asiento_puente_id)
                .reduce((sum, e) => sum + Number(e.total_valorado || 0), 0);
              subtotalCausar = Number((subtotalCausar + sumaPrevias).toFixed(2));
              ivaCausar = Number((ivaCausar + sumaIvaPrevias).toFixed(2));

              const listaNumeros = [
                ...entradasPrevias.map((e) => `${e.numero_entrada} (Entr #${e.numero_entrega || 1})`),
                `${guardada.numero_entrada} (Entr #${numeroEntrega})`,
              ].join(', ');
              glosa = `Consolidación entregas [${listaNumeros}] - Factura ${dto.numero_factura_proveedor}`;
            }
          }

          const cxp = await this.cxpService.causarFactura({
            empresa_id: empresaIdVal,
            tercero_id: dto.proveedor_id,
            codigo_concepto: 'COMPRA_INVENTARIO',
            numero_factura_proveedor: dto.numero_factura_proveedor,
            fecha_emision: dto.fecha_factura || dto.fecha_entrada,
            fecha_vencimiento: dto.fecha_vencimiento || dto.fecha_entrada,
            subtotal: subtotalCausar,
            iva_explicito: ivaCausar,
            ...(puenteReclasificar > 0 ? { pasivo_puente_reclasificar: puenteReclasificar } : {}),
            glosa,
          });

          // Vincular cxp_id y factura a la entrada actual
          guardada.cxp_id = cxp.id;
          guardada.numero_factura_proveedor = dto.numero_factura_proveedor;
          await this.entradaRepo.save(guardada);

          // Vincular cxp_id y factura a las entradas previas consolidadas
          for (const prev of entradasPrevias) {
            prev.cxp_id = cxp.id;
            prev.numero_factura_proveedor = dto.numero_factura_proveedor;
            await this.entradaRepo.save(prev);
          }

          // Vincular a la Orden de Compra si aplica
          if (dto.orden_compra_id) {
            const ordenRepo = this.dataSource.getRepository(OrdenCompra);
            const orden = await ordenRepo.findOne({ where: { id: dto.orden_compra_id } });
            if (orden) {
              orden.cxp_id = cxp.id;
              orden.asiento_id = cxp.asiento_id;
              orden.numero_factura_proveedor = dto.numero_factura_proveedor;
              await ordenRepo.save(orden);
            }
          }
        } catch (e: any) {
          throw new BadRequestException(
            `Entrada ${guardada.numero_entrada} registrada, pero falló la causación contable en CxP: ${e.message}`,
          );
        }
      } else if (totalValorado > 0 && this.asientosService?.create) {
        // 7b. Recepción por remisión sin factura aún: contabilizar Pasivo Puente NIIF (1435 Inventario vs 220595/233595 Recibido No Facturado)
        try {
          const ctaInv = await this.buscarCuentaAuxiliar(empresaIdVal, ['143505', '1435', '14'], ClaseCuenta.ACTIVO);
          const ctaPuente =
            (await this.pucRepo.findOne({ where: { empresa_id: empresaIdVal, codigo: '220595', permite_movimiento: true } })) ||
            (await this.pucRepo.findOne({ where: { empresa_id: empresaIdVal, codigo: '233595', permite_movimiento: true } }));
          if (ctaInv && ctaPuente) {
            const asientoPuente = await this.asientosService.create({
              empresa_id: empresaIdVal,
              tipo_comprobante: TipoComprobante.AJU,
              fecha_contable: dto.fecha_entrada,
              glosa_general: `Ingreso mercancía pendiente de facturar ${guardada.numero_entrada}`,
              origen_sistema: 'INVENTARIOS',
              origen_documento_tipo: 'RECIBIDO_NO_FACTURADO',
              origen_documento_id: guardada.id,
              lineas: [
                {
                  cuenta_id: ctaInv.id,
                  tercero_id: dto.proveedor_id,
                  debito: totalValorado,
                  credito: 0,
                  glosa_detalle: `Ingreso Inventario Remisión ${guardada.numero_entrada}`,
                  documento_referencia: dto.numero_remision_proveedor || guardada.numero_entrada,
                },
                {
                  cuenta_id: ctaPuente.id,
                  tercero_id: dto.proveedor_id,
                  debito: 0,
                  credito: totalValorado,
                  glosa_detalle: `Pasivo estimado por facturar ${guardada.numero_entrada}`,
                  documento_referencia: dto.numero_remision_proveedor || guardada.numero_entrada,
                },
              ],
            });
            guardada.asiento_puente_id = asientoPuente.id;
            await this.entradaRepo.save(guardada);
          }
        } catch {
          // Solo omite puente si empresa aún no ha sembrado cuenta 220595/233595
        }
      }

      return guardada;
    } catch (err) {
      await queryRunner.rollbackTransaction();
      throw err;
    } finally {
      await queryRunner.release();
    }
  }

  // =========================================================================
  // NOTAS DE AJUSTE DE INVENTARIO
  // =========================================================================

  private async buscarCuentaAuxiliar(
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
      `No se encontró una cuenta contable auxiliar en el PUC para [${limpios.join(', ')}]. Verifique el catálogo de cuentas de la empresa.`
    );
  }

  async listarNotasAjuste(empresaId?: string): Promise<NotaAjuste[]> {
    const qb = this.notaAjusteRepo.createQueryBuilder('n')
      .leftJoinAndSelect('n.bodega', 'b')
      .leftJoinAndSelect('n.proveedor', 'prov')
      .leftJoinAndSelect('n.entrada_almacen', 'ea')
      .leftJoinAndSelect('ea.lineas', 'eaLineas')
      .leftJoinAndSelect('n.lineas', 'l')
      .leftJoinAndSelect('l.articulo', 'art')
      .leftJoinAndSelect('n.asiento', 'asiento')
      .leftJoinAndSelect('asiento.lineas', 'asientoLineas')
      .leftJoinAndSelect('asientoLineas.cuenta', 'cuenta');

    if (empresaId) {
      qb.where('n.empresa_id = :empresaId', { empresaId });
    }

    return await qb.orderBy('n.created_at', 'DESC').getMany();
  }

  async registrarNotaAjuste(dto: CreateNotaAjusteDto): Promise<NotaAjuste> {
    const empresaIdVal = dto.empresa_id;
    if (!empresaIdVal) {
      throw new BadRequestException('empresa_id es obligatorio para registrar una nota de ajuste.');
    }
    if (!dto.lineas || dto.lineas.length === 0) {
      throw new BadRequestException('La nota de ajuste debe contener al menos una línea.');
    }
    let numeroNota = dto.numero_nota;
    if (!numeroNota) {
      let conteo = await this.notaAjusteRepo.count({
        where: { empresa_id: empresaIdVal },
      });
      numeroNota = `AJ-${String(conteo + 1).padStart(4, '0')}`;
      while (await this.notaAjusteRepo.findOne({ where: { empresa_id: empresaIdVal, numero_nota: numeroNota } })) {
        conteo++;
        numeroNota = `AJ-${String(conteo + 1).padStart(4, '0')}`;
      }
    }

    const articulosMap = new Map<string, Articulo>();
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    let totalAjuste = 0;
    let guardada: NotaAjuste;
    let entradaVinculada: EntradaAlmacen | null = null;
    let cxpAsociada: CuentaPorPagar | null = null;

    try {
      const lineasAjuste: NotaAjusteLinea[] = [];

      if (dto.entrada_almacen_id) {
        entradaVinculada = await queryRunner.manager.findOne(EntradaAlmacen, {
          where: { id: dto.entrada_almacen_id },
          relations: { lineas: { articulo: true }, proveedor: true, bodega: true },
        });

        if (!entradaVinculada) {
          throw new NotFoundException(`La Entrada de Almacén con ID '${dto.entrada_almacen_id}' no existe.`);
        }

        if (entradaVinculada.estado === 'ANULADA') {
          throw new BadRequestException(
            `La Entrada de Almacén '${entradaVinculada.numero_entrada}' se encuentra anulada y no admite devoluciones.`
          );
        }

        // Validación de Factura y Pagos/Abonos:
        // No se puede realizar devolución si la entrada causó una factura y esta ya tiene pagos o abonos.
        if (entradaVinculada.cxp_id) {
          cxpAsociada = await queryRunner.manager.findOne(CuentaPorPagar, {
            where: { id: entradaVinculada.cxp_id },
          });
        } else if (entradaVinculada.orden_compra_id) {
          const orden = await queryRunner.manager.findOne(OrdenCompra, {
            where: { id: entradaVinculada.orden_compra_id },
          });
          if (orden?.cxp_id) {
            cxpAsociada = await queryRunner.manager.findOne(CuentaPorPagar, {
              where: { id: orden.cxp_id },
            });
          }
        }

        if (cxpAsociada) {
          const montoTotal = Number(cxpAsociada.monto_total || 0);
          const saldoPendiente = Number(cxpAsociada.saldo_pendiente || 0);
          const pagado = Number((montoTotal - saldoPendiente).toFixed(2));

          const countPagos = await queryRunner.manager.count(PagoCxp, {
            where: { cuenta_por_pagar_id: cxpAsociada.id, estado: 'APLICADO' },
          });

          if (
            pagado > 0.01 ||
            countPagos > 0 ||
            cxpAsociada.estado === EstadoCuentaPorPagar.PAGADA_PARCIAL ||
            cxpAsociada.estado === EstadoCuentaPorPagar.PAGADA_TOTAL
          ) {
            throw new BadRequestException(
              `No es posible realizar una devolución sobre la Entrada '${entradaVinculada.numero_entrada}'. La factura de proveedor asociada '${cxpAsociada.numero_factura_proveedor}' ya cuenta con pagos o abonos aplicados (Estado: ${cxpAsociada.estado}, Total facturado: $${montoTotal.toLocaleString('es-CO')}, Pagado: $${pagado.toLocaleString('es-CO')}, Saldo pendiente: $${saldoPendiente.toLocaleString('es-CO')}). No se permite devolver compras cuya factura ya tenga pagos registrados.`
            );
          }
        }

        if (!dto.proveedor_id && entradaVinculada.proveedor_id) {
          dto.proveedor_id = entradaVinculada.proveedor_id;
        }
        if (!dto.bodega_id && entradaVinculada.bodega_id) {
          dto.bodega_id = entradaVinculada.bodega_id;
        }

        // Validación estricta de devolución sobre lo efectivamente recibido
        for (const devLin of dto.lineas) {
          const entLin = entradaVinculada.lineas.find((el) => el.articulo_id === devLin.articulo_id);
          if (!entLin) {
            const art = await queryRunner.manager.findOne(Articulo, { where: { id: devLin.articulo_id } });
            throw new BadRequestException(
              `El artículo '${art?.nombre || devLin.articulo_id}' no formó parte de la Entrada de Almacén '${entradaVinculada.numero_entrada}'. Solo es posible devolver artículos que fueron efectivamente recibidos en dicha compra.`
            );
          }
          const cantRecibida = Number(entLin.cantidad);
          const cantDevolver = Number(devLin.cantidad);
          if (cantDevolver > cantRecibida) {
            const nomArt = entLin.articulo?.nombre || devLin.articulo_id;
            throw new BadRequestException(
              `No es posible devolver ${cantDevolver} unidades de '${nomArt}'. La Entrada '${entradaVinculada.numero_entrada}' solo recibió ${cantRecibida} unidad(es).`
            );
          }
        }
      }

      const bodegaAjuste = dto.bodega_id
        ? await queryRunner.manager.findOne(Bodega, { where: { id: dto.bodega_id } })
        : null;

      for (const lin of dto.lineas) {
        const articulo = await queryRunner.manager.findOne(Articulo, { where: { id: lin.articulo_id } });
        if (!articulo) {
          throw new NotFoundException(`El artículo con ID '${lin.articulo_id}' no existe.`);
        }
        articulosMap.set(articulo.id, articulo);

        // FORZAR NATURALEZA SEGÚN EL TIPO DE AJUSTE (Reglas Estrictas: FALTANTE y DEV_PROVEEDOR siempre restan stock, SOBRANTE y DEV_CLIENTE siempre suman)
        let tipoMovimiento = lin.tipo_movimiento || 'ENTRADA';
        if (dto.tipo_ajuste === 'FALTANTE_MERMA' || dto.tipo_ajuste === 'DEVOLUCION_PROVEEDOR') {
          tipoMovimiento = 'SALIDA';
        } else if (dto.tipo_ajuste === 'SOBRANTE' || dto.tipo_ajuste === 'DEVOLUCION_CLIENTE') {
          tipoMovimiento = 'ENTRADA';
        }
        lin.tipo_movimiento = tipoMovimiento;

        const cantidad = Number(lin.cantidad);
        if (isNaN(cantidad) || cantidad <= 0) {
          throw new BadRequestException(`La cantidad para el artículo '${articulo.nombre}' debe ser un número positivo mayor a cero.`);
        }
        const costoUnitario = Number(lin.costo_unitario || articulo.costo_promedio || 0);
        if (isNaN(costoUnitario) || costoUnitario < 0) {
          throw new BadRequestException(`El costo unitario para '${articulo.nombre}' no puede ser negativo.`);
        }

        // Consultar saldo por bodega antes de mutar
        let saldoBodega = await queryRunner.manager.findOne(SaldoBodega, {
          where: {
            empresa_id: empresaIdVal,
            bodega_id: dto.bodega_id,
            articulo_id: articulo.id,
          },
        });

        const stockPrevio = saldoBodega ? Number(saldoBodega.stock_actual) : 0;
        const stockGlobalPrevio = Number(articulo.stock_actual);

        // Control estricto de Saldo Cero y Stock Negativo en Salidas por Ajuste / Devolución
        if (tipoMovimiento === 'SALIDA') {
          if (stockPrevio <= 0) {
            throw new BadRequestException(
              `No es posible realizar la devolución o salida del artículo '${articulo.nombre}'. El saldo en la bodega '${bodegaAjuste?.nombre || 'seleccionada'}' es cero (0 unidades disponibles). No hay existencia física para devolver.`
            );
          }
          if (stockPrevio < cantidad) {
            throw new BadRequestException(
              `No es posible registrar salida de ${cantidad} unidades de '${articulo.nombre}'. El stock disponible en bodega es de solo ${stockPrevio} unidades. No se permite inventario negativo.`
            );
          }
          if (stockGlobalPrevio <= 0) {
            throw new BadRequestException(
              `No es posible realizar la devolución o salida del artículo '${articulo.nombre}'. El saldo global en inventario es cero (0 unidades disponibles).`
            );
          }
          if (stockGlobalPrevio < cantidad) {
            throw new BadRequestException(
              `No es posible registrar salida de ${cantidad} unidades de '${articulo.nombre}'. El stock global de la empresa es de solo ${stockGlobalPrevio} unidades.`
            );
          }
        }

        const costoTotal = Number((cantidad * costoUnitario).toFixed(2));
        totalAjuste += costoTotal;

        const nuevaLinea = queryRunner.manager.create(NotaAjusteLinea, {
          articulo_id: articulo.id,
          tipo_movimiento: tipoMovimiento,
          cantidad,
          costo_unitario: costoUnitario,
          costo_total: costoTotal,
        });
        lineasAjuste.push(nuevaLinea);

        let nuevoStockBodega = stockPrevio;
        let nuevoStockGlobal = stockGlobalPrevio;

        if (tipoMovimiento === 'ENTRADA') {
          nuevoStockBodega = Number((stockPrevio + cantidad).toFixed(2));
          nuevoStockGlobal = Number((stockGlobalPrevio + cantidad).toFixed(2));
        } else {
          nuevoStockBodega = Number((stockPrevio - cantidad).toFixed(2));
          nuevoStockGlobal = Number((stockGlobalPrevio - cantidad).toFixed(2));
        }

        if (!saldoBodega) {
          saldoBodega = queryRunner.manager.create(SaldoBodega, {
            empresa_id: empresaIdVal,
            bodega_id: dto.bodega_id,
            articulo_id: articulo.id,
            stock_actual: nuevoStockBodega,
            costo_promedio: Number(articulo.costo_promedio),
          });
        } else {
          saldoBodega.stock_actual = nuevoStockBodega;
        }
        await queryRunner.manager.save(saldoBodega);

        articulo.stock_actual = nuevoStockGlobal;
        await queryRunner.manager.save(articulo);

        // Movimiento Kardex
        let codMov = 'ENT_AJUSTE';
        if (dto.tipo_ajuste === 'DEVOLUCION_PROVEEDOR') codMov = 'DEV_PROVEEDOR';
        else if (dto.tipo_ajuste === 'DEVOLUCION_CLIENTE') codMov = 'DEV_CLIENTE';
        else if (tipoMovimiento === 'SALIDA') codMov = 'SAL_MERMA';
        else codMov = 'ENT_AJUSTE';

        const tm = await queryRunner.manager.findOne(TipoMovimiento, { where: { codigo: codMov } });

        const kardex = queryRunner.manager.create(KardexMovimiento, {
          empresa_id: empresaIdVal,
          articulo_id: articulo.id,
          bodega_id: dto.bodega_id,
          tipo_movimiento_id: tm ? tm.id : null,
          naturaleza: 'AJUSTE',
          fecha_movimiento: dto.fecha_ajuste,
          documento_referencia: numeroNota,
          cantidad_entrada: lin.tipo_movimiento === 'ENTRADA' ? cantidad : 0,
          costo_unitario_entrada: lin.tipo_movimiento === 'ENTRADA' ? costoUnitario : 0,
          costo_total_entrada: lin.tipo_movimiento === 'ENTRADA' ? costoTotal : 0,
          cantidad_salida: lin.tipo_movimiento === 'SALIDA' ? cantidad : 0,
          costo_unitario_salida: lin.tipo_movimiento === 'SALIDA' ? costoUnitario : 0,
          costo_total_salida: lin.tipo_movimiento === 'SALIDA' ? costoTotal : 0,
          saldo_cantidad_resultante: nuevoStockBodega,
          costo_unitario_promedio_resultante: Number(articulo.costo_promedio),
          saldo_costo_total_resultante: Number((nuevoStockBodega * Number(articulo.costo_promedio)).toFixed(2)),
          observaciones: `${dto.tipo_ajuste}: ${dto.justificacion}`,
        });
        await queryRunner.manager.save(kardex);
      }

      // Reversión operativa en Orden de Compra: Deja la orden nuevamente PENDIENTE para permitir el reingreso
      if (dto.tipo_ajuste === 'DEVOLUCION_PROVEEDOR' && entradaVinculada && entradaVinculada.orden_compra_id) {
        const ordenRepo = queryRunner.manager.getRepository(OrdenCompra);
        const orden = await ordenRepo.findOne({
          where: { id: entradaVinculada.orden_compra_id },
          relations: { lineas: true },
        });

        if (orden && orden.lineas) {
          for (const devLin of dto.lineas) {
            const oLin = orden.lineas.find((ol) => ol.articulo_id === devLin.articulo_id);
            if (oLin) {
              const cantDevolver = Number(devLin.cantidad || 0);
              const recibidaActual = Number(oLin.cantidad_recibida || 0);
              oLin.cantidad_recibida = Math.max(0, Number((recibidaActual - cantDevolver).toFixed(2)));
              await queryRunner.manager.save(oLin);
            }
          }

          let todasCompletas = true;
          let algunaRecibida = false;
          for (const ol of orden.lineas) {
            const rec = Number(ol.cantidad_recibida || 0);
            const sol = Number(ol.cantidad_solicitada || 0);
            if (rec > 0) algunaRecibida = true;
            if (rec < sol) todasCompletas = false;
          }

          if (todasCompletas) {
            orden.estado = 'RECIBIDA_TOTAL';
          } else if (algunaRecibida) {
            orden.estado = 'RECIBIDA_PARCIAL';
          } else {
            orden.estado = 'APROBADA'; // Queda 100% pendiente para reingresar mercancía
          }
          await ordenRepo.save(orden);
        }
      }

      // Reversión de la Cuenta por Pagar asociada si no registraba abonos
      if (dto.tipo_ajuste === 'DEVOLUCION_PROVEEDOR' && cxpAsociada) {
        let totalDevueltoConIva = 0;
        for (const devLin of dto.lineas) {
          const entLin = entradaVinculada?.lineas?.find((el) => el.articulo_id === devLin.articulo_id);
          const pct = entLin ? Number(entLin.porcentaje_iva || 0) : 0;
          const sub = Number(devLin.cantidad) * Number(devLin.costo_unitario || 0);
          const iva = Number((sub * (pct / 100)).toFixed(2));
          totalDevueltoConIva += (sub + iva);
        }
        totalDevueltoConIva = Number(totalDevueltoConIva.toFixed(2));

        cxpAsociada.saldo_pendiente = Math.max(0, Number((Number(cxpAsociada.saldo_pendiente) - totalDevueltoConIva).toFixed(2)));
        cxpAsociada.monto_total = Math.max(0, Number((Number(cxpAsociada.monto_total) - totalDevueltoConIva).toFixed(2)));
        if (cxpAsociada.saldo_pendiente <= 0.01) {
          cxpAsociada.estado = EstadoCuentaPorPagar.ANULADA;
        }
        await queryRunner.manager.save(cxpAsociada);
      }

      const nota = queryRunner.manager.create(NotaAjuste, {
        empresa_id: empresaIdVal,
        numero_nota: numeroNota,
        bodega_id: dto.bodega_id,
        entrada_almacen_id: dto.entrada_almacen_id || null,
        proveedor_id: dto.proveedor_id || null,
        tipo_ajuste: dto.tipo_ajuste,
        fecha_ajuste: dto.fecha_ajuste,
        justificacion: dto.justificacion,
        total_ajuste: totalAjuste,
        lineas: lineasAjuste,
      });

      guardada = await queryRunner.manager.save(nota);
      await queryRunner.commitTransaction();
    } catch (err) {
      await queryRunner.rollbackTransaction();
      throw err;
    } finally {
      await queryRunner.release();
    }

    // =========================================================================
    // CONTABILIZACIÓN AUTOMÁTICA OBLIGATORIA (ERP & NIIF NIC 2)
    // Generar Comprobante Contable de Ajuste (Tipo AJU) con estricta partida doble
    // =========================================================================
    const empresaIdContable = dto.empresa_id || entradaVinculada?.empresa_id || empresaIdVal;
    if (empresaIdContable && totalAjuste > 0) {
      try {
        const lineasContables: CreateAsientoLineaDto[] = [];
        let subtotalDevolucionProv = 0;
        let ivaDevolucionProv = 0;

        for (const lin of dto.lineas) {
          const articulo = articulosMap.get(lin.articulo_id);
          const cantidad = Number(lin.cantidad);
          const costoUnitario = Number(lin.costo_unitario || articulo?.costo_promedio || 0);
          const costoTotal = Number((cantidad * costoUnitario).toFixed(2));
          if (costoTotal <= 0) continue;

          // Cuenta de Inventario (Activo)
          const cuentaInventario = await this.buscarCuentaAuxiliar(empresaIdContable,
            [articulo?.cuenta_inventario, '143505', '1435', '14'],
            ClaseCuenta.ACTIVO,
          );

          if (lin.tipo_movimiento === 'ENTRADA') {
            if (dto.tipo_ajuste === 'DEVOLUCION_CLIENTE') {
              // Devolución de Cliente: Débito Inventarios (Aumenta Activo) / Crédito Costo de Ventas (Disminuye Costo)
              const cuentaCosto = await this.buscarCuentaAuxiliar(empresaIdContable,
                [articulo?.cuenta_costo_venta, '613505', '6135', '61'],
                ClaseCuenta.COSTO,
              );

              lineasContables.push({
                cuenta_id: cuentaInventario.id,
                debito: costoTotal,
                credito: 0,
                glosa_detalle: `Devolución de Cliente ${numeroNota}: ${articulo?.codigo || ''} ${articulo?.nombre || ''}`,
                documento_referencia: numeroNota,
              });

              lineasContables.push({
                cuenta_id: cuentaCosto.id,
                debito: 0,
                credito: costoTotal,
                glosa_detalle: `Reversión Costo Venta ${numeroNota}: ${articulo?.codigo || ''}`,
                documento_referencia: numeroNota,
              });
            } else {
              // Sobrante: Débito Inventarios (Aumenta Activo) / Crédito Aprovechamientos (Ingreso Extraordinario)
              const cuentaIngreso = await this.buscarCuentaAuxiliar(empresaIdContable,
                ['429553', '4295', '4210', '42'],
                ClaseCuenta.INGRESO,
              );

              lineasContables.push({
                cuenta_id: cuentaInventario.id,
                debito: costoTotal,
                credito: 0,
                glosa_detalle: `Ajuste Sobrante ${numeroNota}: ${articulo?.codigo || ''} ${articulo?.nombre || ''}`,
                documento_referencia: numeroNota,
              });

              lineasContables.push({
                cuenta_id: cuentaIngreso.id,
                debito: 0,
                credito: costoTotal,
                glosa_detalle: `Sobrante Inventario ${numeroNota}: ${articulo?.codigo || ''}`,
                documento_referencia: numeroNota,
              });
            }
          } else {
            if (dto.tipo_ajuste === 'DEVOLUCION_PROVEEDOR') {
              // Obtener IVA aplicado a la línea en la entrada si existía
              const entLinea = entradaVinculada?.lineas?.find((el) => el.articulo_id === lin.articulo_id);
              const pctIva = entLinea ? Number(entLinea.porcentaje_iva || 0) : 0;
              const valorIvaReversar = Number((costoTotal * (pctIva / 100)).toFixed(2));
              const totalDebitarProveedor = Number((costoTotal + valorIvaReversar).toFixed(2));
              subtotalDevolucionProv = Number((subtotalDevolucionProv + costoTotal).toFixed(2));
              ivaDevolucionProv = Number((ivaDevolucionProv + valorIvaReversar).toFixed(2));

              if (dto.proveedor_id) {
                // Débito a Proveedores Nacionales (Disminuye pasivo / deuda con el proveedor por el valor con IVA)
                const cuentaProveedor = await this.buscarCuentaAuxiliar(empresaIdContable,
                  ['220505', '2205', '22'],
                  ClaseCuenta.PASIVO,
                );

                lineasContables.push({
                  cuenta_id: cuentaProveedor.id,
                  tercero_id: dto.proveedor_id,
                  debito: totalDebitarProveedor,
                  credito: 0,
                  glosa_detalle: `Devolución a Proveedor ${numeroNota}${entradaVinculada ? ' s/Entrada ' + entradaVinculada.numero_entrada : ''}: ${articulo?.codigo || ''} ${articulo?.nombre || ''}`,
                  documento_referencia: numeroNota,
                });
              } else {
                const cuentaDev = await this.buscarCuentaAuxiliar(empresaIdContable,
                  [articulo?.cuenta_costo_venta, '613505', '6135', '531520', '5315', '519595'],
                  ClaseCuenta.COSTO,
                );

                lineasContables.push({
                  cuenta_id: cuentaDev.id,
                  debito: totalDebitarProveedor,
                  credito: 0,
                  glosa_detalle: `Devolución a Proveedor ${numeroNota}: ${articulo?.codigo || ''} ${articulo?.nombre || ''}`,
                  documento_referencia: numeroNota,
                });
              }

              // Crédito a Inventarios (Disminuye Activo por el costo neto sin IVA)
              lineasContables.push({
                cuenta_id: cuentaInventario.id,
                debito: 0,
                credito: costoTotal,
                glosa_detalle: `Salida Devolución Proveedor ${numeroNota}: ${articulo?.codigo || ''}`,
                documento_referencia: numeroNota,
              });

              // Crédito a IVA Descontable Reversado (si la compra original causó IVA)
              if (valorIvaReversar > 0) {
                const cuentaIva = await this.buscarCuentaAuxiliar(empresaIdContable,
                  ['240801', '240805', '2408', '24'],
                  ClaseCuenta.PASIVO,
                );

                lineasContables.push({
                  cuenta_id: cuentaIva.id,
                  tercero_id: dto.proveedor_id || undefined,
                  debito: 0,
                  credito: valorIvaReversar,
                  base_impuesto: costoTotal,
                  glosa_detalle: `Reversión IVA Descontable ${numeroNota} (${pctIva}%): ${articulo?.codigo || ''}`,
                  documento_referencia: numeroNota,
                });
              }
            } else {
              // Salida / Merma: Débito Pérdidas/Gastos (Aumenta Gasto) / Crédito Inventarios (Disminuye Activo)
              const cuentaGasto = await this.buscarCuentaAuxiliar(empresaIdContable,
                [articulo?.cuenta_gasto, '531520', '5315', '519595', '5195', '51'],
                ClaseCuenta.GASTO,
              );

              lineasContables.push({
                cuenta_id: cuentaGasto.id,
                debito: costoTotal,
                credito: 0,
                glosa_detalle: `Baja/Merma Inventario ${numeroNota}: ${articulo?.codigo || ''} ${articulo?.nombre || ''}`,
                documento_referencia: numeroNota,
              });

              lineasContables.push({
                cuenta_id: cuentaInventario.id,
                debito: 0,
                credito: costoTotal,
                glosa_detalle: `Salida Ajuste ${numeroNota}: ${articulo?.codigo || ''}`,
                documento_referencia: numeroNota,
              });
            }
          }
        }

        if (lineasContables.length > 0) {
          const asientoCreado = await this.asientosService.create({
            empresa_id: empresaIdContable,
            tipo_comprobante: TipoComprobante.AJU,
            fecha_contable: dto.fecha_ajuste,
            glosa_general: `Comprobante de Ajuste ${numeroNota} (${dto.tipo_ajuste}): ${dto.justificacion.slice(0, 150)}`,
            estado: EstadoAsiento.CONTABILIZADO,
            origen_sistema: 'INVENTARIOS',
            origen_documento_tipo: 'NOTA_AJUSTE',
            origen_documento_id: guardada.id,
            lineas: lineasContables,
            created_by: dto.usuario_id,
          });

          await this.notaAjusteRepo.update(guardada.id, { asiento_id: asientoCreado.id });
          guardada.asiento_id = asientoCreado.id;
          guardada.asiento = asientoCreado;

          // Sincronización bidireccional con CxP: si es DEVOLUCION_PROVEEDOR vinculada a factura CxP, aplicar Nota Crédito para rebajar saldo_pendiente
          if (
            dto.tipo_ajuste === 'DEVOLUCION_PROVEEDOR' &&
            entradaVinculada?.cxp_id &&
            subtotalDevolucionProv > 0 &&
            typeof this.cxpService?.crearNotaCredito === 'function'
          ) {
            await this.cxpService.crearNotaCredito(
              {
                empresa_id: empresaIdContable,
                cuenta_por_pagar_id: entradaVinculada.cxp_id,
                fecha_nota: dto.fecha_ajuste,
                subtotal_reversado: subtotalDevolucionProv,
                iva_reversado: ivaDevolucionProv,
                retenciones_reversadas: 0,
                motivo: `Devolución mercancía ${numeroNota} (${entradaVinculada.numero_entrada}): ${dto.justificacion.slice(0, 120)}`,
                numero_nota: numeroNota,
                origen_sistema: 'INVENTARIOS',
                origen_documento_id: guardada.id,
                asiento_id_externo: asientoCreado.id,
              },
              { id: dto.usuario_id },
            );
          }

          // Pista de Auditoría Obligatoria
          await this.auditoriaService.registrarLog({
            empresa_id: empresaIdContable,
            usuario_id: dto.usuario_id || null,
            usuario_email: dto.creado_por || 'sistema@pacyolo.com',
            modulo: 'INVENTARIOS',
            accion: 'REGISTRAR_NOTA_AJUSTE',
            entidad_id: guardada.id,
            metodo_http: 'POST',
            ruta: '/api/v1/inventarios/ajustes',
            datos_nuevos: {
              numero_nota: numeroNota,
              tipo_ajuste: dto.tipo_ajuste,
              total_ajuste: totalAjuste,
              asiento_id: asientoCreado.id,
              numero_comprobante: asientoCreado.numero_comprobante,
            },
          });
        }
      } catch (asientoErr: any) {
        console.error(`Error generando asiento para nota de ajuste ${numeroNota}:`, asientoErr.message);
      }
    }

    return guardada;
  }

  async anularNotaAjuste(id: string, motivo: string, usuarioId?: string): Promise<NotaAjuste> {
    const nota = await this.notaAjusteRepo.findOne({
      where: { id },
      relations: {
        lineas: { articulo: true },
        asiento: true,
      },
    });

    if (!nota) {
      throw new NotFoundException(`Nota de ajuste con ID '${id}' no existe.`);
    }

    if (nota.estado === 'ANULADA') {
      throw new BadRequestException('Esta nota de ajuste ya se encuentra anulada.');
    }

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      // 1. Revertir impacto físico en SaldoBodega, Articulo y Kardex
      for (const lin of nota.lineas) {
        const cantidad = Number(lin.cantidad);
        const articulo = await queryRunner.manager.findOne(Articulo, { where: { id: lin.articulo_id } });
        if (!articulo) continue;

        let saldoBodega = await queryRunner.manager.findOne(SaldoBodega, {
          where: {
            empresa_id: nota.empresa_id,
            bodega_id: nota.bodega_id,
            articulo_id: articulo.id,
          },
        });

        const stockPrevioBodega = saldoBodega ? Number(saldoBodega.stock_actual) : 0;
        const stockPrevioGlobal = Number(articulo.stock_actual);

        let nuevoStockBodega = stockPrevioBodega;
        let nuevoStockGlobal = stockPrevioGlobal;

        // Invertir el movimiento original
        if (lin.tipo_movimiento === 'ENTRADA') {
          // El ajuste original sumó, la anulación resta: VALIDAR QUE NO DEJE STOCK NEGATIVO
          if (stockPrevioBodega < cantidad) {
            throw new BadRequestException(
              `No es posible anular la nota de ajuste ${nota.numero_nota}: el stock actual en bodega para '${articulo.nombre}' (${stockPrevioBodega} unidades) es inferior a la cantidad a revertir (${cantidad} unidades).`
            );
          }
          nuevoStockBodega = Number((stockPrevioBodega - cantidad).toFixed(2));
          nuevoStockGlobal = Number((stockPrevioGlobal - cantidad).toFixed(2));
        } else {
          // El ajuste original restó, la anulación suma
          nuevoStockBodega = Number((stockPrevioBodega + cantidad).toFixed(2));
          nuevoStockGlobal = Number((stockPrevioGlobal + cantidad).toFixed(2));
        }

        if (saldoBodega) {
          saldoBodega.stock_actual = nuevoStockBodega;
          await queryRunner.manager.save(saldoBodega);
        }

        articulo.stock_actual = nuevoStockGlobal;
        await queryRunner.manager.save(articulo);

        // Registrar movimiento de reversión en Kardex
        const kardex = queryRunner.manager.create(KardexMovimiento, {
          empresa_id: nota.empresa_id,
          articulo_id: articulo.id,
          bodega_id: nota.bodega_id,
          tipo_movimiento_id: null,
          naturaleza: 'AJUSTE',
          fecha_movimiento: new Date().toISOString().slice(0, 10),
          documento_referencia: `REV-${nota.numero_nota}`,
          cantidad_entrada: lin.tipo_movimiento === 'SALIDA' ? cantidad : 0,
          costo_unitario_entrada: lin.tipo_movimiento === 'SALIDA' ? Number(lin.costo_unitario) : 0,
          costo_total_entrada: lin.tipo_movimiento === 'SALIDA' ? Number(lin.costo_total) : 0,
          cantidad_salida: lin.tipo_movimiento === 'ENTRADA' ? cantidad : 0,
          costo_unitario_salida: lin.tipo_movimiento === 'ENTRADA' ? Number(lin.costo_unitario) : 0,
          costo_total_salida: lin.tipo_movimiento === 'ENTRADA' ? Number(lin.costo_total) : 0,
          saldo_cantidad_resultante: nuevoStockBodega,
          costo_unitario_promedio_resultante: Number(articulo.costo_promedio),
          saldo_costo_total_resultante: Number((nuevoStockBodega * Number(articulo.costo_promedio)).toFixed(2)),
          observaciones: `ANULACIÓN de ${nota.numero_nota}: ${motivo}`,
        });
        await queryRunner.manager.save(kardex);
      }

      nota.estado = 'ANULADA';
      await queryRunner.manager.save(nota);
      await queryRunner.commitTransaction();
    } catch (err) {
      await queryRunner.rollbackTransaction();
      throw err;
    } finally {
      await queryRunner.release();
    }

    // 2. Anular el Asiento Contable asociado (generando asiento de reversión)
    if (nota.asiento_id) {
      try {
        await this.asientosService.anular(
          nota.asiento_id,
          `Anulación de Nota de Ajuste ${nota.numero_nota}: ${motivo}`,
          usuarioId,
        );
      } catch (asientoErr: any) {
        console.error(`Error anulando asiento contable ${nota.asiento_id}:`, asientoErr.message);
      }
    }

    // 3. Pista de Auditoría Obligatoria
    await this.auditoriaService.registrarLog({
      empresa_id: nota.empresa_id,
      usuario_id: usuarioId || null,
      usuario_email: 'sistema@pacyolo.com',
      modulo: 'INVENTARIOS',
      accion: 'ANULAR_NOTA_AJUSTE',
      entidad_id: nota.id,
      metodo_http: 'POST',
      ruta: `/api/v1/inventarios/ajustes/${id}/anular`,
      datos_nuevos: {
        numero_nota: nota.numero_nota,
        motivo,
        asiento_anulado_id: nota.asiento_id,
      },
    });

    return nota;
  }

  // =========================================================================
  // CONSULTA DE KARDEX Y SALDOS
  // =========================================================================

  async consultarKardex(filtro: {
    empresaId?: string;
    articuloId?: string;
    bodegaId?: string;
    fechaDesde?: string;
    fechaHasta?: string;
  }): Promise<KardexMovimiento[]> {
    const qb = this.kardexRepo.createQueryBuilder('k')
      .leftJoinAndSelect('k.articulo', 'art')
      .leftJoinAndSelect('k.bodega', 'b')
      .leftJoinAndSelect('k.tipo_movimiento', 'tm');

    if (filtro.empresaId) {
      qb.where('k.empresa_id = :empresaId', { empresaId: filtro.empresaId });
    }

    if (filtro.articuloId) {
      qb.andWhere('k.articulo_id = :articuloId', { articuloId: filtro.articuloId });
    }

    if (filtro.bodegaId) {
      qb.andWhere('k.bodega_id = :bodegaId', { bodegaId: filtro.bodegaId });
    }

    if (filtro.fechaDesde) {
      qb.andWhere('k.fecha_movimiento >= :fechaDesde', { fechaDesde: filtro.fechaDesde });
    }

    if (filtro.fechaHasta) {
      qb.andWhere('k.fecha_movimiento <= :fechaHasta', { fechaHasta: filtro.fechaHasta });
    }

    return await qb.orderBy('k.created_at', 'ASC').getMany();
  }

  async consultarExistenciasBodega(empresaId?: string, bodegaId?: string): Promise<SaldoBodega[]> {
    const qb = this.saldoBodegaRepo.createQueryBuilder('s')
      .leftJoinAndSelect('s.articulo', 'art')
      .leftJoinAndSelect('s.bodega', 'b');

    if (empresaId) {
      qb.where('s.empresa_id = :empresaId', { empresaId });
    }

    if (bodegaId) {
      qb.andWhere('s.bodega_id = :bodegaId', { bodegaId });
    }

    return await qb.orderBy('art.nombre', 'ASC').getMany();
  }

  // =========================================================================
  // TRASLADOS ENTRE BODEGAS
  // =========================================================================

  async registrarTrasladoBodegas(dto: CreateTrasladoDto): Promise<{
    numero_traslado: string;
    fecha_traslado: string;
    bodega_origen_id: string;
    bodega_destino_id: string;
    lineas_trasladadas: number;
    mensaje: string;
  }> {
    const empresaIdVal = dto.empresa_id;
    if (!empresaIdVal) {
      throw new BadRequestException('empresa_id es obligatorio para registrar un traslado entre bodegas.');
    }
    if (!dto.lineas || dto.lineas.length === 0) {
      throw new BadRequestException('El traslado debe contener al menos un artículo.');
    }
    if (dto.bodega_origen_id === dto.bodega_destino_id) {
      throw new BadRequestException('La bodega de origen no puede ser igual a la bodega de destino.');
    }

    const bodegaOrigen = await this.bodegaRepo.findOne({ where: { id: dto.bodega_origen_id } });
    if (!bodegaOrigen) {
      throw new NotFoundException(`La bodega de origen con ID '${dto.bodega_origen_id}' no existe.`);
    }

    const bodegaDestino = await this.bodegaRepo.findOne({ where: { id: dto.bodega_destino_id } });
    if (!bodegaDestino) {
      throw new NotFoundException(`La bodega de destino con ID '${dto.bodega_destino_id}' no existe.`);
    }

    let tmTraslado = await this.tipoMovimientoRepo.findOne({ where: { codigo: 'TRASLADO' } });
    const tipoMovId = tmTraslado ? tmTraslado.id : null;

    const conteo = await this.kardexRepo.count({
      where: {
        documento_referencia: Like('TR-%'),
        empresa_id: empresaIdVal,
      },
    });
    const numeroTraslado = `TR-${String(Math.floor(conteo / 2) + 1).padStart(4, '0')}`;

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      for (const lin of dto.lineas) {
        const articulo = await queryRunner.manager.findOne(Articulo, { where: { id: lin.articulo_id } });
        if (!articulo) {
          throw new NotFoundException(`El artículo con ID '${lin.articulo_id}' no existe.`);
        }

        const cantidad = Number(lin.cantidad);
        if (cantidad <= 0) {
          throw new BadRequestException(`La cantidad a trasladar debe ser mayor a cero para '${articulo.nombre}'.`);
        }

        // 1. Validar y descontar stock en bodega origen
        let saldoOrigen = await queryRunner.manager.findOne(SaldoBodega, {
          where: {
            empresa_id: empresaIdVal,
            bodega_id: dto.bodega_origen_id,
            articulo_id: articulo.id,
          },
        });

        const stockOrigenPrevio = saldoOrigen ? Number(saldoOrigen.stock_actual) : 0;
        if (!saldoOrigen || stockOrigenPrevio < cantidad) {
          throw new BadRequestException(
            `Stock insuficiente en bodega '${bodegaOrigen.nombre}' para '${articulo.nombre}'. Disponible: ${stockOrigenPrevio}, Solicitado: ${cantidad}`,
          );
        }

        const costoUnitario = saldoOrigen ? Number(saldoOrigen.costo_promedio) : Number(articulo.costo_promedio);
        const costoTotal = Number((cantidad * costoUnitario).toFixed(2));

        const nuevoStockOrigen = Number((stockOrigenPrevio - cantidad).toFixed(2));
        saldoOrigen.stock_actual = nuevoStockOrigen;
        await queryRunner.manager.save(saldoOrigen);

        // 2. Incrementar stock en bodega destino
        let saldoDestino = await queryRunner.manager.findOne(SaldoBodega, {
          where: {
            empresa_id: empresaIdVal,
            bodega_id: dto.bodega_destino_id,
            articulo_id: articulo.id,
          },
        });

        const stockDestinoPrevio = saldoDestino ? Number(saldoDestino.stock_actual) : 0;
        const costoDestinoPrevio = saldoDestino ? Number(saldoDestino.costo_promedio) : costoUnitario;
        const nuevoStockDestino = Number((stockDestinoPrevio + cantidad).toFixed(2));
        const nuevoCostoDestino = nuevoStockDestino > 0
          ? Number(((stockDestinoPrevio * costoDestinoPrevio + cantidad * costoUnitario) / nuevoStockDestino).toFixed(2))
          : costoUnitario;

        if (!saldoDestino) {
          saldoDestino = queryRunner.manager.create(SaldoBodega, {
            empresa_id: empresaIdVal,
            bodega_id: dto.bodega_destino_id,
            articulo_id: articulo.id,
            stock_actual: nuevoStockDestino,
            costo_promedio: nuevoCostoDestino,
          });
        } else {
          saldoDestino.stock_actual = nuevoStockDestino;
          saldoDestino.costo_promedio = nuevoCostoDestino;
        }
        await queryRunner.manager.save(saldoDestino);

        // 3. Kardex: Salida de Bodega Origen
        const kardexSalida = queryRunner.manager.create(KardexMovimiento, {
          empresa_id: empresaIdVal,
          articulo_id: articulo.id,
          bodega_id: dto.bodega_origen_id,
          tipo_movimiento_id: tipoMovId,
          naturaleza: 'SALIDA',
          fecha_movimiento: dto.fecha_traslado,
          documento_referencia: numeroTraslado,
          cantidad_entrada: 0,
          costo_unitario_entrada: 0,
          costo_total_entrada: 0,
          cantidad_salida: cantidad,
          costo_unitario_salida: costoUnitario,
          costo_total_salida: costoTotal,
          saldo_cantidad_resultante: nuevoStockOrigen,
          costo_unitario_promedio_resultante: Number(saldoOrigen.costo_promedio),
          saldo_costo_total_resultante: Number((nuevoStockOrigen * Number(saldoOrigen.costo_promedio)).toFixed(2)),
          observaciones: `Traslado salida hacia '${bodegaDestino.nombre}' - Ref: ${numeroTraslado}. ${dto.observaciones || ''}`,
        });
        await queryRunner.manager.save(kardexSalida);

        // 4. Kardex: Entrada a Bodega Destino
        const kardexEntrada = queryRunner.manager.create(KardexMovimiento, {
          empresa_id: empresaIdVal,
          articulo_id: articulo.id,
          bodega_id: dto.bodega_destino_id,
          tipo_movimiento_id: tipoMovId,
          naturaleza: 'ENTRADA',
          fecha_movimiento: dto.fecha_traslado,
          documento_referencia: numeroTraslado,
          cantidad_entrada: cantidad,
          costo_unitario_entrada: costoUnitario,
          costo_total_entrada: costoTotal,
          cantidad_salida: 0,
          costo_unitario_salida: 0,
          costo_total_salida: 0,
          saldo_cantidad_resultante: nuevoStockDestino,
          costo_unitario_promedio_resultante: nuevoCostoDestino,
          saldo_costo_total_resultante: Number((nuevoStockDestino * nuevoCostoDestino).toFixed(2)),
          observaciones: `Traslado entrada desde '${bodegaOrigen.nombre}' - Ref: ${numeroTraslado}. ${dto.observaciones || ''}`,
        });
        await queryRunner.manager.save(kardexEntrada);
      }

      await queryRunner.commitTransaction();

      return {
        numero_traslado: numeroTraslado,
        fecha_traslado: dto.fecha_traslado,
        bodega_origen_id: dto.bodega_origen_id,
        bodega_destino_id: dto.bodega_destino_id,
        lineas_trasladadas: dto.lineas.length,
        mensaje: `Traslado ${numeroTraslado} completado exitosamente entre bodegas.`,
      };
    } catch (err) {
      await queryRunner.rollbackTransaction();
      throw err;
    } finally {
      await queryRunner.release();
    }
  }

  async listarTraslados(empresaId?: string): Promise<any[]> {
    const qb = this.kardexRepo.createQueryBuilder('k')
      .leftJoinAndSelect('k.articulo', 'art')
      .leftJoinAndSelect('k.bodega', 'bod')
      .where("k.documento_referencia LIKE 'TR-%'")
      .andWhere("k.naturaleza = 'SALIDA'");

    if (empresaId) {
      qb.andWhere('k.empresa_id = :empresaId', { empresaId });
    }

    return await qb.orderBy('k.created_at', 'DESC').getMany();
  }

  // =========================================================================
  // SPRINT 21: LOTES FEFO, CONTEO FÍSICO, MULTI-PRESENTACIÓN & COMBOS
  // =========================================================================

  async listarLotes(
    empresaId: string,
    filtro?: { articuloId?: string; bodegaId?: string; soloConSaldo?: boolean },
  ): Promise<LoteArticulo[]> {
    if (!this.loteRepo) return [];
    const qb = this.loteRepo
      .createQueryBuilder('l')
      .leftJoinAndSelect('l.articulo', 'a')
      .leftJoinAndSelect('l.bodega', 'b')
      .where('l.empresa_id = :empresaId', { empresaId });

    if (filtro?.articuloId) {
      qb.andWhere('l.articulo_id = :articuloId', { articuloId: filtro.articuloId });
    }
    if (filtro?.bodegaId) {
      qb.andWhere('l.bodega_id = :bodegaId', { bodegaId: filtro.bodegaId });
    }
    if (filtro?.soloConSaldo) {
      qb.andWhere('l.cantidad_disponible > 0');
    }

    return await qb
      .orderBy('l.fecha_vencimiento', 'ASC', 'NULLS LAST')
      .addOrderBy('l.fecha_ingreso', 'ASC')
      .getMany();
  }

  async crearLote(empresaId: string, dto: CreateLoteArticuloDto): Promise<LoteArticulo> {
    if (!this.loteRepo) {
      throw new BadRequestException('Repositorio de lotes no inicializado.');
    }
    const art = await this.articuloRepo.findOne({ where: { id: dto.articulo_id, empresa_id: empresaId } });
    if (!art) {
      throw new NotFoundException(`Artículo '${dto.articulo_id}' no encontrado en la empresa.`);
    }
    const bodega = await this.bodegaRepo.findOne({ where: { id: dto.bodega_id, empresa_id: empresaId } });
    if (!bodega) {
      throw new NotFoundException(`Bodega '${dto.bodega_id}' no encontrada.`);
    }

    const saldoBodega = await this.saldoBodegaRepo.findOne({
      where: { empresa_id: empresaId, articulo_id: dto.articulo_id, bodega_id: dto.bodega_id },
    });
    const stockBodega = Number(saldoBodega?.stock_actual || 0);
    const lotesExistentes = await this.loteRepo.find({
      where: { empresa_id: empresaId, articulo_id: dto.articulo_id, bodega_id: dto.bodega_id, activo: true },
    });
    const totalEnLotes = lotesExistentes.reduce((s, l) => s + Number(l.cantidad_disponible || 0), 0);

    if (stockBodega <= 0 || totalEnLotes + Number(dto.cantidad_inicial) > stockBodega + 0.0001) {
      const disponibleSinLote = Math.max(0, Number((stockBodega - totalEnLotes).toFixed(4)));
      throw new BadRequestException(
        `El stock sin asignar a lote en '${bodega.nombre}' es ${disponibleSinLote} (stock total bodega: ${stockBodega}). Registre una Entrada de Almacén o Ajuste Sobrante primero para respaldar nuevas existencias en Kardex.`,
      );
    }

    const numeroLote = dto.numero_lote.trim().toUpperCase();
    const duplicado = lotesExistentes.find((l) => l.numero_lote === numeroLote);
    if (duplicado) {
      throw new ConflictException(`Ya existe el lote '${numeroLote}' para este artículo en la bodega.`);
    }

    const lote = this.loteRepo.create({
      empresa_id: empresaId,
      articulo_id: dto.articulo_id,
      bodega_id: dto.bodega_id,
      numero_lote: numeroLote,
      fecha_ingreso: dto.fecha_ingreso,
      fecha_vencimiento: dto.fecha_vencimiento || null,
      cantidad_inicial: Number(dto.cantidad_inicial),
      cantidad_disponible: Number(dto.cantidad_inicial),
      costo_unitario: Number(dto.costo_unitario ?? art.costo_promedio ?? 0),
      observaciones: dto.observaciones || null,
      activo: true,
    });
    const guardado = await this.loteRepo.save(lote);

    if (!art.maneja_lotes) {
      art.maneja_lotes = true;
      await this.articuloRepo.save(art);
    }

    await this.auditoriaService
      ?.registrarLog({
        empresa_id: empresaId,
        accion: 'CREAR_LOTE_FEFO',
        modulo: 'INVENTARIOS',
        entidad_id: guardado.id,
        datos_nuevos: {
          numero_lote: guardado.numero_lote,
          articulo_id: guardado.articulo_id,
          bodega_id: guardado.bodega_id,
          cantidad: guardado.cantidad_disponible,
          fecha_vencimiento: guardado.fecha_vencimiento,
        },
      })
      .catch(() => null);

    return guardado;
  }

  async consultarAlertasVencimientoFEFO(empresaId: string, dias = 30) {
    const lotes = await this.listarLotes(empresaId, { soloConSaldo: true });
    const hoyMs = new Date().setHours(0, 0, 0, 0);
    const alertas: Array<any> = [];

    for (const l of lotes) {
      if (!l.fecha_vencimiento) continue;
      const vencMs = new Date(`${String(l.fecha_vencimiento).slice(0, 10)}T00:00:00`).getTime();
      const diasRestantes = Math.ceil((vencMs - hoyMs) / (1000 * 60 * 60 * 24));
      if (diasRestantes <= dias) {
        let severidad: 'VENCIDO' | 'CRITICO_7D' | 'PROXIMO_30D' = 'PROXIMO_30D';
        if (diasRestantes < 0) severidad = 'VENCIDO';
        else if (diasRestantes <= 7) severidad = 'CRITICO_7D';
        alertas.push({
          ...l,
          dias_restantes: diasRestantes,
          severidad,
        });
      }
    }

    return {
      dias_ventana: dias,
      total_alertas: alertas.length,
      vencidos: alertas.filter((a) => a.severidad === 'VENCIDO').length,
      criticos_7d: alertas.filter((a) => a.severidad === 'CRITICO_7D').length,
      proximos: alertas.filter((a) => a.severidad === 'PROXIMO_30D').length,
      items: alertas,
    };
  }

  async registrarConteoFisico(empresaId: string, dto: RegistrarConteoFisicoDto, usuario?: any) {
    if (!dto.conteos || dto.conteos.length === 0) {
      throw new BadRequestException('Debe incluir al menos un artículo contado.');
    }

    const lineasSobrante: Array<{ articulo_id: string; cantidad: number; costo_unitario: number }> = [];
    const lineasFaltante: Array<{ articulo_id: string; cantidad: number; costo_unitario: number }> = [];
    let sinDiferencia = 0;

    for (const c of dto.conteos) {
      const articulo = await this.articuloRepo.findOne({ where: { id: c.articulo_id, empresa_id: empresaId } });
      if (!articulo) {
        throw new NotFoundException(`Artículo '${c.articulo_id}' no encontrado en la empresa.`);
      }
      const saldo = await this.saldoBodegaRepo.findOne({
        where: { empresa_id: empresaId, bodega_id: dto.bodega_id, articulo_id: articulo.id },
      });
      const stockSistema = Number(saldo?.stock_actual || 0);
      const stockFisico = Number(c.stock_fisico || 0);
      const diff = Number((stockFisico - stockSistema).toFixed(4));

      if (Math.abs(diff) <= 0.0001) {
        sinDiferencia += 1;
        continue;
      }

      const costo = Number(saldo?.costo_promedio || articulo.costo_promedio || articulo.ultimo_costo_compra || 0);
      if (diff > 0) {
        lineasSobrante.push({ articulo_id: articulo.id, cantidad: diff, costo_unitario: costo });
      } else {
        lineasFaltante.push({ articulo_id: articulo.id, cantidad: Math.abs(diff), costo_unitario: costo });
      }
    }

    const ajustesCreados: NotaAjuste[] = [];
    const baseJust = `Conteo físico rápido ${dto.fecha_conteo}${dto.observaciones ? ': ' + dto.observaciones : ''}`;

    if (lineasSobrante.length > 0) {
      const ajSob = await this.registrarNotaAjuste({
        empresa_id: empresaId,
        bodega_id: dto.bodega_id,
        tipo_ajuste: 'SOBRANTE',
        fecha_ajuste: dto.fecha_conteo,
        justificacion: `${baseJust} (Diferencias positivas / sobrantes)`,
        usuario_id: usuario?.id,
        creado_por: usuario?.email,
        lineas: lineasSobrante.map((l) => ({ ...l, tipo_movimiento: 'ENTRADA' as const })),
      });
      ajustesCreados.push(ajSob);
    }

    if (lineasFaltante.length > 0) {
      const ajFal = await this.registrarNotaAjuste({
        empresa_id: empresaId,
        bodega_id: dto.bodega_id,
        tipo_ajuste: 'FALTANTE_MERMA',
        fecha_ajuste: dto.fecha_conteo,
        justificacion: `${baseJust} (Diferencias negativas / faltantes)`,
        usuario_id: usuario?.id,
        creado_por: usuario?.email,
        lineas: lineasFaltante.map((l) => ({ ...l, tipo_movimiento: 'SALIDA' as const })),
      });
      ajustesCreados.push(ajFal);
    }

    return {
      total_contados: dto.conteos.length,
      sin_diferencia: sinDiferencia,
      diferencias_positivas: lineasSobrante.length,
      diferencias_negativas: lineasFaltante.length,
      ajustes_creados: ajustesCreados,
    };
  }

  async listarPresentaciones(empresaId: string, articuloId?: string) {
    if (!this.presentacionRepo) return [];
    const where: any = { empresa_id: empresaId };
    if (articuloId) where.articulo_id = articuloId;
    const lista = await this.presentacionRepo.find({
      where,
      relations: { articulo: true },
      order: { orden: 'ASC', nombre: 'ASC' },
    });

    const ids = lista.map((p) => p.id);
    const usoMap = new Map<string, number>();
    if (ids.length > 0) {
      const rows: any[] = await this.dataSource
        .query(
          `SELECT presentacion_id, COUNT(1)::int AS total FROM contabilidad.ventas_facturas_lineas WHERE presentacion_id = ANY($1) GROUP BY presentacion_id`,
          [ids],
        )
        .catch(() => []);
      for (const r of rows || []) {
        usoMap.set(r.presentacion_id, Number(r.total || 0));
      }
    }

    return lista.map((p) => ({
      ...p,
      en_uso: (usoMap.get(p.id) || 0) > 0,
      usos_count: usoMap.get(p.id) || 0,
    }));
  }

  async crearPresentacion(empresaId: string, dto: CreatePresentacionDto) {
    if (!this.presentacionRepo) {
      throw new BadRequestException('Repositorio de presentaciones no inicializado.');
    }
    const art = await this.articuloRepo.findOne({ where: { id: dto.articulo_id, empresa_id: empresaId } });
    if (!art) {
      throw new NotFoundException(`Artículo '${dto.articulo_id}' no encontrado en la empresa.`);
    }
    const nombreLimpio = dto.nombre.trim();
    const existente = await this.presentacionRepo.findOne({
      where: { empresa_id: empresaId, articulo_id: dto.articulo_id, nombre: nombreLimpio },
    });
    if (existente) {
      throw new ConflictException(`Ya existe la presentación '${nombreLimpio}' para este artículo.`);
    }

    const creada = await this.presentacionRepo.save(
      this.presentacionRepo.create({
        empresa_id: empresaId,
        articulo_id: dto.articulo_id,
        nombre: nombreLimpio,
        codigo_barras: dto.codigo_barras?.trim() || null,
        factor_conversion: Number(dto.factor_conversion),
        precio_venta: Number(dto.precio_venta),
        orden: dto.orden ?? 1,
        activo: dto.activo ?? true,
      }),
    );

    await this.auditoriaService
      ?.registrarLog({
        empresa_id: empresaId,
        accion: 'CREAR_PRESENTACION_ARTICULO',
        modulo: 'INVENTARIOS',
        entidad_id: creada.id,
        datos_nuevos: {
          articulo_id: creada.articulo_id,
          nombre: creada.nombre,
          factor_conversion: creada.factor_conversion,
          precio_venta: creada.precio_venta,
        },
      })
      .catch(() => null);

    return creada;
  }

  async actualizarPresentacion(empresaId: string, id: string, dto: UpdatePresentacionDto) {
    if (!this.presentacionRepo) {
      throw new BadRequestException('Repositorio de presentaciones no inicializado.');
    }
    const pres = await this.presentacionRepo.findOne({ where: { id, empresa_id: empresaId } });
    if (!pres) {
      throw new NotFoundException(`Presentación '${id}' no encontrada.`);
    }
    const anterior = {
      nombre: pres.nombre,
      factor_conversion: pres.factor_conversion,
      precio_venta: pres.precio_venta,
      activo: pres.activo,
    };
    Object.assign(pres, {
      ...(dto.nombre !== undefined ? { nombre: dto.nombre.trim() } : {}),
      ...(dto.codigo_barras !== undefined ? { codigo_barras: dto.codigo_barras?.trim() || null } : {}),
      ...(dto.factor_conversion !== undefined ? { factor_conversion: Number(dto.factor_conversion) } : {}),
      ...(dto.precio_venta !== undefined ? { precio_venta: Number(dto.precio_venta) } : {}),
      ...(dto.orden !== undefined ? { orden: Number(dto.orden) } : {}),
      ...(dto.activo !== undefined ? { activo: dto.activo } : {}),
    });
    const actualizada = await this.presentacionRepo.save(pres);
    await this.auditoriaService
      ?.registrarLog({
        empresa_id: empresaId,
        accion: 'ACTUALIZAR_PRESENTACION_ARTICULO',
        modulo: 'INVENTARIOS',
        entidad_id: actualizada.id,
        datos_anteriores: anterior,
        datos_nuevos: {
          nombre: actualizada.nombre,
          factor_conversion: actualizada.factor_conversion,
          precio_venta: actualizada.precio_venta,
          activo: actualizada.activo,
        },
      })
      .catch(() => null);
    return actualizada;
  }

  async eliminarPresentacion(empresaId: string, id: string) {
    if (!this.presentacionRepo) {
      throw new BadRequestException('Repositorio de presentaciones no inicializado.');
    }
    const pres = await this.presentacionRepo.findOne({ where: { id, empresa_id: empresaId } });
    if (!pres) {
      throw new NotFoundException(`Presentación '${id}' no encontrada.`);
    }
    const rows: any[] = await this.dataSource
      .query(`SELECT COUNT(1)::int AS total FROM contabilidad.ventas_facturas_lineas WHERE presentacion_id = $1`, [id])
      .catch(() => [{ total: 0 }]);
    if (Number(rows?.[0]?.total || 0) > 0) {
      throw new BadRequestException(
        `La presentación '${pres.nombre}' ya fue utilizada en ${rows[0].total} venta(s). Inactívela en lugar de eliminarla.`,
      );
    }
    await this.presentacionRepo.delete(id);
    await this.auditoriaService
      ?.registrarLog({
        empresa_id: empresaId,
        accion: 'ELIMINAR_PRESENTACION_ARTICULO',
        modulo: 'INVENTARIOS',
        entidad_id: id,
        datos_anteriores: { nombre: pres.nombre, articulo_id: pres.articulo_id },
      })
      .catch(() => null);
    return { eliminada: true, id };
  }

  async obtenerComponentesCombo(empresaId: string, comboArticuloId: string): Promise<ComboComponente[]> {
    if (!this.comboRepo) return [];
    return await this.comboRepo.find({
      where: { empresa_id: empresaId, combo_articulo_id: comboArticuloId },
      relations: { componente_articulo: true },
    });
  }

  async guardarComponentesCombo(
    empresaId: string,
    comboArticuloId: string,
    dto: SetComboComponentesDto,
  ): Promise<ComboComponente[]> {
    if (!this.comboRepo) {
      throw new BadRequestException('Repositorio de combos no inicializado.');
    }
    const comboArt = await this.articuloRepo.findOne({ where: { id: comboArticuloId, empresa_id: empresaId } });
    if (!comboArt) {
      throw new NotFoundException(`Artículo combo '${comboArticuloId}' no encontrado.`);
    }

    for (const c of dto.componentes || []) {
      if (c.componente_articulo_id === comboArticuloId) {
        throw new BadRequestException('Un artículo combo no puede incluirse a sí mismo como componente.');
      }
      const compArt = await this.articuloRepo.findOne({
        where: { id: c.componente_articulo_id, empresa_id: empresaId },
      });
      if (!compArt) {
        throw new NotFoundException(`Componente '${c.componente_articulo_id}' no encontrado en la empresa.`);
      }
    }

    await this.comboRepo.delete({ empresa_id: empresaId, combo_articulo_id: comboArticuloId });
    const creados: ComboComponente[] = [];
    for (const c of dto.componentes || []) {
      const saved = await this.comboRepo.save(
        this.comboRepo.create({
          empresa_id: empresaId,
          combo_articulo_id: comboArticuloId,
          componente_articulo_id: c.componente_articulo_id,
          cantidad: Number(c.cantidad),
        }),
      );
      creados.push(saved);
    }

    comboArt.es_combo = creados.length > 0;
    await this.articuloRepo.save(comboArt);

    await this.auditoriaService
      ?.registrarLog({
        empresa_id: empresaId,
        accion: 'CONFIGURAR_COMBO_RECETA',
        modulo: 'INVENTARIOS',
        entidad_id: comboArticuloId,
        datos_nuevos: {
          combo: comboArt.nombre,
          componentes_count: creados.length,
        },
      })
      .catch(() => null);

    return await this.obtenerComponentesCombo(empresaId, comboArticuloId);
  }

  async obtenerCatalogoPos(empresaId: string) {
    const articulos = await this.listarArticulos(empresaId);
    const presentaciones = await this.listarPresentaciones(empresaId);
    const combos = this.comboRepo
      ? await this.comboRepo.find({
          where: { empresa_id: empresaId },
          relations: { componente_articulo: true },
        })
      : [];

    const presPorArt = new Map<string, any[]>();
    for (const p of presentaciones.filter((x) => x.activo !== false)) {
      const list = presPorArt.get(p.articulo_id) || [];
      list.push(p);
      presPorArt.set(p.articulo_id, list);
    }

    const comboPorArt = new Map<string, any[]>();
    for (const c of combos) {
      const list = comboPorArt.get(c.combo_articulo_id) || [];
      list.push(c);
      comboPorArt.set(c.combo_articulo_id, list);
    }

    return articulos
      .filter((a) => a.activo !== false)
      .map((a) => ({
        ...a,
        presentaciones: presPorArt.get(a.id) || [],
        componentes_combo: comboPorArt.get(a.id) || [],
      }));
  }

  // =========================================================================
  // SPRINT 22: LISTAS DE PRECIOS POR CANAL / VOLUMEN + EN_USO
  // =========================================================================

  async listarListasPrecios(empresaId: string) {
    if (!this.listaPrecioRepo) return [];
    const listas = await this.listaPrecioRepo.find({
      where: { empresa_id: empresaId },
      relations: { items: { articulo: true } },
      order: { created_at: 'ASC' },
    });

    const ids = listas.map((l) => l.id);
    const usoMap = new Map<string, number>();
    if (ids.length > 0) {
      const queries = [
        this.dataSource
          .query(`SELECT lista_precio_id AS id, COUNT(1)::int AS total FROM core.core_terceros WHERE lista_precio_id = ANY($1) GROUP BY lista_precio_id`, [ids])
          .catch(() => []),
        this.dataSource
          .query(`SELECT lista_precio_id AS id, COUNT(1)::int AS total FROM contabilidad.ventas_facturas WHERE lista_precio_id = ANY($1) GROUP BY lista_precio_id`, [ids])
          .catch(() => []),
        this.dataSource
          .query(`SELECT lista_precio_id AS id, COUNT(1)::int AS total FROM contabilidad.ventas_documentos_b2b WHERE lista_precio_id = ANY($1) GROUP BY lista_precio_id`, [ids])
          .catch(() => []),
      ];
      const results = await Promise.all(queries);
      for (const rows of results) {
        for (const r of rows || []) {
          usoMap.set(r.id, (usoMap.get(r.id) || 0) + Number(r.total || 0));
        }
      }
    }

    return listas.map((l) => ({
      ...l,
      en_uso: (usoMap.get(l.id) || 0) > 0,
      usos_count: usoMap.get(l.id) || 0,
    }));
  }

  async crearListaPrecio(empresaId: string, dto: CreateListaPrecioDto) {
    if (!this.listaPrecioRepo) throw new BadRequestException('Repositorio de listas de precios no disponible.');
    const codigo = dto.codigo.trim().toUpperCase();
    const existente = await this.listaPrecioRepo.findOne({ where: { empresa_id: empresaId, codigo } });
    if (existente) {
      throw new ConflictException(`Ya existe una lista de precios con código '${codigo}'.`);
    }
    if (dto.predeterminada) {
      await this.listaPrecioRepo.update({ empresa_id: empresaId }, { predeterminada: false });
    }
    const creada = await this.listaPrecioRepo.save(
      this.listaPrecioRepo.create({
        empresa_id: empresaId,
        codigo,
        nombre: dto.nombre.trim(),
        canal: dto.canal || 'B2B',
        descripcion: dto.descripcion?.trim() || null,
        porcentaje_ajuste_global: Number(dto.porcentaje_ajuste_global || 0),
        activa: dto.activa ?? true,
        predeterminada: dto.predeterminada ?? false,
      }),
    );

    await this.auditoriaService
      ?.registrarLog({
        empresa_id: empresaId,
        accion: 'CREAR_LISTA_PRECIOS',
        modulo: 'INVENTARIOS',
        entidad_id: creada.id,
        datos_nuevos: { codigo: creada.codigo, nombre: creada.nombre, canal: creada.canal },
      })
      .catch(() => null);
    return creada;
  }

  async actualizarListaPrecio(empresaId: string, id: string, dto: UpdateListaPrecioDto) {
    if (!this.listaPrecioRepo) throw new BadRequestException('Repositorio de listas de precios no disponible.');
    const lista = await this.listaPrecioRepo.findOne({ where: { id, empresa_id: empresaId } });
    if (!lista) throw new NotFoundException(`Lista de precios '${id}' no encontrada.`);
    const anterior = {
      nombre: lista.nombre,
      canal: lista.canal,
      porcentaje_ajuste_global: lista.porcentaje_ajuste_global,
      activa: lista.activa,
    };

    if (dto.predeterminada) {
      await this.listaPrecioRepo.update({ empresa_id: empresaId }, { predeterminada: false });
    }
    Object.assign(lista, {
      ...(dto.codigo !== undefined ? { codigo: dto.codigo.trim().toUpperCase() } : {}),
      ...(dto.nombre !== undefined ? { nombre: dto.nombre.trim() } : {}),
      ...(dto.canal !== undefined ? { canal: dto.canal } : {}),
      ...(dto.descripcion !== undefined ? { descripcion: dto.descripcion?.trim() || null } : {}),
      ...(dto.porcentaje_ajuste_global !== undefined ? { porcentaje_ajuste_global: Number(dto.porcentaje_ajuste_global) } : {}),
      ...(dto.activa !== undefined ? { activa: dto.activa } : {}),
      ...(dto.predeterminada !== undefined ? { predeterminada: dto.predeterminada } : {}),
    });
    const guardada = await this.listaPrecioRepo.save(lista);
    await this.auditoriaService
      ?.registrarLog({
        empresa_id: empresaId,
        accion: 'ACTUALIZAR_LISTA_PRECIOS',
        modulo: 'INVENTARIOS',
        entidad_id: guardada.id,
        datos_anteriores: anterior,
        datos_nuevos: { nombre: guardada.nombre, canal: guardada.canal, activa: guardada.activa },
      })
      .catch(() => null);
    return guardada;
  }

  async eliminarListaPrecio(empresaId: string, id: string) {
    if (!this.listaPrecioRepo) throw new BadRequestException('Repositorio de listas de precios no disponible.');
    const listas = await this.listarListasPrecios(empresaId);
    const lista = listas.find((l) => l.id === id);
    if (!lista) throw new NotFoundException(`Lista de precios '${id}' no encontrada.`);
    if (lista.en_uso) {
      throw new BadRequestException(
        `La lista '${lista.nombre}' está referenciada en ${lista.usos_count} cliente(s) o documento(s). Inactívela en lugar de eliminarla.`,
      );
    }
    await this.listaPrecioRepo.delete(id);
    await this.auditoriaService
      ?.registrarLog({
        empresa_id: empresaId,
        accion: 'ELIMINAR_LISTA_PRECIOS',
        modulo: 'INVENTARIOS',
        entidad_id: id,
        datos_anteriores: { codigo: lista.codigo, nombre: lista.nombre },
      })
      .catch(() => null);
    return { eliminada: true, id };
  }

  async guardarItemsListaPrecio(empresaId: string, id: string, dto: SetListaPrecioItemsDto) {
    if (!this.listaPrecioRepo || !this.listaPrecioItemRepo) {
      throw new BadRequestException('Repositorio de listas de precios no disponible.');
    }
    const lista = await this.listaPrecioRepo.findOne({ where: { id, empresa_id: empresaId } });
    if (!lista) throw new NotFoundException(`Lista de precios '${id}' no encontrada.`);

    await this.listaPrecioItemRepo.delete({ lista_precio_id: id });
    for (const it of dto.items || []) {
      await this.listaPrecioItemRepo.save(
        this.listaPrecioItemRepo.create({
          lista_precio_id: id,
          articulo_id: it.articulo_id,
          cantidad_minima: Number(it.cantidad_minima || 1),
          precio_unitario: Number(it.precio_unitario || 0),
        }),
      );
    }
    await this.auditoriaService
      ?.registrarLog({
        empresa_id: empresaId,
        accion: 'CONFIGURAR_ITEMS_LISTA_PRECIOS',
        modulo: 'INVENTARIOS',
        entidad_id: id,
        datos_nuevos: { lista: lista.nombre, items_count: dto.items?.length || 0 },
      })
      .catch(() => null);
    return await this.listaPrecioRepo.findOne({ where: { id }, relations: { items: { articulo: true } } });
  }

  async cotizarPrecioLista(empresaId: string, listaId: string, articuloId: string, cantidad = 1) {
    const art = await this.articuloRepo.findOne({ where: { id: articuloId, empresa_id: empresaId } });
    if (!art) throw new NotFoundException(`Artículo '${articuloId}' no encontrado.`);
    const precioBase = Number(art.precio_venta_sugerido || 0);
    if (!this.listaPrecioRepo || !listaId) {
      return { articulo_id: art.id, cantidad, precio_unitario: precioBase, origen: 'PRECIO_BASE' };
    }
    const lista = await this.listaPrecioRepo.findOne({
      where: { id: listaId, empresa_id: empresaId },
      relations: { items: true },
    });
    if (!lista || !lista.activa) {
      return { articulo_id: art.id, cantidad, precio_unitario: precioBase, origen: 'PRECIO_BASE' };
    }

    const tramos = (lista.items || [])
      .filter((it) => it.articulo_id === articuloId && Number(it.cantidad_minima) <= Number(cantidad))
      .sort((a, b) => Number(b.cantidad_minima) - Number(a.cantidad_minima));

    if (tramos.length > 0) {
      return {
        articulo_id: art.id,
        lista_precio_id: lista.id,
        lista_nombre: lista.nombre,
        cantidad,
        cantidad_minima_aplicada: Number(tramos[0].cantidad_minima),
        precio_unitario: Number(tramos[0].precio_unitario),
        origen: 'ESCALA_LISTA',
      };
    }

    const ajuste = Number(lista.porcentaje_ajuste_global || 0);
    const precioAjustado = Number((precioBase * (1 + ajuste / 100)).toFixed(2));
    return {
      articulo_id: art.id,
      lista_precio_id: lista.id,
      lista_nombre: lista.nombre,
      cantidad,
      porcentaje_ajuste_global: ajuste,
      precio_unitario: Math.max(0, precioAjustado),
      origen: ajuste !== 0 ? 'AJUSTE_GLOBAL_LISTA' : 'PRECIO_BASE',
    };
  }
}
