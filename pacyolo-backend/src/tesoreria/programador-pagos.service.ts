import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Not, Repository } from 'typeorm';
import { PagoRecurrente } from './entities/pago-recurrente.entity.js';
import {
  ProgramacionPago,
  ProgramacionPagoDetalle,
} from './entities/programacion-pago.entity.js';
import { AnticipoProveedor } from './entities/anticipo-proveedor.entity.js';
import {
  CreatePagoRecurrenteDto,
  UpdatePagoRecurrenteDto,
  CreateAnticipoProveedorDto,
  CruzarAnticipoCxpDto,
  CreateProgramacionPagoDto,
} from './dto/programador-pagos.dto.js';
import { Tercero } from '../terceros/entities/tercero.entity.js';
import { PucCuenta } from '../puc/entities/puc.entity.js';
import { Asiento, AsientoLinea, EstadoAsiento, TipoComprobante } from '../asientos/entities/asiento.entity.js';
import { CuentaPorPagar, EstadoCuentaPorPagar } from '../cxp/entities/cuenta-por-pagar.entity.js';
import { PagoCxp, MetodoPago } from '../cxp/entities/pago-cxp.entity.js';
import { ReglaAprobacionCompra } from '../parametros/entities/regla-aprobacion-compra.entity.js';
import { AsientosService } from '../asientos/asientos.service.js';
import { AuditoriaService } from '../auditoria/auditoria.service.js';
import { CxpService } from '../cxp/cxp.service.js';

const JERARQUIA_ROLES: Record<string, number> = {
  SUPER_ADMIN: 4,
  ADMIN_EMPRESA: 3,
  CONTADOR_LIDER: 2,
  AUXILIAR_CONTABLE: 1,
  AUDITOR_CONSULTA: 0,
};

@Injectable()
export class ProgramadorPagosService {
  constructor(
    @InjectRepository(PagoRecurrente)
    private readonly recurrenteRepo: Repository<PagoRecurrente>,
    @InjectRepository(ProgramacionPago)
    private readonly progRepo: Repository<ProgramacionPago>,
    @InjectRepository(ProgramacionPagoDetalle)
    private readonly progDetalleRepo: Repository<ProgramacionPagoDetalle>,
    @InjectRepository(AnticipoProveedor)
    private readonly anticipoRepo: Repository<AnticipoProveedor>,
    @InjectRepository(Tercero)
    private readonly terceroRepo: Repository<Tercero>,
    @InjectRepository(PucCuenta)
    private readonly pucRepo: Repository<PucCuenta>,
    private readonly asientosService: AsientosService,
    private readonly auditoriaService: AuditoriaService,
    private readonly dataSource: DataSource,
    @Optional()
    private readonly cxpService?: CxpService,
    @Optional()
    @InjectRepository(CuentaPorPagar)
    private readonly cxpRepo?: Repository<CuentaPorPagar>,
    @Optional()
    @InjectRepository(PagoCxp)
    private readonly pagoCxpRepo?: Repository<PagoCxp>,
    @Optional()
    @InjectRepository(ReglaAprobacionCompra)
    private readonly reglaAprobacionRepo?: Repository<ReglaAprobacionCompra>,
  ) {}

  // =========================================================================
  // 1. CRUD DE COMPROMISOS RECURRENTES (CON PROTECCIÓN REFERENCIAL)
  // =========================================================================

  async listarRecurrentes(empresaId: string) {
    const items = await this.recurrenteRepo.find({
      where: { empresa_id: empresaId },
      order: { fecha_proximo_vencimiento: 'ASC', nombre: 'ASC' },
    });

    const refs = await this.progDetalleRepo
      .createQueryBuilder('d')
      .innerJoin('d.programacion', 'p')
      .where('p.empresa_id = :empresaId', { empresaId })
      .andWhere("d.tipo_origen = 'RECURRENTE'")
      .andWhere('d.referencia_id IS NOT NULL')
      .select('d.referencia_id', 'ref_id')
      .addSelect('COUNT(*)::int', 'conteo')
      .groupBy('d.referencia_id')
      .getRawMany();

    const usoMap = new Map<string, number>();
    for (const r of refs || []) {
      if (r.ref_id) usoMap.set(String(r.ref_id), Number(r.conteo || 0));
    }

    return items.map((i) => {
      const conteo = usoMap.get(i.id) || 0;
      return { ...i, conteo_usos: conteo, en_uso: conteo > 0 };
    });
  }

  async crearRecurrente(empresaId: string, dto: CreatePagoRecurrenteDto) {
    const tercero = await this.terceroRepo.findOne({ where: { id: dto.tercero_id, empresa_id: empresaId } });
    if (!tercero) throw new NotFoundException('El tercero indicado no pertenece a esta empresa.');

    const entity = this.recurrenteRepo.create({
      empresa_id: empresaId,
      nombre: dto.nombre.trim(),
      tipo_pasivo_id: dto.tipo_pasivo_id || null,
      tercero_id: dto.tercero_id,
      cuenta_gasto_id: dto.cuenta_gasto_id || null,
      cuenta_pasivo_id: dto.cuenta_pasivo_id || null,
      periodicidad: dto.periodicidad,
      dia_corte: dto.dia_corte,
      fecha_proximo_vencimiento: dto.fecha_proximo_vencimiento,
      monto_estimado: dto.monto_estimado,
      codigo_concepto_mapeo: dto.codigo_concepto_mapeo || null,
      observaciones: dto.observaciones || null,
      activo: dto.activo ?? true,
    });
    return await this.recurrenteRepo.save(entity);
  }

  async actualizarRecurrente(empresaId: string, id: string, dto: UpdatePagoRecurrenteDto) {
    const entity = await this.recurrenteRepo.findOne({ where: { id, empresa_id: empresaId } });
    if (!entity) throw new NotFoundException('Compromiso recurrente no encontrado.');
    Object.assign(entity, dto);
    return await this.recurrenteRepo.save(entity);
  }

  async eliminarRecurrente(empresaId: string, id: string) {
    const entity = await this.recurrenteRepo.findOne({ where: { id, empresa_id: empresaId } });
    if (!entity) throw new NotFoundException('Compromiso recurrente no encontrado.');
    const usos = await this.progDetalleRepo.count({
      where: { tipo_origen: 'RECURRENTE', referencia_id: id },
    });
    if (usos > 0) {
      throw new BadRequestException(
        `No es posible eliminar '${entity.nombre}' porque está referenciado en ${usos} programación(es) de pago. Inactívalo en su lugar.`,
      );
    }
    await this.recurrenteRepo.remove(entity);
    return { mensaje: `Compromiso recurrente '${entity.nombre}' eliminado.` };
  }

  private avanzarFechaPeriodicidad(fechaIso: string, periodicidad: PagoRecurrente['periodicidad']): string {
    const d = new Date(`${fechaIso}T12:00:00Z`);
    if (periodicidad === 'QUINCENAL') d.setUTCDate(d.getUTCDate() + 15);
    else if (periodicidad === 'MENSUAL') d.setUTCMonth(d.getUTCMonth() + 1);
    else if (periodicidad === 'BIMESTRAL') d.setUTCMonth(d.getUTCMonth() + 2);
    else if (periodicidad === 'TRIMESTRAL') d.setUTCMonth(d.getUTCMonth() + 3);
    else if (periodicidad === 'ANUAL') d.setUTCFullYear(d.getUTCFullYear() + 1);
    return d.toISOString().slice(0, 10);
  }

  // =========================================================================
  // 2. AGENDA UNIFICADA DE VENCIMIENTOS & SIMULADOR LIQUIDEZ VS OBLIGACIONES
  // =========================================================================

  async obtenerAgendaPagos(empresaId: string) {
    const hoy = new Date().toISOString().slice(0, 10);

    // Saldo líquido disponible en Caja y Bancos (1105* y 1110*)
    let saldoBancosTotal = 0;
    try {
      const liquidezRow = await this.dataSource
        .getRepository(AsientoLinea)
        .createQueryBuilder('l')
        .innerJoin(Asiento, 'a', 'a.id = l.asiento_id')
        .innerJoin(PucCuenta, 'p', 'p.id = l.cuenta_id')
        .where('a.empresa_id = :empresaId', { empresaId })
        .andWhere('a.estado = :estado', { estado: EstadoAsiento.CONTABILIZADO })
        .andWhere("(p.codigo LIKE '1105%' OR p.codigo LIKE '1110%')")
        .select('COALESCE(SUM(l.debito - l.credito), 0)', 'saldo')
        .getRawOne();
      saldoBancosTotal = Number(Number(liquidezRow?.saldo || 0).toFixed(2));
    } catch {
      saldoBancosTotal = 0;
    }

    const items: Array<{
      tipo_origen: 'CXP' | 'RECURRENTE' | 'DECLARACION_TRIBUTARIA' | 'OBLIGACION_FINANCIERA' | 'NOMINA' | 'OTRO';
      referencia_id: string;
      tercero_id: string | null;
      tercero_nombre: string;
      tercero_documento: string;
      descripcion: string;
      fecha_vencimiento: string;
      monto_pendiente: number;
      cuenta_gasto_o_pasivo_id?: string | null;
      prioridad: 'VENCIDO' | 'HOY' | 'PROXIMO_7D' | 'PROXIMO_15D' | 'FUTURO';
    }> = [];

    const clasificar = (fechaVenc: string) => {
      if (fechaVenc < hoy) return 'VENCIDO' as const;
      if (fechaVenc === hoy) return 'HOY' as const;
      const diff = Math.floor(
        (new Date(fechaVenc).getTime() - new Date(hoy).getTime()) / (1000 * 60 * 60 * 24),
      );
      if (diff <= 7) return 'PROXIMO_7D' as const;
      if (diff <= 15) return 'PROXIMO_15D' as const;
      return 'FUTURO' as const;
    };

    // a) CxP Proveedores abiertas
    const cxpRepoReal = this.cxpRepo || this.dataSource.getRepository(CuentaPorPagar);
    const facturas = await cxpRepoReal.find({
      where: {
        empresa_id: empresaId,
        estado: In([EstadoCuentaPorPagar.PENDIENTE, EstadoCuentaPorPagar.PAGADA_PARCIAL]),
      },
      relations: { tercero: true },
    });
    for (const f of facturas) {
      const saldo = Number(f.saldo_pendiente || 0);
      if (saldo <= 0) continue;
      items.push({
        tipo_origen: 'CXP',
        referencia_id: f.id,
        tercero_id: f.tercero_id,
        tercero_nombre: f.tercero?.razon_social || f.tercero?.nombre_completo || 'Proveedor',
        tercero_documento: f.tercero?.numero_identificacion || '',
        descripcion: `Factura ${f.numero_factura_proveedor}`,
        fecha_vencimiento: f.fecha_vencimiento,
        monto_pendiente: saldo,
        cuenta_gasto_o_pasivo_id: f.cuenta_pasivo_id,
        prioridad: clasificar(f.fecha_vencimiento),
      });
    }

    // b) Compromisos Recurrentes activos
    const recurrentes = await this.recurrenteRepo.find({
      where: { empresa_id: empresaId, activo: true },
      relations: { tercero: true },
    });
    for (const rec of recurrentes) {
      items.push({
        tipo_origen: 'RECURRENTE',
        referencia_id: rec.id,
        tercero_id: rec.tercero_id,
        tercero_nombre: rec.tercero?.razon_social || rec.tercero?.nombre_completo || 'Tercero',
        tercero_documento: rec.tercero?.numero_identificacion || '',
        descripcion: `${rec.nombre} (${rec.periodicidad})`,
        fecha_vencimiento: rec.fecha_proximo_vencimiento,
        monto_pendiente: Number(rec.monto_estimado || 0),
        cuenta_gasto_o_pasivo_id: rec.cuenta_gasto_id || rec.cuenta_pasivo_id || null,
        prioridad: clasificar(rec.fecha_proximo_vencimiento),
      });
    }

    // c) Declaraciones Tributarias pendientes de pago
    try {
      const decls: any[] = await this.dataSource.query(
        `SELECT id, tipo, anio, periodo, valor_a_pagar, created_at
         FROM contabilidad.trib_declaraciones
         WHERE empresa_id = $1 AND estado NOT IN ('PAGADA', 'ANULADA') AND valor_a_pagar > 0`,
        [empresaId],
      );
      for (const d of decls || []) {
        const fv = String(d.created_at || hoy).slice(0, 10);
        items.push({
          tipo_origen: 'DECLARACION_TRIBUTARIA',
          referencia_id: d.id,
          tercero_id: null,
          tercero_nombre: 'DIAN / Secretaría de Hacienda',
          tercero_documento: '800197268',
          descripcion: `${d.tipo} ${d.anio}-P${d.periodo}`,
          fecha_vencimiento: fv,
          monto_pendiente: Number(d.valor_a_pagar || 0),
          prioridad: clasificar(fv),
        });
      }
    } catch {
      // Sin tabla o sin datos
    }

    // d) Cuotas de Obligaciones Financieras pendientes
    try {
      const cuotas: any[] = await this.dataSource.query(
        `SELECT c.id, c.numero_cuota, c.fecha_vencimiento, c.valor_cuota, o.nombre_credito, o.tercero_id,
                t.nombre_completo AS entidad_nombre, t.numero_identificacion AS entidad_nit,
                o.cuenta_pasivo_id
         FROM contabilidad.fin_obligaciones_cuotas c
         INNER JOIN contabilidad.fin_obligaciones_financieras o ON o.id = c.obligacion_id
         LEFT JOIN core.core_terceros t ON t.id = o.tercero_id
         WHERE o.empresa_id = $1 AND o.estado = 'ACTIVA' AND c.estado = 'PENDIENTE'`,
        [empresaId],
      );
      for (const c of cuotas || []) {
        const fv = String(c.fecha_vencimiento).slice(0, 10);
        items.push({
          tipo_origen: 'OBLIGACION_FINANCIERA',
          referencia_id: c.id,
          tercero_id: c.tercero_id || null,
          tercero_nombre: c.entidad_nombre || 'Entidad Financiera',
          tercero_documento: c.entidad_nit || '',
          descripcion: `${c.nombre_credito} — Cuota #${c.numero_cuota}`,
          fecha_vencimiento: fv,
          monto_pendiente: Number(c.valor_cuota || 0),
          cuenta_gasto_o_pasivo_id: c.cuenta_pasivo_id || null,
          prioridad: clasificar(fv),
        });
      }
    } catch {
      // Tabla de créditos financieros opcional hasta inicializar 18.4
    }

    // e) Nómina causada pendiente de pago (nom_periodos)
    try {
      const nominas: any[] = await this.dataSource.query(
        `SELECT id, anio, mes, numero_periodo, fecha_fin, fecha_pago, total_neto_pagar
         FROM contabilidad.nom_periodos
         WHERE empresa_id = $1 AND estado IN ('CAUSADA', 'LIQUIDADA') AND total_neto_pagar > 0`,
        [empresaId],
      );
      for (const n of nominas || []) {
        const fv = String(n.fecha_pago || n.fecha_fin || hoy).slice(0, 10);
        items.push({
          tipo_origen: 'NOMINA',
          referencia_id: n.id,
          tercero_id: null,
          tercero_nombre: 'Nómina Empleados',
          tercero_documento: 'NOMINA',
          descripcion: `Nómina ${n.anio}-${String(n.mes).padStart(2, '0')} P${n.numero_periodo}`,
          fecha_vencimiento: fv,
          monto_pendiente: Number(n.total_neto_pagar || 0),
          prioridad: clasificar(fv),
        });
      }
    } catch {
      // Sin tabla de nómina
    }

    items.sort((a, b) => a.fecha_vencimiento.localeCompare(b.fecha_vencimiento));

    const totalVencido = Number(
      items.filter((i) => i.prioridad === 'VENCIDO').reduce((s, i) => s + i.monto_pendiente, 0).toFixed(2),
    );
    const totalProximos15d = Number(
      items
        .filter((i) => i.prioridad === 'HOY' || i.prioridad === 'PROXIMO_7D' || i.prioridad === 'PROXIMO_15D')
        .reduce((s, i) => s + i.monto_pendiente, 0)
        .toFixed(2),
    );
    const totalAgenda = Number(items.reduce((s, i) => s + i.monto_pendiente, 0).toFixed(2));

    return {
      fecha_corte: hoy,
      saldo_bancos_disponible: saldoBancosTotal,
      total_vencido: totalVencido,
      total_proximos_15d: totalProximos15d,
      total_agenda: totalAgenda,
      cobertura_liquidez_15d: Number((saldoBancosTotal - (totalVencido + totalProximos15d)).toFixed(2)),
      items,
    };
  }

  // =========================================================================
  // 3. ANTICIPOS A PROVEEDORES (133005) & CRUCE CONTRA CXP
  // =========================================================================

  async listarAnticipos(empresaId: string) {
    return await this.anticipoRepo.find({
      where: { empresa_id: empresaId },
      order: { created_at: 'DESC' },
    });
  }

  async crearAnticipo(empresaId: string, dto: CreateAnticipoProveedorDto, usuario?: any) {
    const tercero = await this.terceroRepo.findOne({ where: { id: dto.tercero_id, empresa_id: empresaId } });
    if (!tercero) throw new NotFoundException('El proveedor indicado no existe.');

    const ctaBanco = await this.pucRepo.findOne({
      where: { id: dto.cuenta_banco_id, empresa_id: empresaId, permite_movimiento: true },
    });
    if (!ctaBanco) throw new BadRequestException('La cuenta bancaria no es auxiliar válida.');

    let ctaAnticipo = dto.cuenta_anticipo_id
      ? await this.pucRepo.findOne({
          where: { id: dto.cuenta_anticipo_id, empresa_id: empresaId, permite_movimiento: true },
        })
      : null;
    if (!ctaAnticipo) {
      ctaAnticipo =
        (await this.pucRepo.findOne({ where: { empresa_id: empresaId, codigo: '133005', permite_movimiento: true } })) ||
        (await this.pucRepo.findOne({ where: { empresa_id: empresaId, codigo: '1330', permite_movimiento: true } }));
    }
    if (!ctaAnticipo) {
      throw new BadRequestException('No existe cuenta PUC auxiliar 133005 (Anticipos a Proveedores) configurada.');
    }

    const conteo = await this.anticipoRepo.count({ where: { empresa_id: empresaId } });
    const numeroAnticipo = `ANT-${String(conteo + 1).padStart(4, '0')}`;

    const asiento = await this.asientosService.create({
      empresa_id: empresaId,
      tipo_comprobante: TipoComprobante.EGR,
      fecha_contable: dto.fecha_anticipo,
      glosa_general: `Anticipo a Proveedor ${numeroAnticipo} - ${tercero.razon_social || tercero.nombre_completo}`,
      origen_sistema: 'TESORERIA',
      origen_documento_tipo: 'ANTICIPO_PROVEEDOR',
      origen_documento_id: `${empresaId}-${numeroAnticipo}`,
      created_by: usuario?.id || usuario?.sub,
      lineas: [
        {
          cuenta_id: ctaAnticipo.id,
          tercero_id: tercero.id,
          debito: Number(dto.monto),
          credito: 0,
          glosa_detalle: `Anticipo entregado ${numeroAnticipo}`,
          documento_referencia: dto.referencia_pago || numeroAnticipo,
        },
        {
          cuenta_id: ctaBanco.id,
          tercero_id: tercero.id,
          debito: 0,
          credito: Number(dto.monto),
          glosa_detalle: `Giro anticipo ${numeroAnticipo}`,
          documento_referencia: dto.referencia_pago || numeroAnticipo,
        },
      ],
    });

    const anticipo = this.anticipoRepo.create({
      empresa_id: empresaId,
      numero_anticipo: numeroAnticipo,
      tercero_id: tercero.id,
      orden_compra_id: dto.orden_compra_id || null,
      cuenta_anticipo_id: ctaAnticipo.id,
      cuenta_banco_id: ctaBanco.id,
      asiento_egreso_id: asiento.id,
      fecha_anticipo: dto.fecha_anticipo,
      monto_original: Number(dto.monto),
      saldo_disponible: Number(dto.monto),
      referencia_pago: dto.referencia_pago || null,
      observaciones: dto.observaciones || null,
      estado: 'DISPONIBLE',
      creado_por_id: usuario?.id || usuario?.sub || null,
    });
    const guardado = await this.anticipoRepo.save(anticipo);

    await this.auditoriaService
      .registrarLog({
        empresa_id: empresaId,
        usuario_id: usuario?.id || usuario?.sub || null,
        usuario_email: usuario?.email || 'sistema@pacyolo.com',
        modulo: 'TESORERIA',
        accion: 'CREAR_ANTICIPO_PROVEEDOR',
        entidad_id: guardado.id,
        ruta: '/api/v1/tesoreria/programador/anticipos',
        datos_nuevos: { numero_anticipo: numeroAnticipo, monto: dto.monto, tercero: tercero.nombre_completo },
      })
      .catch(() => null);

    return guardado;
  }

  async cruzarAnticipoConCxp(empresaId: string, anticipoId: string, dto: CruzarAnticipoCxpDto, usuario?: any) {
    const anticipo = await this.anticipoRepo.findOne({
      where: { id: anticipoId, empresa_id: empresaId },
      relations: { tercero: true },
    });
    if (!anticipo) throw new NotFoundException('Anticipo no encontrado.');
    if (anticipo.estado === 'ANULADO' || Number(anticipo.saldo_disponible) <= 0) {
      throw new BadRequestException('El anticipo no tiene saldo disponible para cruzar.');
    }

    const cxpRepoReal = this.cxpRepo || this.dataSource.getRepository(CuentaPorPagar);
    const cxp = await cxpRepoReal.findOne({
      where: { id: dto.cuenta_por_pagar_id, empresa_id: empresaId },
      relations: { tercero: true },
    });
    if (!cxp) throw new NotFoundException('Factura CxP no encontrada.');
    if (cxp.tercero_id !== anticipo.tercero_id) {
      throw new BadRequestException('El anticipo y la factura CxP deben pertenecer al mismo proveedor.');
    }
    if (cxp.estado === EstadoCuentaPorPagar.ANULADA || Number(cxp.saldo_pendiente) <= 0) {
      throw new BadRequestException('La factura CxP no tiene saldo pendiente por cruzar.');
    }

    const monto = Number(Number(dto.monto_aplicar).toFixed(2));
    if (monto > Number(anticipo.saldo_disponible) + 0.01) {
      throw new BadRequestException('El monto excede el saldo disponible del anticipo.');
    }
    if (monto > Number(cxp.saldo_pendiente) + 0.01) {
      throw new BadRequestException('El monto excede el saldo pendiente de la factura CxP.');
    }

    await this.asientosService.create({
      empresa_id: empresaId,
      tipo_comprobante: TipoComprobante.AJU,
      fecha_contable: dto.fecha_cruce,
      glosa_general: `Cruce Anticipo ${anticipo.numero_anticipo} vs Factura ${cxp.numero_factura_proveedor}`,
      origen_sistema: 'TESORERIA',
      origen_documento_tipo: 'CRUCE_ANTICIPO_CXP',
      origen_documento_id: `CRU-${anticipo.id}-${cxp.id}-${Date.now()}`,
      created_by: usuario?.id || usuario?.sub,
      lineas: [
        {
          cuenta_id: cxp.cuenta_pasivo_id,
          tercero_id: cxp.tercero_id,
          debito: monto,
          credito: 0,
          glosa_detalle: `Aplicación anticipo ${anticipo.numero_anticipo} a Fac ${cxp.numero_factura_proveedor}`,
          documento_referencia: cxp.numero_factura_proveedor,
        },
        {
          cuenta_id: anticipo.cuenta_anticipo_id,
          tercero_id: anticipo.tercero_id,
          debito: 0,
          credito: monto,
          glosa_detalle: `Amortización anticipo ${anticipo.numero_anticipo}`,
          documento_referencia: anticipo.numero_anticipo,
        },
      ],
    });

    const nuevoSaldoAnt = Math.max(0, Number((Number(anticipo.saldo_disponible) - monto).toFixed(2)));
    anticipo.saldo_disponible = nuevoSaldoAnt;
    anticipo.estado = nuevoSaldoAnt === 0 ? 'APLICADO_TOTAL' : 'APLICADO_PARCIAL';
    await this.anticipoRepo.save(anticipo);

    const nuevoSaldoCxp = Math.max(0, Number((Number(cxp.saldo_pendiente) - monto).toFixed(2)));
    cxp.saldo_pendiente = nuevoSaldoCxp;
    cxp.estado =
      nuevoSaldoCxp === 0
        ? EstadoCuentaPorPagar.PAGADA_TOTAL
        : EstadoCuentaPorPagar.PAGADA_PARCIAL;
    await cxpRepoReal.save(cxp);

    await this.auditoriaService
      .registrarLog({
        empresa_id: empresaId,
        usuario_id: usuario?.id || usuario?.sub || null,
        usuario_email: usuario?.email || 'sistema@pacyolo.com',
        modulo: 'TESORERIA',
        accion: 'CRUCE_ANTICIPO_CXP',
        entidad_id: anticipo.id,
        ruta: `/api/v1/tesoreria/programador/anticipos/${anticipoId}/cruzar`,
        datos_nuevos: {
          numero_anticipo: anticipo.numero_anticipo,
          factura: cxp.numero_factura_proveedor,
          monto_aplicado: monto,
          saldo_cxp_restante: nuevoSaldoCxp,
        },
      })
      .catch(() => null);

    return { anticipo, cuenta_por_pagar: cxp };
  }

  // =========================================================================
  // 4. PROGRAMACIONES DE PAGO, APROBACIÓN, EJECUCIÓN EGR & DISPERSIÓN ACH
  // =========================================================================

  async listarProgramaciones(empresaId: string) {
    return await this.progRepo.find({
      where: { empresa_id: empresaId },
      order: { created_at: 'DESC' },
    });
  }

  async crearProgramacion(empresaId: string, dto: CreateProgramacionPagoDto, usuario?: any) {
    if (!dto.lineas || dto.lineas.length === 0) {
      throw new BadRequestException('La programación debe contener al menos una obligación a pagar.');
    }

    const ctaBanco = await this.pucRepo.findOne({
      where: { id: dto.cuenta_banco_id, empresa_id: empresaId, permite_movimiento: true },
    });
    if (!ctaBanco) {
      throw new BadRequestException('La cuenta bancaria de desembolso no es auxiliar válida.');
    }

    const conteo = await this.progRepo.count({ where: { empresa_id: empresaId } });
    const codigoProg = `PP-${String(conteo + 1).padStart(4, '0')}`;

    let totalBruto = 0;
    let totalDesc = 0;
    let totalNeto = 0;

    const detalles = dto.lineas.map((lin) => {
      const montoBruto = Number(Number(lin.monto_programado).toFixed(2));
      const descuento = Number(Number(lin.descuento_pronto_pago || 0).toFixed(2));
      if (descuento >= montoBruto) {
        throw new BadRequestException(
          `El descuento por pronto pago en '${lin.descripcion}' no puede ser igual o mayor al monto.`,
        );
      }
      const neto = Number((montoBruto - descuento).toFixed(2));
      totalBruto = Number((totalBruto + montoBruto).toFixed(2));
      totalDesc = Number((totalDesc + descuento).toFixed(2));
      totalNeto = Number((totalNeto + neto).toFixed(2));

      return this.progDetalleRepo.create({
        tipo_origen: lin.tipo_origen,
        referencia_id: lin.referencia_id || null,
        tercero_id: lin.tercero_id || null,
        descripcion: lin.descripcion,
        fecha_vencimiento: lin.fecha_vencimiento || null,
        monto_programado: montoBruto,
        descuento_pronto_pago: descuento,
        monto_neto_girar: neto,
        cuenta_gasto_o_pasivo_id: lin.cuenta_gasto_o_pasivo_id || null,
        estado: 'PENDIENTE',
      });
    });

    const prog = this.progRepo.create({
      empresa_id: empresaId,
      codigo_programacion: codigoProg,
      fecha_programada: dto.fecha_programada,
      cuenta_banco_id: dto.cuenta_banco_id,
      metodo_pago: dto.metodo_pago || 'TRANSFERENCIA',
      total_bruto: totalBruto,
      total_descuento_pronto_pago: totalDesc,
      total_neto: totalNeto,
      estado: dto.enviar_a_aprobacion ? 'PENDIENTE_APROBACION' : 'BORRADOR',
      observaciones: dto.observaciones || null,
      creado_por_id: usuario?.id || usuario?.sub || null,
      detalles,
    });

    return await this.progRepo.save(prog);
  }

  async enviarAAprobacion(empresaId: string, id: string) {
    const prog = await this.progRepo.findOne({ where: { id, empresa_id: empresaId } });
    if (!prog) throw new NotFoundException('Programación de pago no encontrada.');
    if (prog.estado !== 'BORRADOR') {
      throw new BadRequestException('Solo programaciones en BORRADOR pueden enviarse a aprobación.');
    }
    prog.estado = 'PENDIENTE_APROBACION';
    return await this.progRepo.save(prog);
  }

  async aprobarProgramacion(empresaId: string, id: string, usuario?: any) {
    const prog = await this.progRepo.findOne({ where: { id, empresa_id: empresaId } });
    if (!prog) throw new NotFoundException('Programación de pago no encontrada.');
    if (prog.estado !== 'BORRADOR' && prog.estado !== 'PENDIENTE_APROBACION') {
      throw new BadRequestException(`No se puede aprobar una programación en estado ${prog.estado}.`);
    }

    const rolUsuario = String(usuario?.rol || 'AUXILIAR_CONTABLE').toUpperCase();
    const usuarioId = usuario?.id || usuario?.sub || null;
    const totalNeto = Number(prog.total_neto || 0);

    let reglaAplicable: ReglaAprobacionCompra | null = null;
    if (this.reglaAprobacionRepo?.createQueryBuilder) {
      const reglas = await this.reglaAprobacionRepo
        .createQueryBuilder('r')
        .where('(r.empresa_id = :empresaId OR r.empresa_id IS NULL)', { empresaId })
        .andWhere("r.modulo = 'PROGRAMADOR_PAGOS'")
        .andWhere('r.activo = true')
        .orderBy('r.monto_desde', 'ASC')
        .getMany();

      reglaAplicable =
        reglas.find(
          (r) =>
            totalNeto >= Number(r.monto_desde || 0) &&
            (r.monto_hasta === null || r.monto_hasta === undefined || totalNeto <= Number(r.monto_hasta)),
        ) || null;

      if (reglaAplicable) {
        const nivelActual = JERARQUIA_ROLES[rolUsuario] ?? 0;
        const nivelRequerido = JERARQUIA_ROLES[String(reglaAplicable.rol_aprobador_requerido).toUpperCase()] ?? 2;
        if (nivelActual < nivelRequerido) {
          throw new ForbiddenException(
            `Por regla '${reglaAplicable.nombre}', aprobar este lote ($${totalNeto.toLocaleString('es-CO')}) requiere rol ${reglaAplicable.rol_aprobador_requerido}.`,
          );
        }
        if (
          reglaAplicable.requiere_doble_aprobacion &&
          prog.creado_por_id &&
          usuarioId &&
          prog.creado_por_id === usuarioId
        ) {
          throw new ForbiddenException(
            `Segregación de funciones: la regla '${reglaAplicable.nombre}' impide auto-aprobar la propia programación.`,
          );
        }
      }
    }

    prog.estado = 'APROBADA';
    prog.aprobado_por_id = usuarioId;
    prog.aprobado_at = new Date();
    prog.regla_aprobacion_id = reglaAplicable?.id || null;
    const guardada = await this.progRepo.save(prog);

    await this.auditoriaService
      .registrarLog({
        empresa_id: empresaId,
        usuario_id: usuarioId,
        usuario_email: usuario?.email || 'sistema@pacyolo.com',
        modulo: 'TESORERIA',
        accion: 'APROBAR_PROGRAMACION_PAGO',
        entidad_id: prog.id,
        ruta: `/api/v1/tesoreria/programador/lotes/${id}/aprobar`,
        datos_nuevos: { codigo: prog.codigo_programacion, total_neto: totalNeto },
      })
      .catch(() => null);

    return guardada;
  }

  async rechazarOAnularProgramacion(
    empresaId: string,
    id: string,
    estadoDestino: 'RECHAZADA' | 'ANULADA',
    motivo: string,
    usuario?: any,
  ) {
    const prog = await this.progRepo.findOne({ where: { id, empresa_id: empresaId } });
    if (!prog) throw new NotFoundException('Programación no encontrada.');
    if (prog.estado === 'EJECUTADA') {
      throw new BadRequestException(
        'Por el Pilar 5 (LIFO), una programación ya ejecutada no puede anularse como lote; anula sus egresos EGR individuales.',
      );
    }
    prog.estado = estadoDestino;
    prog.motivo_rechazo_o_anulacion = motivo;
    const guardada = await this.progRepo.save(prog);

    await this.auditoriaService
      .registrarLog({
        empresa_id: empresaId,
        usuario_id: usuario?.id || usuario?.sub || null,
        usuario_email: usuario?.email || 'sistema@pacyolo.com',
        modulo: 'TESORERIA',
        accion: `${estadoDestino}_PROGRAMACION_PAGO`,
        entidad_id: prog.id,
        ruta: `/api/v1/tesoreria/programador/lotes/${id}`,
        datos_nuevos: { codigo: prog.codigo_programacion, motivo },
      })
      .catch(() => null);

    return guardada;
  }

  /**
   * Ejecución masiva de Programación aprobada -> genera EGR por cada obligación + descuento pronto pago 421040
   */
  async ejecutarProgramacion(empresaId: string, id: string, usuario?: any) {
    const prog = await this.progRepo.findOne({ where: { id, empresa_id: empresaId } });
    if (!prog) throw new NotFoundException('Programación no encontrada.');
    if (prog.estado !== 'APROBADA') {
      throw new BadRequestException('La programación debe estar en estado APROBADA para ejecutarse.');
    }

    const ctaDescuento =
      (await this.pucRepo.findOne({ where: { empresa_id: empresaId, codigo: '421040', permite_movimiento: true } })) ||
      (await this.pucRepo.findOne({ where: { empresa_id: empresaId, codigo: '4210', permite_movimiento: true } }));

    const cxpRepoReal = this.cxpRepo || this.dataSource.getRepository(CuentaPorPagar);
    const pagoRepoReal = this.pagoCxpRepo || this.dataSource.getRepository(PagoCxp);

    for (const det of prog.detalles || []) {
      if (det.estado !== 'PENDIENTE') continue;

      const montoBruto = Number(det.monto_programado);
      const descuento = Number(det.descuento_pronto_pago || 0);
      const montoGirar = Number(det.monto_neto_girar);

      if (det.tipo_origen === 'CXP' && det.referencia_id) {
        const cxp = await cxpRepoReal.findOne({
          where: { id: det.referencia_id, empresa_id: empresaId },
          relations: { tercero: true },
        });
        if (!cxp) throw new NotFoundException(`CxP referenciada ${det.referencia_id} no encontrada.`);

        if (descuento > 0) {
          if (!ctaDescuento) {
            throw new BadRequestException(
              'No existe cuenta PUC auxiliar 421040 (Descuentos Comerciales/Pronto Pago) para contabilizar el descuento financiero.',
            );
          }
          if (montoBruto > Number(cxp.saldo_pendiente) + 0.01) {
            throw new BadRequestException(`Saldo insuficiente en factura ${cxp.numero_factura_proveedor}.`);
          }

          const egr = await this.asientosService.create({
            empresa_id: empresaId,
            tipo_comprobante: TipoComprobante.EGR,
            fecha_contable: prog.fecha_programada,
            glosa_general: `Pago Programado ${prog.codigo_programacion} (con Pronto Pago) - Fac ${cxp.numero_factura_proveedor}`,
            origen_sistema: 'CXP',
            origen_documento_tipo: 'COMPROBANTE_EGRESO',
            origen_documento_id: `PP-${prog.id}-${det.id}`,
            created_by: usuario?.id || usuario?.sub,
            lineas: [
              {
                cuenta_id: cxp.cuenta_pasivo_id,
                tercero_id: cxp.tercero_id,
                debito: montoBruto,
                credito: 0,
                glosa_detalle: `Cancelación deuda Fac ${cxp.numero_factura_proveedor}`,
                documento_referencia: cxp.numero_factura_proveedor,
              },
              {
                cuenta_id: ctaDescuento.id,
                tercero_id: cxp.tercero_id,
                debito: 0,
                credito: descuento,
                glosa_detalle: `Descuento pronto pago Fac ${cxp.numero_factura_proveedor}`,
                documento_referencia: cxp.numero_factura_proveedor,
              },
              {
                cuenta_id: prog.cuenta_banco_id,
                tercero_id: cxp.tercero_id,
                debito: 0,
                credito: montoGirar,
                glosa_detalle: `Giro neto ${prog.codigo_programacion}`,
                documento_referencia: prog.codigo_programacion,
              },
            ],
          });

          const nuevoSaldo = Math.max(0, Number((Number(cxp.saldo_pendiente) - montoBruto).toFixed(2)));
          cxp.saldo_pendiente = nuevoSaldo;
          cxp.estado =
            nuevoSaldo === 0
              ? EstadoCuentaPorPagar.PAGADA_TOTAL
              : EstadoCuentaPorPagar.PAGADA_PARCIAL;
          await cxpRepoReal.save(cxp);

          const pagoCxp = pagoRepoReal.create({
            empresa_id: empresaId,
            cuenta_por_pagar_id: cxp.id,
            asiento_id: egr.id,
            cuenta_banco_id: prog.cuenta_banco_id,
            monto_pagado: montoBruto,
            fecha_pago: prog.fecha_programada,
            metodo_pago: (prog.metodo_pago as MetodoPago) || MetodoPago.TRANSFERENCIA,
            referencia_transaccion: `${prog.codigo_programacion}-PP`,
            glosa: `Pago programado con descuento pronto pago ($${descuento.toLocaleString('es-CO')})`,
            estado: 'APLICADO',
            usuario_id: usuario?.id || usuario?.sub || null,
          });
          const pagoGuardado = await pagoRepoReal.save(pagoCxp);
          det.asiento_egr_id = egr.id;
          det.pago_cxp_id = pagoGuardado.id;
        } else if (this.cxpService) {
          const pago = await this.cxpService.registrarPago({
            empresa_id: empresaId,
            cuenta_por_pagar_id: cxp.id,
            cuenta_banco_id: prog.cuenta_banco_id,
            monto_pago: montoBruto,
            fecha_pago: prog.fecha_programada,
            metodo_pago: (prog.metodo_pago as MetodoPago) || MetodoPago.TRANSFERENCIA,
            referencia_transaccion: `${prog.codigo_programacion}-${cxp.numero_factura_proveedor}`,
            glosa: `Pago ejecutado desde Programador ${prog.codigo_programacion}`,
            usuario_id: usuario?.id || usuario?.sub,
            creado_por: usuario?.email,
          });
          det.asiento_egr_id = pago.asiento_id;
          det.pago_cxp_id = pago.id;
        }
      } else if (det.tipo_origen === 'NOMINA' && det.referencia_id) {
        const ctaSalarios =
          det.cuenta_gasto_o_pasivo_id ||
          (await this.pucRepo.findOne({ where: { empresa_id: empresaId, codigo: '250505', permite_movimiento: true } }))?.id ||
          (await this.pucRepo.findOne({ where: { empresa_id: empresaId, codigo: '2505', permite_movimiento: true } }))?.id;
        if (!ctaSalarios) {
          throw new BadRequestException('No se encontró cuenta PUC auxiliar 250505 (Salarios por Pagar) para ejecutar nómina.');
        }

        const egrNom = await this.asientosService.create({
          empresa_id: empresaId,
          tipo_comprobante: TipoComprobante.EGR,
          fecha_contable: prog.fecha_programada,
          glosa_general: `Pago Nómina desde Programador ${prog.codigo_programacion} - ${det.descripcion}`,
          origen_sistema: 'NOMINA',
          origen_documento_tipo: 'PAGO_NOMINA',
          origen_documento_id: `PAGO-${det.referencia_id}`,
          created_by: usuario?.id || usuario?.sub,
          lineas: [
            {
              cuenta_id: ctaSalarios,
              debito: montoGirar,
              credito: 0,
              glosa_detalle: det.descripcion,
              documento_referencia: prog.codigo_programacion,
            },
            {
              cuenta_id: prog.cuenta_banco_id,
              debito: 0,
              credito: montoGirar,
              glosa_detalle: `Dispersión nómina ${prog.codigo_programacion}`,
              documento_referencia: prog.codigo_programacion,
            },
          ],
        });
        det.asiento_egr_id = egrNom.id;

        await this.dataSource
          .query(
            `UPDATE contabilidad.nom_periodos SET estado = 'PAGADA', asiento_pago_id = $1 WHERE id = $2 AND empresa_id = $3`,
            [egrNom.id, det.referencia_id, empresaId],
          )
          .catch(() => null);
      } else {
        // Compromiso recurrente, tributario o deuda financiera con cuenta de cargo resuelta
        const cuentaCargoId =
          det.cuenta_gasto_o_pasivo_id ||
          (await this.pucRepo.findOne({ where: { empresa_id: empresaId, codigo: '233595', permite_movimiento: true } }))?.id ||
          (await this.pucRepo.findOne({ where: { empresa_id: empresaId, codigo: '220505', permite_movimiento: true } }))?.id;
        if (!cuentaCargoId) {
          throw new BadRequestException(
            `No se definió cuenta contable PUC de pasivo/gasto para '${det.descripcion}'.`,
          );
        }

        const egr = await this.asientosService.create({
          empresa_id: empresaId,
          tipo_comprobante: TipoComprobante.EGR,
          fecha_contable: prog.fecha_programada,
          glosa_general: `Pago Programado ${prog.codigo_programacion} - ${det.descripcion}`,
          origen_sistema: 'TESORERIA',
          origen_documento_tipo: `PAGO_${det.tipo_origen}`,
          origen_documento_id: `PP-${prog.id}-${det.id}`,
          created_by: usuario?.id || usuario?.sub,
          lineas: [
            {
              cuenta_id: cuentaCargoId,
              tercero_id: det.tercero_id || undefined,
              debito: montoGirar,
              credito: 0,
              glosa_detalle: det.descripcion,
              documento_referencia: prog.codigo_programacion,
            },
            {
              cuenta_id: prog.cuenta_banco_id,
              tercero_id: det.tercero_id || undefined,
              debito: 0,
              credito: montoGirar,
              glosa_detalle: `Giro ${prog.codigo_programacion}`,
              documento_referencia: prog.codigo_programacion,
            },
          ],
        });
        det.asiento_egr_id = egr.id;

        if (det.tipo_origen === 'RECURRENTE' && det.referencia_id) {
          const rec = await this.recurrenteRepo.findOne({
            where: { id: det.referencia_id, empresa_id: empresaId },
          });
          if (rec) {
            rec.fecha_proximo_vencimiento = this.avanzarFechaPeriodicidad(
              rec.fecha_proximo_vencimiento,
              rec.periodicidad,
            );
            await this.recurrenteRepo.save(rec);
          }
        }
      }

      det.estado = 'EJECUTADO';
      await this.progDetalleRepo.save(det);
    }

    prog.estado = 'EJECUTADA';
    prog.ejecutado_por_id = usuario?.id || usuario?.sub || null;
    prog.ejecutado_at = new Date();
    const ejecutada = await this.progRepo.save(prog);

    await this.auditoriaService
      .registrarLog({
        empresa_id: empresaId,
        usuario_id: usuario?.id || usuario?.sub || null,
        usuario_email: usuario?.email || 'sistema@pacyolo.com',
        modulo: 'TESORERIA',
        accion: 'EJECUTAR_PROGRAMACION_PAGO',
        entidad_id: prog.id,
        ruta: `/api/v1/tesoreria/programador/lotes/${id}/ejecutar`,
        datos_nuevos: {
          codigo: prog.codigo_programacion,
          total_neto: prog.total_neto,
          cantidad_pagos: prog.detalles?.length || 0,
        },
      })
      .catch(() => null);

    return ejecutada;
  }

  /**
   * Genera archivo plano ACH bancario para dispersión de pagos a proveedores
   */
  async generarArchivoAch(empresaId: string, id: string) {
    const prog = await this.progRepo.findOne({ where: { id, empresa_id: empresaId } });
    if (!prog) throw new NotFoundException('Programación de pago no encontrada.');

    const header = 'TipoDoc,NumeroDoc,Beneficiario,Banco,TipoCuenta,NumeroCuenta,ValorNeto,Referencia,Descripcion';
    const rows = (prog.detalles || []).map((d) => {
      const t = d.tercero;
      const nombre = (t?.razon_social || t?.nombre_completo || 'BENEFICIARIO').replace(/"/g, '""');
      const banco = (t?.banco_nombre || 'SIN_BANCO').replace(/"/g, '""');
      const tipoCta = t?.tipo_cuenta_bancaria || 'AHORROS';
      const numCta = t?.numero_cuenta_bancaria || '0000000000';
      return `${t?.tipo_identificacion || 'NIT'},${t?.numero_identificacion || ''},"${nombre}","${banco}",${tipoCta},${numCta},${Number(d.monto_neto_girar).toFixed(2)},${prog.codigo_programacion},"${d.descripcion.replace(/"/g, '""')}"`;
    });

    return {
      codigo_programacion: prog.codigo_programacion,
      nombre_archivo: `Dispersion_ACH_${prog.codigo_programacion}_${prog.fecha_programada}.csv`,
      total_neto: Number(prog.total_neto),
      cantidad_registros: prog.detalles?.length || 0,
      contenido_csv: [header, ...rows].join('\n'),
    };
  }

  // =========================================================================
  // 5. FLUJO DE CAJA PROYECTADO 360° (CXC VS PASIVOS) + FLUJO DIARIO REAL
  // =========================================================================

  async obtenerFlujoCajaProyectado360(empresaId: string, fechaInicio?: string, fechaFin?: string) {
    const hoy = new Date().toISOString().slice(0, 10);
    const ini = fechaInicio || `${hoy.slice(0, 7)}-01`;
    const fin = fechaFin || hoy;

    const agenda = await this.obtenerAgendaPagos(empresaId);
    const saldoInicial = Number(agenda.saldo_bancos_disponible || 0);

    type BucketKey = 'VENCIDO_HOY' | 'DIAS_1_7' | 'DIAS_8_15' | 'DIAS_16_30' | 'MAYOR_30';
    const labels: Record<BucketKey, string> = {
      VENCIDO_HOY: 'Vencido / Hoy',
      DIAS_1_7: '1 a 7 Días',
      DIAS_8_15: '8 a 15 Días',
      DIAS_16_30: '16 a 30 Días',
      MAYOR_30: 'Más de 30 Días',
    };

    const crearFila = (k: BucketKey) => ({
      horizonte: k,
      etiqueta: labels[k],
      entradas_cxc: 0,
      salidas_cxp: 0,
      salidas_nomina: 0,
      salidas_impuestos: 0,
      salidas_recurrentes: 0,
      salidas_creditos: 0,
      total_salidas: 0,
      flujo_neto: 0,
      saldo_proyectado_acumulado: saldoInicial,
    });

    const mapa: Record<BucketKey, ReturnType<typeof crearFila>> = {
      VENCIDO_HOY: crearFila('VENCIDO_HOY'),
      DIAS_1_7: crearFila('DIAS_1_7'),
      DIAS_8_15: crearFila('DIAS_8_15'),
      DIAS_16_30: crearFila('DIAS_16_30'),
      MAYOR_30: crearFila('MAYOR_30'),
    };

    const bucketPorFecha = (fv: string): BucketKey => {
      if (fv <= hoy) return 'VENCIDO_HOY';
      const diff = Math.floor((new Date(fv).getTime() - new Date(hoy).getTime()) / (1000 * 60 * 60 * 24));
      if (diff <= 7) return 'DIAS_1_7';
      if (diff <= 15) return 'DIAS_8_15';
      if (diff <= 30) return 'DIAS_16_30';
      return 'MAYOR_30';
    };

    // Entradas proyectadas desde CxC
    try {
      const cxcRows: Array<{ fecha_vencimiento: string; saldo_pendiente: string }> = await this.dataSource.query(
        `SELECT fecha_vencimiento, saldo_pendiente
         FROM contabilidad.cont_cuentas_por_cobrar
         WHERE empresa_id = $1 AND estado IN ('PENDIENTE', 'COBRADA_PARCIAL') AND saldo_pendiente > 0`,
        [empresaId],
      );
      for (const r of cxcRows || []) {
        const k = bucketPorFecha(String(r.fecha_vencimiento || hoy).slice(0, 10));
        mapa[k].entradas_cxc = Number((mapa[k].entradas_cxc + Number(r.saldo_pendiente || 0)).toFixed(2));
      }
    } catch {
      // ignore if empty
    }

    // Salidas proyectadas desde Agenda Unificada
    for (const it of agenda.items || []) {
      const k = bucketPorFecha(String(it.fecha_vencimiento || hoy).slice(0, 10));
      const m = Number(it.monto_pendiente || 0);
      if (it.tipo_origen === 'CXP') mapa[k].salidas_cxp += m;
      else if (it.tipo_origen === 'NOMINA') mapa[k].salidas_nomina += m;
      else if (it.tipo_origen === 'DECLARACION_TRIBUTARIA') mapa[k].salidas_impuestos += m;
      else if (it.tipo_origen === 'RECURRENTE') mapa[k].salidas_recurrentes += m;
      else if (it.tipo_origen === 'OBLIGACION_FINANCIERA') mapa[k].salidas_creditos += m;
    }

    let acum = saldoInicial;
    const orden: BucketKey[] = ['VENCIDO_HOY', 'DIAS_1_7', 'DIAS_8_15', 'DIAS_16_30', 'MAYOR_30'];
    const horizontes = orden.map((k) => {
      const f = mapa[k];
      f.salidas_cxp = Number(f.salidas_cxp.toFixed(2));
      f.salidas_nomina = Number(f.salidas_nomina.toFixed(2));
      f.salidas_impuestos = Number(f.salidas_impuestos.toFixed(2));
      f.salidas_recurrentes = Number(f.salidas_recurrentes.toFixed(2));
      f.salidas_creditos = Number(f.salidas_creditos.toFixed(2));
      f.total_salidas = Number(
        (f.salidas_cxp + f.salidas_nomina + f.salidas_impuestos + f.salidas_recurrentes + f.salidas_creditos).toFixed(2),
      );
      f.flujo_neto = Number((f.entradas_cxc - f.total_salidas).toFixed(2));
      acum = Number((acum + f.flujo_neto).toFixed(2));
      f.saldo_proyectado_acumulado = acum;
      return f;
    });

    // Flujo Diario Real de Efectivo (Cuentas 1105* y 1110*) en el rango
    let flujoDiarioReal: Array<{ fecha: string; entradas: number; salidas: number; neto_dia: number }> = [];
    try {
      const rows: Array<{ fecha: string; entradas: string; salidas: string }> = await this.dataSource.query(
        `SELECT a.fecha_contable::text AS fecha,
                COALESCE(SUM(l.debito), 0) AS entradas,
                COALESCE(SUM(l.credito), 0) AS salidas
         FROM contabilidad.cont_asientos_lineas l
         INNER JOIN contabilidad.cont_asientos a ON a.id = l.asiento_id
         INNER JOIN contabilidad.cont_puc_cuentas p ON p.id = l.cuenta_id
         WHERE a.empresa_id = $1
           AND a.estado = 'CONTABILIZADO'
           AND (p.codigo LIKE '1105%' OR p.codigo LIKE '1110%')
           AND a.fecha_contable >= $2 AND a.fecha_contable <= $3
         GROUP BY a.fecha_contable
         ORDER BY a.fecha_contable ASC`,
        [empresaId, ini, fin],
      );
      flujoDiarioReal = (rows || []).map((r) => {
        const ent = Number(Number(r.entradas || 0).toFixed(2));
        const sal = Number(Number(r.salidas || 0).toFixed(2));
        return { fecha: String(r.fecha).slice(0, 10), entradas: ent, salidas: sal, neto_dia: Number((ent - sal).toFixed(2)) };
      });
    } catch {
      flujoDiarioReal = [];
    }

    return {
      fecha_corte: hoy,
      rango_real: { fecha_inicio: ini, fecha_fin: fin },
      saldo_inicial_bancos_cajas: saldoInicial,
      total_entradas_cxc_proyectadas: Number(horizontes.reduce((s, h) => s + h.entradas_cxc, 0).toFixed(2)),
      total_salidas_proyectadas: Number(horizontes.reduce((s, h) => s + h.total_salidas, 0).toFixed(2)),
      saldo_final_proyectado: acum,
      horizontes,
      flujo_diario_real: flujoDiarioReal,
    };
  }
}
