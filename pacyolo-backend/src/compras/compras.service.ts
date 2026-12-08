import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, IsNull } from 'typeorm';
import { OrdenCompra, EstadoOrdenCompra } from './entities/orden-compra.entity.js';
import { OrdenCompraLinea } from './entities/orden-compra-linea.entity.js';
import { Tercero } from '../terceros/entities/tercero.entity.js';
import { Articulo } from '../inventarios/entities/articulo.entity.js';
import { EntradaAlmacen } from '../inventarios/entities/entrada-almacen.entity.js';
import { ReglaAprobacionCompra } from '../parametros/entities/regla-aprobacion-compra.entity.js';
import { AuditoriaService } from '../auditoria/auditoria.service.js';
import { CreateOrdenCompraDto, CausarOrdenCompraDto } from './dto/compras.dto.js';
import { CxpService } from '../cxp/cxp.service.js';

const JERARQUIA_ROLES: Record<string, number> = {
  SUPER_ADMIN: 4,
  ADMIN_EMPRESA: 3,
  CONTADOR_LIDER: 2,
  AUXILIAR_CONTABLE: 1,
  ALMACENISTA: 1,
  NOMINA_OPERADOR: 1,
  VENDEDOR: 0,
  CAJERO_POS: 0,
  AUDITOR_CONSULTA: 0,
};

@Injectable()
export class ComprasService {
  constructor(
    @InjectRepository(OrdenCompra)
    private readonly ordenRepo: Repository<OrdenCompra>,
    @InjectRepository(OrdenCompraLinea)
    private readonly lineaRepo: Repository<OrdenCompraLinea>,
    @InjectRepository(Tercero)
    private readonly terceroRepo: Repository<Tercero>,
    @InjectRepository(Articulo)
    private readonly articuloRepo: Repository<Articulo>,
    private readonly cxpService: CxpService,
    private readonly dataSource: DataSource,
    @Optional()
    @InjectRepository(ReglaAprobacionCompra)
    private readonly reglaAprobacionRepo?: Repository<ReglaAprobacionCompra>,
    @Optional()
    private readonly auditoriaService?: AuditoriaService,
  ) {}

  async listarOrdenes(empresaId?: string, estado?: string): Promise<OrdenCompra[]> {
    const qb = this.ordenRepo.createQueryBuilder('o')
      .leftJoinAndSelect('o.proveedor', 'p')
      .leftJoinAndSelect('o.bodega_destino', 'b')
      .leftJoinAndSelect('o.lineas', 'l')
      .leftJoinAndSelect('l.articulo', 'art')
      .leftJoinAndSelect('o.entradas', 'ent')
      .leftJoinAndSelect('ent.lineas', 'ent_lineas')
      .leftJoinAndSelect('ent_lineas.articulo', 'ent_art');

    if (empresaId) {
      qb.where('o.empresa_id = :empresaId', { empresaId });
    }

    if (estado) {
      qb.andWhere('o.estado = :estado', { estado });
    }

    return await qb.orderBy('o.created_at', 'DESC').getMany();
  }

  async obtenerOrden(id: string): Promise<OrdenCompra> {
    const orden = await this.ordenRepo.findOne({
      where: { id },
      relations: {
        proveedor: true,
        bodega_destino: true,
        lineas: {
          articulo: true,
        },
        entradas: {
          lineas: {
            articulo: true,
          },
        },
      },
    });
    if (!orden) {
      throw new NotFoundException(`La orden de compra con ID '${id}' no existe.`);
    }
    return orden;
  }

  async crearOrden(dto: CreateOrdenCompraDto, usuario?: any): Promise<OrdenCompra> {
    if (!dto.empresa_id) {
      throw new BadRequestException('empresa_id es obligatorio para crear una orden de compra.');
    }
    if (!dto.lineas || dto.lineas.length === 0) {
      throw new BadRequestException('La orden de compra debe contener al menos una línea de producto.');
    }

    // Verificar proveedor
    const proveedor = await this.terceroRepo.findOne({ where: { id: dto.proveedor_id } });
    if (!proveedor) {
      throw new NotFoundException(`El proveedor con ID '${dto.proveedor_id}' no existe.`);
    }

    // Generar consecutivo OC-XXXX
    let numeroOrden = dto.numero_orden;
    if (!numeroOrden) {
      const conteo = await this.ordenRepo.count({
        where: { empresa_id: dto.empresa_id },
      });
      numeroOrden = `OC-${String(conteo + 1).padStart(4, '0')}`;
    }

    let subtotalGeneral = 0;
    let impuestosGeneral = 0;
    let totalGeneral = 0;

    const lineasEntities: OrdenCompraLinea[] = [];

    for (const lin of dto.lineas) {
      const articulo = await this.articuloRepo.findOne({ where: { id: lin.articulo_id } });
      if (!articulo) {
        throw new NotFoundException(`El artículo con ID '${lin.articulo_id}' no existe.`);
      }

      const cantidad = Number(lin.cantidad_solicitada);
      const costo = Number(lin.costo_unitario);
      const ivaTarifa = lin.porcentaje_iva !== undefined ? Number(lin.porcentaje_iva) : Number(articulo.tarifa_iva || 19);

      const subtotalLinea = Number((cantidad * costo).toFixed(2));
      const ivaLinea = Number(((subtotalLinea * ivaTarifa) / 100).toFixed(2));
      const totalLinea = Number((subtotalLinea + ivaLinea).toFixed(2));

      subtotalGeneral += subtotalLinea;
      impuestosGeneral += ivaLinea;
      totalGeneral += totalLinea;

      const nuevaLinea = this.lineaRepo.create({
        articulo_id: articulo.id,
        cantidad_solicitada: cantidad,
        cantidad_recibida: 0,
        costo_unitario: costo,
        porcentaje_iva: ivaTarifa,
        subtotal: subtotalLinea,
        total: totalLinea,
      });
      lineasEntities.push(nuevaLinea);
    }

    const nuevaOrden = this.ordenRepo.create({
      empresa_id: dto.empresa_id,
      numero_orden: numeroOrden,
      proveedor_id: dto.proveedor_id,
      bodega_destino_id: dto.bodega_destino_id || null,
      fecha_emision: dto.fecha_emision,
      fecha_entrega_esperada: dto.fecha_entrega_esperada || null,
      condicion_pago: dto.condicion_pago || 'CREDITO',
      dias_credito: dto.dias_credito !== undefined ? Number(dto.dias_credito) : 30,
      fecha_vencimiento: dto.fecha_vencimiento || null,
      metodo_pago: dto.metodo_pago || null,
      numero_factura_proveedor: dto.numero_factura_proveedor || null,
      estado: 'BORRADOR',
      subtotal: subtotalGeneral,
      total_impuestos: impuestosGeneral,
      total: totalGeneral,
      observaciones: dto.observaciones || null,
      tipo_pasivo_id: dto.tipo_pasivo_id || null,
      es_documento_soporte: Boolean(dto.es_documento_soporte),
      creado_por_id: usuario?.id || usuario?.sub || null,
      lineas: lineasEntities,
    });

    return await this.ordenRepo.save(nuevaOrden);
  }

  /**
   * Aprobación gobernada por reglas parametrizadas (param_reglas_aprobacion_compra) sin umbrales quemados
   */
  async aprobarOrden(id: string, usuario?: any): Promise<OrdenCompra> {
    const orden = await this.obtenerOrden(id);
    if (orden.estado !== 'BORRADOR') {
      throw new BadRequestException(`Solo se pueden aprobar órdenes en estado BORRADOR (actual: ${orden.estado}).`);
    }

    const rolUsuario = String(usuario?.rol || 'AUXILIAR_CONTABLE').toUpperCase();
    const usuarioId = usuario?.id || usuario?.sub || null;
    const totalOrden = Number(orden.total || 0);

    let reglaAplicable: ReglaAprobacionCompra | null = null;
    if (this.reglaAprobacionRepo?.createQueryBuilder) {
      const reglas = await this.reglaAprobacionRepo
        .createQueryBuilder('r')
        .where('(r.empresa_id = :empresaId OR r.empresa_id IS NULL)', { empresaId: orden.empresa_id })
        .andWhere("r.modulo = 'COMPRAS_OC'")
        .andWhere('r.activo = true')
        .orderBy('r.monto_desde', 'ASC')
        .getMany();

      reglaAplicable =
        reglas.find(
          (r) =>
            totalOrden >= Number(r.monto_desde || 0) &&
            (r.monto_hasta === null || r.monto_hasta === undefined || totalOrden <= Number(r.monto_hasta)),
        ) || null;

      if (reglaAplicable) {
        const nivelActual = JERARQUIA_ROLES[rolUsuario] ?? 0;
        const nivelRequerido = JERARQUIA_ROLES[String(reglaAplicable.rol_aprobador_requerido).toUpperCase()] ?? 2;
        if (nivelActual < nivelRequerido) {
          throw new ForbiddenException(
            `Por regla '${reglaAplicable.nombre}', aprobar esta OC ($${totalOrden.toLocaleString('es-CO')}) requiere rol ${reglaAplicable.rol_aprobador_requerido}.`,
          );
        }
        if (
          reglaAplicable.requiere_doble_aprobacion &&
          orden.creado_por_id &&
          usuarioId &&
          orden.creado_por_id === usuarioId
        ) {
          throw new ForbiddenException(
            `Segregación de funciones (SoD): la regla '${reglaAplicable.nombre}' prohíbe auto-aprobar la propia Orden de Compra.`,
          );
        }
      }
    }

    orden.estado = 'APROBADA';
    orden.aprobado_por_id = usuarioId;
    orden.aprobado_at = new Date();
    orden.regla_aprobacion_id = reglaAplicable?.id || null;
    const guardada = await this.ordenRepo.save(orden);

    if (this.auditoriaService) {
      await this.auditoriaService
        .registrarLog({
          empresa_id: orden.empresa_id,
          usuario_id: usuarioId,
          usuario_email: usuario?.email || 'sistema@pacyolo.com',
          modulo: 'COMPRAS',
          accion: 'APROBAR_ORDEN_COMPRA',
          entidad_id: orden.id,
          ruta: `/api/v1/compras/ordenes/${id}/aprobar`,
          datos_nuevos: {
            numero_orden: orden.numero_orden,
            total: totalOrden,
            regla: reglaAplicable?.codigo || 'SIN_REGLA_CONFIGURADA',
          },
        })
        .catch(() => null);
    }

    return guardada;
  }

  /**
   * Three-Way Match (Cruce 3 vías: Orden de Compra vs Entradas Almacén vs Factura CxP)
   */
  async obtenerThreeWayMatch(id: string) {
    const orden = await this.obtenerOrden(id);
    const entradasConfirmadas = (orden.entradas || []).filter((e) => e.estado === 'CONFIRMADA');

    const recibidoPorArt = new Map<string, { cantidad: number; valor: number }>();
    for (const ent of entradasConfirmadas) {
      for (const el of ent.lineas || []) {
        const cur = recibidoPorArt.get(el.articulo_id) ?? { cantidad: 0, valor: 0 };
        cur.cantidad = Number((cur.cantidad + Number(el.cantidad || 0)).toFixed(2));
        cur.valor = Number((cur.valor + Number(el.costo_total || 0)).toFixed(2));
        recibidoPorArt.set(el.articulo_id, cur);
      }
    }

    const lineasCruce = (orden.lineas || []).map((ol) => {
      const rec = recibidoPorArt.get(ol.articulo_id) ?? { cantidad: 0, valor: 0 };
      const solCant = Number(ol.cantidad_solicitada || 0);
      const difCant = Number((rec.cantidad - solCant).toFixed(2));
      const costoPromedioRec = rec.cantidad > 0 ? Number((rec.valor / rec.cantidad).toFixed(2)) : 0;
      const difPrecio = rec.cantidad > 0 ? Number((costoPromedioRec - Number(ol.costo_unitario || 0)).toFixed(2)) : 0;

      let estadoLinea = 'CUADRADO';
      if (rec.cantidad === 0) estadoLinea = 'SIN_ENTRADA';
      else if (Math.abs(difPrecio) > 1) estadoLinea = 'VARIACION_PRECIO';
      else if (difCant < 0) estadoLinea = 'ENTREGA_PARCIAL';
      else if (difCant > 0) estadoLinea = 'EXCESO';

      return {
        articulo_id: ol.articulo_id,
        codigo: ol.articulo?.codigo || '',
        nombre: ol.articulo?.nombre || '',
        cantidad_oc: solCant,
        cantidad_recibida: rec.cantidad,
        diferencia_cantidad: difCant,
        costo_oc: Number(ol.costo_unitario || 0),
        costo_recibido_promedio: costoPromedioRec,
        variacion_precio_unitario: difPrecio,
        subtotal_oc: Number(ol.subtotal || 0),
        subtotal_recibido: rec.valor,
        estado: estadoLinea,
      };
    });

    const totalRecibido = Number(
      entradasConfirmadas.reduce((s, e) => s + Number(e.total_valorado || 0), 0).toFixed(2),
    );
    const totalCausadoCxp =
      orden.cxp && orden.cxp.estado !== 'ANULADA' ? Number(orden.cxp.subtotal || 0) : 0;

    return {
      orden_id: orden.id,
      numero_orden: orden.numero_orden,
      estado_oc: orden.estado,
      cantidad_entradas_confirmadas: entradasConfirmadas.length,
      total_subtotal_oc: Number(orden.subtotal || 0),
      total_subtotal_recibido: totalRecibido,
      total_subtotal_facturado_cxp: totalCausadoCxp,
      diferencia_oc_vs_almacen: Number((totalRecibido - Number(orden.subtotal || 0)).toFixed(2)),
      diferencia_almacen_vs_cxp: Number((totalCausadoCxp - totalRecibido).toFixed(2)),
      cuadra_three_way:
        entradasConfirmadas.length > 0 &&
        Math.abs(totalRecibido - Number(orden.subtotal || 0)) <= 1 &&
        totalCausadoCxp > 0 &&
        Math.abs(totalCausadoCxp - totalRecibido) <= 1 &&
        lineasCruce.every((l) => l.estado === 'CUADRADO'),
      lineas: lineasCruce,
    };
  }

  async cambiarEstado(id: string, nuevoEstado: EstadoOrdenCompra): Promise<OrdenCompra> {
    const orden = await this.obtenerOrden(id);
    if (nuevoEstado === 'CANCELADA') {
      if (orden.cxp_id && orden.cxp?.estado !== 'ANULADA') {
        throw new BadRequestException(
          `No se puede cancelar la OC '${orden.numero_orden}' porque tiene una Cuenta por Pagar activa (Pilar 5 LIFO). Anula primero la causación en CxP.`,
        );
      }
      const entradasActivas = (orden.entradas || []).filter((e) => e.estado !== 'ANULADA');
      if (entradasActivas.length > 0) {
        throw new BadRequestException(
          `No se puede cancelar la OC '${orden.numero_orden}' porque ya tiene ${entradasActivas.length} entrada(s) física(s) confirmada(s) en almacén.`,
        );
      }
    }
    const estadoPrevio = orden.estado;
    orden.estado = nuevoEstado;
    const guardada = await this.ordenRepo.save(orden);
    if (this.auditoriaService) {
      await this.auditoriaService
        .registrarLog({
          empresa_id: orden.empresa_id,
          accion: 'CAMBIAR_ESTADO_OC',
          modulo: 'COMPRAS',
          entidad_id: orden.id,
          ruta: `/api/v1/compras/ordenes/${id}/estado`,
          datos_anteriores: { estado: estadoPrevio, numero_orden: orden.numero_orden },
          datos_nuevos: { estado: nuevoEstado, numero_orden: orden.numero_orden },
        })
        .catch(() => null);
    }
    return guardada;
  }

  async registrarRecepcionParcial(
    ordenId: string,
    recepciones: { articulo_id: string; cantidad: number }[],
  ): Promise<OrdenCompra> {
    const orden = await this.obtenerOrden(ordenId);

    let todasCompletas = true;
    let algunaRecibida = false;

    for (const linea of orden.lineas) {
      const match = recepciones.find((r) => r.articulo_id === linea.articulo_id);
      if (match) {
        linea.cantidad_recibida = Number((Number(linea.cantidad_recibida) + Number(match.cantidad)).toFixed(2));
        await this.lineaRepo.save(linea);
      }

      if (Number(linea.cantidad_recibida) > 0) {
        algunaRecibida = true;
      }
      if (Number(linea.cantidad_recibida) < Number(linea.cantidad_solicitada)) {
        todasCompletas = false;
      }
    }

    if (todasCompletas) {
      orden.estado = 'RECIBIDA_TOTAL';
    } else if (algunaRecibida) {
      orden.estado = 'RECIBIDA_PARCIAL';
    }

    return await this.ordenRepo.save(orden);
  }

  async causarOrden(
    id: string,
    dto: CausarOrdenCompraDto,
  ): Promise<{ orden: OrdenCompra; cxp: any }> {
    const orden = await this.obtenerOrden(id);
    const entradasSinCausar = (orden.entradas || []).filter(
      (e) => e.estado === 'CONFIRMADA' && !e.cxp_id,
    );

    if (orden.cxp_id && orden.cxp?.estado !== 'ANULADA' && entradasSinCausar.length === 0) {
      throw new BadRequestException(`La orden de compra '${orden.numero_orden}' ya fue causada en Cuentas por Pagar.`);
    }

    const numeroFactura = dto.numero_factura_proveedor || orden.numero_factura_proveedor || orden.numero_orden;
    const fechaEmision = dto.fecha_factura || orden.fecha_emision;

    // Calcular vencimiento según condición de pago
    let fechaVencimiento = orden.fecha_vencimiento;
    if (!fechaVencimiento) {
      const dias = orden.condicion_pago === 'CONTADO' ? 0 : (orden.dias_credito || 30);
      const emisionDate = new Date(fechaEmision);
      emisionDate.setDate(emisionDate.getDate() + dias);
      fechaVencimiento = emisionDate.toISOString().slice(0, 10);
    }

    // Si hay entradas pendientes de causar (ej. recepciones parciales con remisión), causar solo ese lote
    const usarLoteEntradas = entradasSinCausar.length > 0 && (!!orden.cxp_id || orden.estado === 'RECIBIDA_PARCIAL');
    const subtotalCausar = usarLoteEntradas
      ? Number(entradasSinCausar.reduce((s, e) => s + Number(e.total_valorado || 0), 0).toFixed(2))
      : Number(orden.subtotal);
    const ivaCausar = usarLoteEntradas
      ? Number(entradasSinCausar.reduce((s, e) => s + Number(e.total_iva || 0), 0).toFixed(2))
      : Number(orden.total_impuestos || 0);
    const puenteReclasificar = usarLoteEntradas
      ? Number(
          entradasSinCausar
            .filter((e) => !!(e as any).asiento_puente_id)
            .reduce((s, e) => s + Number(e.total_valorado || 0), 0)
            .toFixed(2),
        )
      : Number(
          (orden.entradas || [])
            .filter((e) => e.estado === 'CONFIRMADA' && !e.cxp_id && !!(e as any).asiento_puente_id)
            .reduce((s, e) => s + Number(e.total_valorado || 0), 0)
            .toFixed(2),
        );

    const cxp = await this.cxpService.causarFactura({
      empresa_id: orden.empresa_id,
      tercero_id: orden.proveedor_id,
      codigo_concepto: dto.codigo_concepto || 'COMPRA_INVENTARIO',
      numero_factura_proveedor: numeroFactura,
      fecha_emision: fechaEmision,
      fecha_vencimiento: fechaVencimiento,
      subtotal: subtotalCausar,
      iva_explicito: ivaCausar,
      ...(puenteReclasificar > 0 ? { pasivo_puente_reclasificar: puenteReclasificar } : {}),
      tipo_pasivo_id: dto.tipo_pasivo_id || orden.tipo_pasivo_id || undefined,
      es_documento_soporte: Boolean(dto.es_documento_soporte ?? orden.es_documento_soporte),
      glosa: dto.glosa || `Causación OC ${orden.numero_orden} - Proveedor ${orden.proveedor?.nombre_completo || ''}`,
    });

    orden.cxp_id = cxp.id;
    orden.asiento_id = cxp.asiento_id;
    orden.numero_factura_proveedor = numeroFactura;
    if (orden.estado === 'BORRADOR') {
      orden.estado = 'APROBADA';
    }
    const ordenActualizada = await this.ordenRepo.save(orden);

    // Actualizar entradas de almacén asociadas que no estuviesen causadas
    try {
      const entradaRepo = this.dataSource.getRepository(EntradaAlmacen);
      await entradaRepo.update(
        { orden_compra_id: orden.id, cxp_id: IsNull() },
        { cxp_id: cxp.id, numero_factura_proveedor: numeroFactura },
      );
    } catch (e: any) {
      console.warn(`[ComprasService] No se pudo actualizar cxp_id en entradas de almacén: ${e.message}`);
    }

    if (this.auditoriaService) {
      await this.auditoriaService
        .registrarLog({
          empresa_id: orden.empresa_id,
          accion: 'CAUSAR_ORDEN_COMPRA',
          modulo: 'COMPRAS',
          entidad_id: orden.id,
          ruta: `/api/v1/compras/ordenes/${id}/causar`,
          datos_nuevos: {
            numero_orden: orden.numero_orden,
            cxp_id: cxp.id,
            numero_factura_proveedor: numeroFactura,
            subtotal: subtotalCausar,
            iva: ivaCausar,
          },
        })
        .catch(() => null);
    }

    return { orden: ordenActualizada, cxp };
  }
}
