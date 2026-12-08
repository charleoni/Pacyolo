import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import {
  ObligacionFinanciera,
  ObligacionCuota,
} from './entities/obligacion-financiera.entity.js';
import {
  CreateObligacionFinancieraDto,
  PagarCuotaObligacionDto,
} from './dto/pasivos.dto.js';
import { Tercero } from '../terceros/entities/tercero.entity.js';
import { PucCuenta } from '../puc/entities/puc.entity.js';
import { TipoPasivoObligacion } from '../parametros/entities/tipo-pasivo-obligacion.entity.js';
import { Asiento, AsientoLinea, EstadoAsiento, TipoComprobante } from '../asientos/entities/asiento.entity.js';
import { CuentaPorPagar, EstadoCuentaPorPagar } from '../cxp/entities/cuenta-por-pagar.entity.js';
import { AnticipoProveedor } from '../tesoreria/entities/anticipo-proveedor.entity.js';
import { PagoRecurrente } from '../tesoreria/entities/pago-recurrente.entity.js';
import { AsientosService } from '../asientos/asientos.service.js';
import { AuditoriaService } from '../auditoria/auditoria.service.js';

@Injectable()
export class PasivosService {
  constructor(
    @InjectRepository(ObligacionFinanciera)
    private readonly obligacionRepo: Repository<ObligacionFinanciera>,
    @InjectRepository(ObligacionCuota)
    private readonly cuotaRepo: Repository<ObligacionCuota>,
    @InjectRepository(Tercero)
    private readonly terceroRepo: Repository<Tercero>,
    @InjectRepository(PucCuenta)
    private readonly pucRepo: Repository<PucCuenta>,
    private readonly asientosService: AsientosService,
    private readonly auditoriaService: AuditoriaService,
    private readonly dataSource: DataSource,
    @Optional()
    @InjectRepository(TipoPasivoObligacion)
    private readonly tipoPasivoRepo?: Repository<TipoPasivoObligacion>,
  ) {}

  // =========================================================================
  // 1. CRUD OBLIGACIONES FINANCIERAS / CRÉDITOS / LEASING
  // =========================================================================

  async listarObligaciones(empresaId: string) {
    return await this.obligacionRepo.find({
      where: { empresa_id: empresaId },
      order: { created_at: 'DESC' },
    });
  }

  private async resolverCuentaAux(
    empresaId: string,
    idExplicito: string | undefined,
    codigosFallback: string[],
    etiqueta: string,
  ): Promise<PucCuenta> {
    if (idExplicito) {
      const exact = await this.pucRepo.findOne({
        where: { id: idExplicito, empresa_id: empresaId, permite_movimiento: true },
      });
      if (!exact) throw new BadRequestException(`La cuenta PUC de ${etiqueta} no es auxiliar válida.`);
      return exact;
    }
    for (const cod of codigosFallback) {
      const c = await this.pucRepo.findOne({
        where: { empresa_id: empresaId, codigo: cod, permite_movimiento: true },
      });
      if (c) return c;
    }
    throw new BadRequestException(
      `No se encontró cuenta PUC auxiliar para ${etiqueta} (${codigosFallback.join(' / ')}).`,
    );
  }

  async crearObligacion(empresaId: string, dto: CreateObligacionFinancieraDto, usuario?: any) {
    const tercero = await this.terceroRepo.findOne({ where: { id: dto.tercero_id, empresa_id: empresaId } });
    if (!tercero) throw new NotFoundException('La entidad financiera/acreedor no existe en esta empresa.');

    let tipoPasivo: TipoPasivoObligacion | null = null;
    if (dto.tipo_pasivo_id && this.tipoPasivoRepo) {
      tipoPasivo = await this.tipoPasivoRepo.findOne({ where: { id: dto.tipo_pasivo_id } });
    }

    const ctaPasivo = await this.resolverCuentaAux(
      empresaId,
      dto.cuenta_pasivo_id,
      [tipoPasivo?.cuenta_pasivo_codigo || '', '210510', '2105', '212020'].filter(Boolean),
      'pasivo financiero',
    );
    const ctaInteres = await this.resolverCuentaAux(
      empresaId,
      dto.cuenta_interes_id,
      [tipoPasivo?.cuenta_gasto_o_interes_codigo || '', '530520', '5305'].filter(Boolean),
      'gasto intereses',
    );

    let asientoDesembolsoId: string | null = null;
    if (dto.contabilizar_desembolso) {
      if (!dto.cuenta_banco_desembolso_id) {
        throw new BadRequestException('Debes seleccionar cuenta bancaria para contabilizar el desembolso.');
      }
      const ctaBanco = await this.resolverCuentaAux(
        empresaId,
        dto.cuenta_banco_desembolso_id,
        [],
        'banco desembolso',
      );
      const asiento = await this.asientosService.create({
        empresa_id: empresaId,
        tipo_comprobante: TipoComprobante.ING,
        fecha_contable: dto.fecha_desembolso,
        glosa_general: `Desembolso Obligación Financiera - ${dto.nombre_credito}`,
        origen_sistema: 'PASIVOS',
        origen_documento_tipo: 'DESEMBOLSO_CREDITO',
        origen_documento_id: `DES-${empresaId}-${Date.now()}`,
        created_by: usuario?.id || usuario?.sub,
        lineas: [
          {
            cuenta_id: ctaBanco.id,
            tercero_id: tercero.id,
            debito: Number(dto.monto_capital_inicial),
            credito: 0,
            glosa_detalle: `Ingreso crédito ${dto.nombre_credito}`,
          },
          {
            cuenta_id: ctaPasivo.id,
            tercero_id: tercero.id,
            debito: 0,
            credito: Number(dto.monto_capital_inicial),
            glosa_detalle: `Obligación financiera ${dto.nombre_credito}`,
          },
        ],
      });
      asientoDesembolsoId = asiento.id;
    }

    const conteo = await this.obligacionRepo.count({ where: { empresa_id: empresaId } });
    const prefijo = tipoPasivo?.prefijo_documento || 'OBL';
    const numeroObligacion = `${prefijo}-${String(conteo + 1).padStart(4, '0')}`;

    // Tabla de amortización método francés (cuota fija o capital uniforme si tasa=0)
    const P = Number(dto.monto_capital_inicial);
    const i = Number(dto.tasa_interes_mensual) / 100;
    const n = Number(dto.plazo_meses);
    const cuotaFija = i > 0 ? (P * i) / (1 - Math.pow(1 + i, -n)) : P / n;

    let saldo = P;
    const cuotas: ObligacionCuota[] = [];
    for (let k = 1; k <= n; k++) {
      const fVenc = new Date(`${dto.fecha_desembolso}T12:00:00Z`);
      fVenc.setUTCMonth(fVenc.getUTCMonth() + k);

      const interes = Number((saldo * i).toFixed(2));
      let capital = Number((cuotaFija - interes).toFixed(2));
      if (k === n || capital > saldo) {
        capital = Number(saldo.toFixed(2));
      }
      const valorCuota = Number((capital + interes).toFixed(2));
      saldo = Math.max(0, Number((saldo - capital).toFixed(2)));

      cuotas.push(
        this.cuotaRepo.create({
          numero_cuota: k,
          fecha_vencimiento: fVenc.toISOString().slice(0, 10),
          valor_capital: capital,
          valor_interes: interes,
          valor_cuota: valorCuota,
          saldo_capital_resultante: saldo,
          estado: 'PENDIENTE',
        }),
      );
    }

    const obligacion = this.obligacionRepo.create({
      empresa_id: empresaId,
      numero_obligacion: numeroObligacion,
      nombre_credito: dto.nombre_credito.trim(),
      tipo_pasivo_id: tipoPasivo?.id || dto.tipo_pasivo_id || null,
      tercero_id: tercero.id,
      cuenta_pasivo_id: ctaPasivo.id,
      cuenta_interes_id: ctaInteres.id,
      monto_capital_inicial: P,
      saldo_capital: P,
      tasa_interes_mensual: Number(dto.tasa_interes_mensual),
      plazo_meses: n,
      fecha_desembolso: dto.fecha_desembolso,
      cuenta_banco_desembolso_id: dto.cuenta_banco_desembolso_id || null,
      asiento_desembolso_id: asientoDesembolsoId,
      estado: 'ACTIVA',
      observaciones: dto.observaciones || null,
      cuotas,
    });
    return await this.obligacionRepo.save(obligacion);
  }

  async pagarCuota(
    empresaId: string,
    obligacionId: string,
    cuotaId: string,
    dto: PagarCuotaObligacionDto,
    usuario?: any,
  ) {
    const obligacion = await this.obligacionRepo.findOne({ where: { id: obligacionId, empresa_id: empresaId } });
    if (!obligacion) throw new NotFoundException('Obligación financiera no encontrada.');
    if (obligacion.estado === 'ANULADA') {
      throw new BadRequestException('No se pueden pagar cuotas de una obligación anulada.');
    }

    const cuota = (obligacion.cuotas || []).find((c) => c.id === cuotaId);
    if (!cuota) throw new NotFoundException('Cuota no encontrada.');
    if (cuota.estado !== 'PENDIENTE') {
      throw new BadRequestException(`La cuota #${cuota.numero_cuota} ya está en estado ${cuota.estado}.`);
    }

    const ctaBanco = await this.resolverCuentaAux(empresaId, dto.cuenta_banco_id, [], 'banco pago cuota');

    const lineas: any[] = [
      {
        cuenta_id: obligacion.cuenta_pasivo_id,
        tercero_id: obligacion.tercero_id,
        debito: Number(cuota.valor_capital),
        credito: 0,
        glosa_detalle: `Abono capital ${obligacion.numero_obligacion} Cuota #${cuota.numero_cuota}`,
        documento_referencia: dto.referencia_pago || obligacion.numero_obligacion,
      },
    ];
    if (Number(cuota.valor_interes) > 0) {
      lineas.push({
        cuenta_id: obligacion.cuenta_interes_id,
        tercero_id: obligacion.tercero_id,
        debito: Number(cuota.valor_interes),
        credito: 0,
        glosa_detalle: `Intereses financieros ${obligacion.numero_obligacion} Cuota #${cuota.numero_cuota}`,
        documento_referencia: dto.referencia_pago || obligacion.numero_obligacion,
      });
    }
    lineas.push({
      cuenta_id: ctaBanco.id,
      tercero_id: obligacion.tercero_id,
      debito: 0,
      credito: Number(cuota.valor_cuota),
      glosa_detalle: `Pago cuota #${cuota.numero_cuota} - ${obligacion.nombre_credito}`,
      documento_referencia: dto.referencia_pago || obligacion.numero_obligacion,
    });

    const egr = await this.asientosService.create({
      empresa_id: empresaId,
      tipo_comprobante: TipoComprobante.EGR,
      fecha_contable: dto.fecha_pago,
      glosa_general: `Pago Cuota #${cuota.numero_cuota} Obligación ${obligacion.numero_obligacion}`,
      origen_sistema: 'PASIVOS',
      origen_documento_tipo: 'PAGO_CUOTA_CREDITO',
      origen_documento_id: `CUO-${cuota.id}`,
      created_by: usuario?.id || usuario?.sub,
      lineas,
    });

    cuota.estado = 'PAGADA';
    cuota.fecha_pago = dto.fecha_pago;
    cuota.asiento_pago_id = egr.id;
    await this.cuotaRepo.save(cuota);

    obligacion.saldo_capital = Math.max(
      0,
      Number((Number(obligacion.saldo_capital) - Number(cuota.valor_capital)).toFixed(2)),
    );
    const quedanPendientes = (obligacion.cuotas || []).some((c) => c.id !== cuota.id && c.estado === 'PENDIENTE');
    if (!quedanPendientes || obligacion.saldo_capital <= 0) {
      obligacion.estado = 'PAGADA';
      obligacion.saldo_capital = 0;
    }
    await this.obligacionRepo.save(obligacion);

    await this.auditoriaService
      .registrarLog({
        empresa_id: empresaId,
        usuario_id: usuario?.id || usuario?.sub || null,
        usuario_email: usuario?.email || 'sistema@pacyolo.com',
        modulo: 'PASIVOS',
        accion: 'PAGAR_CUOTA_OBLIGACION',
        entidad_id: obligacion.id,
        ruta: `/api/v1/pasivos/obligaciones/${obligacionId}/cuotas/${cuotaId}/pagar`,
        datos_nuevos: { cuota: cuota.numero_cuota, valor_cuota: cuota.valor_cuota, egr: egr.numero_comprobante },
      })
      .catch(() => null);

    return await this.obligacionRepo.findOne({ where: { id: obligacion.id } });
  }

  async anularObligacion(empresaId: string, id: string, motivo: string, usuario?: any) {
    const ob = await this.obligacionRepo.findOne({ where: { id, empresa_id: empresaId } });
    if (!ob) throw new NotFoundException('Obligación financiera no encontrada.');
    const pagadas = (ob.cuotas || []).filter((c) => c.estado === 'PAGADA');
    if (pagadas.length > 0) {
      throw new BadRequestException(
        `Por el Pilar 5 LIFO y protección referencial, no se puede anular la obligación '${ob.numero_obligacion}' porque ya tiene ${pagadas.length} cuota(s) pagada(s).`,
      );
    }

    if (ob.asiento_desembolso_id && typeof this.asientosService.anular === 'function') {
      await this.asientosService.anular(ob.asiento_desembolso_id, motivo, usuario?.id || usuario?.sub, true);
    }
    ob.estado = 'ANULADA';
    ob.saldo_capital = 0;
    for (const c of ob.cuotas || []) {
      c.estado = 'ANULADA';
    }
    return await this.obligacionRepo.save(ob);
  }

  // =========================================================================
  // 2. CENTRO INTEGRAL DE PASIVOS: TABLERO UNIFICADO + LIQUIDEZ + CUADRE BALANCE
  // =========================================================================

  async obtenerTableroPasivosUnificado(empresaId: string) {
    const hoy = new Date().toISOString().slice(0, 10);

    // Liquidez Bancos y Caja (1105* + 1110*)
    let liquidezDisponible = 0;
    try {
      const row = await this.dataSource
        .getRepository(AsientoLinea)
        .createQueryBuilder('l')
        .innerJoin(Asiento, 'a', 'a.id = l.asiento_id')
        .innerJoin(PucCuenta, 'p', 'p.id = l.cuenta_id')
        .where('a.empresa_id = :empresaId', { empresaId })
        .andWhere('a.estado = :estado', { estado: EstadoAsiento.CONTABILIZADO })
        .andWhere("(p.codigo LIKE '1105%' OR p.codigo LIKE '1110%')")
        .select('COALESCE(SUM(l.debito - l.credito), 0)', 'saldo')
        .getRawOne();
      liquidezDisponible = Number(Number(row?.saldo || 0).toFixed(2));
    } catch {
      liquidezDisponible = 0;
    }

    const crearBucket = () => ({
      vencido: 0,
      dias_1_7: 0,
      dias_8_15: 0,
      dias_16_30: 0,
      mas_30: 0,
      total: 0,
      conteo: 0,
    });
    const acumular = (b: ReturnType<typeof crearBucket>, fechaVenc: string, monto: number) => {
      if (monto <= 0) return;
      const diff = Math.floor(
        (new Date(fechaVenc).getTime() - new Date(hoy).getTime()) / (1000 * 60 * 60 * 24),
      );
      b.total = Number((b.total + monto).toFixed(2));
      b.conteo += 1;
      if (diff < 0) b.vencido = Number((b.vencido + monto).toFixed(2));
      else if (diff <= 7) b.dias_1_7 = Number((b.dias_1_7 + monto).toFixed(2));
      else if (diff <= 15) b.dias_8_15 = Number((b.dias_8_15 + monto).toFixed(2));
      else if (diff <= 30) b.dias_16_30 = Number((b.dias_16_30 + monto).toFixed(2));
      else b.mas_30 = Number((b.mas_30 + monto).toFixed(2));
    };

    const cxpBucket = crearBucket();
    const nominaBucket = crearBucket();
    const impuestosBucket = crearBucket();
    const financieroBucket = crearBucket();
    const recurrenteBucket = crearBucket();

    // 1) Proveedores CxP
    const cxps = await this.dataSource.getRepository(CuentaPorPagar).find({
      where: {
        empresa_id: empresaId,
        estado: In([EstadoCuentaPorPagar.PENDIENTE, EstadoCuentaPorPagar.PAGADA_PARCIAL]),
      },
    });
    for (const f of cxps) {
      acumular(cxpBucket, f.fecha_vencimiento, Number(f.saldo_pendiente || 0));
    }

    // 2) Nómina causada pendiente de pago
    try {
      const nominas: any[] = await this.dataSource.query(
        `SELECT id, fecha_pago, fecha_fin, total_neto_pagar
         FROM contabilidad.nom_periodos
         WHERE empresa_id = $1 AND estado IN ('CAUSADA', 'LIQUIDADA') AND total_neto_pagar > 0`,
        [empresaId],
      );
      for (const n of nominas || []) {
        acumular(nominaBucket, String(n.fecha_pago || n.fecha_fin || hoy).slice(0, 10), Number(n.total_neto_pagar || 0));
      }
    } catch {
      // Sin periodos de nómina
    }

    // 3) Declaraciones Tributarias pendientes
    try {
      const decls: any[] = await this.dataSource.query(
        `SELECT id, created_at, valor_a_pagar
         FROM contabilidad.trib_declaraciones
         WHERE empresa_id = $1 AND estado NOT IN ('PAGADA', 'ANULADA') AND valor_a_pagar > 0`,
        [empresaId],
      );
      for (const d of decls || []) {
        acumular(impuestosBucket, String(d.created_at || hoy).slice(0, 10), Number(d.valor_a_pagar || 0));
      }
    } catch {
      // Sin declaraciones
    }

    // 4) Cuotas pendientes Obligaciones Financieras
    const obligaciones = await this.obligacionRepo.find({
      where: { empresa_id: empresaId, estado: 'ACTIVA' },
    });
    for (const ob of obligaciones) {
      for (const c of ob.cuotas || []) {
        if (c.estado === 'PENDIENTE') {
          acumular(financieroBucket, c.fecha_vencimiento, Number(c.valor_cuota || 0));
        }
      }
    }

    // 5) Recurrentes activos
    const recurrentes = await this.dataSource.getRepository(PagoRecurrente).find({
      where: { empresa_id: empresaId, activo: true },
    });
    for (const r of recurrentes) {
      acumular(recurrenteBucket, r.fecha_proximo_vencimiento, Number(r.monto_estimado || 0));
    }

    const bloques = [
      { categoria: 'Proveedores y Gastos (CxP 22/23)', ...cxpBucket },
      { categoria: 'Nómina y Obligaciones Laborales (25)', ...nominaBucket },
      { categoria: 'Impuestos y Retenciones DIAN (23/24)', ...impuestosBucket },
      { categoria: 'Obligaciones Financieras y Leasing (21)', ...financieroBucket },
      { categoria: 'Compromisos Recurrentes Proyectados', ...recurrenteBucket },
    ];

    const totalPasivoExigible = Number(
      bloques.reduce((s, b) => s + b.total, 0).toFixed(2),
    );
    const exigibles15Dias = Number(
      bloques.reduce((s, b) => s + b.vencido + b.dias_1_7 + b.dias_8_15, 0).toFixed(2),
    );
    const exigibles30Dias = Number(
      (exigibles15Dias + bloques.reduce((s, b) => s + b.dias_16_30, 0)).toFixed(2),
    );

    return {
      fecha_corte: hoy,
      liquidez_bancos_caja: liquidezDisponible,
      total_pasivos_consolidados: totalPasivoExigible,
      exigible_15_dias: exigibles15Dias,
      exigible_30_dias: exigibles30Dias,
      cobertura_caja_15d: Number((liquidezDisponible - exigibles15Dias).toFixed(2)),
      cobertura_caja_30d: Number((liquidezDisponible - exigibles30Dias).toFixed(2)),
      bloques,
    };
  }

  /**
   * Cuadre Auxiliar de Pasivos vs Balance (Libro Mayor 21 / 22 / 23 / 24 / 25 / 1330)
   */
  async obtenerCuadrePasivosBalance(empresaId: string) {
    const saldoMayor = async (prefijos: string[], naturaleza: 'CREDITO' | 'DEBITO' = 'CREDITO') => {
      const orSql = prefijos.map((_, i) => `p.codigo LIKE :p${i}`).join(' OR ');
      const params: Record<string, string> = {};
      prefijos.forEach((p, i) => {
        params[`p${i}`] = `${p}%`;
      });
      const row = await this.dataSource
        .getRepository(AsientoLinea)
        .createQueryBuilder('l')
        .innerJoin(Asiento, 'a', 'a.id = l.asiento_id')
        .innerJoin(PucCuenta, 'p', 'p.id = l.cuenta_id')
        .where('a.empresa_id = :empresaId', { empresaId })
        .andWhere('a.estado = :estado', { estado: EstadoAsiento.CONTABILIZADO })
        .andWhere(`(${orSql})`, params)
        .select('COALESCE(SUM(l.debito), 0)', 'deb')
        .addSelect('COALESCE(SUM(l.credito), 0)', 'cred')
        .getRawOne();
      const deb = Number(row?.deb || 0);
      const cred = Number(row?.cred || 0);
      return Number((naturaleza === 'CREDITO' ? cred - deb : deb - cred).toFixed(2));
    };

    const [
      mayorCxp,
      mayorFinanciero,
      mayorTributario,
      mayorNomina,
      mayorAnticipos,
    ] = await Promise.all([
      saldoMayor(['2205', '2335'], 'CREDITO'),
      saldoMayor(['2105', '2120'], 'CREDITO'),
      saldoMayor(['2365', '2367', '2368', '2404', '2408'], 'CREDITO'),
      saldoMayor(['2505', '2370', '2380'], 'CREDITO'),
      saldoMayor(['1330'], 'DEBITO'),
    ]);

    const cxpAbiertas = await this.dataSource.getRepository(CuentaPorPagar).find({
      where: {
        empresa_id: empresaId,
        estado: In([EstadoCuentaPorPagar.PENDIENTE, EstadoCuentaPorPagar.PAGADA_PARCIAL]),
      },
    });
    const auxCxp = Number(cxpAbiertas.reduce((s, f) => s + Number(f.saldo_pendiente || 0), 0).toFixed(2));

    const obsActivas = await this.obligacionRepo.find({
      where: { empresa_id: empresaId, estado: 'ACTIVA' },
    });
    const auxFinanciero = Number(obsActivas.reduce((s, o) => s + Number(o.saldo_capital || 0), 0).toFixed(2));

    const antDisp = await this.dataSource.getRepository(AnticipoProveedor).find({
      where: { empresa_id: empresaId, estado: In(['DISPONIBLE', 'APLICADO_PARCIAL']) },
    });
    const auxAnticipos = Number(antDisp.reduce((s, a) => s + Number(a.saldo_disponible || 0), 0).toFixed(2));

    let auxTrib = 0;
    try {
      const decls: any[] = await this.dataSource.query(
        `SELECT COALESCE(SUM(valor_a_pagar), 0) AS total FROM contabilidad.trib_declaraciones WHERE empresa_id = $1 AND estado NOT IN ('PAGADA', 'ANULADA')`,
        [empresaId],
      );
      auxTrib = Number(Number(decls?.[0]?.total || 0).toFixed(2));
    } catch {
      auxTrib = 0;
    }

    let auxNom = 0;
    try {
      const noms: any[] = await this.dataSource.query(
        `SELECT COALESCE(SUM(total_neto_pagar), 0) AS total FROM contabilidad.nom_periodos WHERE empresa_id = $1 AND estado IN ('CAUSADA', 'LIQUIDADA')`,
        [empresaId],
      );
      auxNom = Number(Number(noms?.[0]?.total || 0).toFixed(2));
    } catch {
      auxNom = 0;
    }

    const fila = (grupo: string, cuentas: string, mayor: number, auxiliar: number) => {
      const diferencia = Number((mayor - auxiliar).toFixed(2));
      return {
        grupo,
        cuentas,
        saldo_mayor_balance: mayor,
        saldo_modulo_auxiliar: auxiliar,
        diferencia,
        estado: Math.abs(diferencia) <= 100 ? 'CUADRADO' : 'CON_DIFERENCIA',
      };
    };

    const filas = [
      fila('Proveedores & Costos por Pagar', '2205 / 2335', mayorCxp, auxCxp),
      fila('Obligaciones Financieras & Leasing', '2105 / 2120', mayorFinanciero, auxFinanciero),
      fila('Impuestos & Retenciones por Pagar', '2365-2368 / 2404 / 2408', mayorTributario, auxTrib),
      fila('Nómina & Aportes Laborales por Pagar', '2505 / 2370 / 2380', mayorNomina, auxNom),
      fila('Anticipos Entregados a Proveedores (Activo)', '1330', mayorAnticipos, auxAnticipos),
    ];

    return {
      total_grupos: filas.length,
      cuadrados: filas.filter((f) => f.estado === 'CUADRADO').length,
      con_diferencia: filas.filter((f) => f.estado === 'CON_DIFERENCIA').length,
      filas,
    };
  }
}
