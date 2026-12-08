import { Injectable, BadRequestException, NotFoundException, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Like, Not } from 'typeorm';
import {
  DeclaracionTributaria,
  EstadoDeclaracionTributaria,
  TipoDeclaracionTributaria,
  GrupoActividadRst,
  TarifaRst,
} from './entities/tributario.entity.js';
import { NominaParametroAnual } from '../nomina/entities/nomina-maestros.entity.js';
import {
  Asiento,
  AsientoLinea,
  EstadoAsiento,
  TipoComprobante,
} from '../asientos/entities/asiento.entity.js';
import { PucCuenta } from '../puc/entities/puc.entity.js';
import { AsientosService } from '../asientos/asientos.service.js';
import { AuditoriaService } from '../auditoria/auditoria.service.js';
import { PeriodosService } from '../cierres/periodos.service.js';
import {
  LiquidarIva300Dto,
  LiquidarRetefuente350Dto,
  LiquidarIcaDto,
  LiquidarRenta110Dto,
  PagarDeclaracionDto,
  UpsertTarifaRstDto,
  LiquidarRst2593Dto,
} from './dto/tributario.dto.js';

const TARIFAS_RST_ESTANDAR: Array<{
  codigo: string;
  grupo_actividad: GrupoActividadRst;
  descripcion: string;
  uvt_desde: number;
  uvt_hasta: number;
  tarifa_consolidada_pct: number;
}> = [
  { codigo: 'RST-G1-T1', grupo_actividad: GrupoActividadRst.GRUPO_1_TIENDAS_PELUQUERIAS, descripcion: 'Grupo 1: Tiendas pequeñas, minimercados y peluquerías (0 - 6.000 UVT)', uvt_desde: 0, uvt_hasta: 6000, tarifa_consolidada_pct: 1.2 },
  { codigo: 'RST-G1-T2', grupo_actividad: GrupoActividadRst.GRUPO_1_TIENDAS_PELUQUERIAS, descripcion: 'Grupo 1: Tiendas pequeñas y peluquerías (6.000 - 15.000 UVT)', uvt_desde: 6000.01, uvt_hasta: 15000, tarifa_consolidada_pct: 2.8 },
  { codigo: 'RST-G1-T3', grupo_actividad: GrupoActividadRst.GRUPO_1_TIENDAS_PELUQUERIAS, descripcion: 'Grupo 1: Tiendas pequeñas y peluquerías (15.000 - 30.000 UVT)', uvt_desde: 15000.01, uvt_hasta: 30000, tarifa_consolidada_pct: 4.4 },
  { codigo: 'RST-G1-T4', grupo_actividad: GrupoActividadRst.GRUPO_1_TIENDAS_PELUQUERIAS, descripcion: 'Grupo 1: Tiendas pequeñas y peluquerías (30.000 - 100.000 UVT)', uvt_desde: 30000.01, uvt_hasta: 100000, tarifa_consolidada_pct: 5.6 },
  { codigo: 'RST-G2-T1', grupo_actividad: GrupoActividadRst.GRUPO_2_COMERCIO_SERVICIOS, descripcion: 'Grupo 2: Comercio al por mayor/menor y servicios técnicos (0 - 6.000 UVT)', uvt_desde: 0, uvt_hasta: 6000, tarifa_consolidada_pct: 1.6 },
  { codigo: 'RST-G2-T2', grupo_actividad: GrupoActividadRst.GRUPO_2_COMERCIO_SERVICIOS, descripcion: 'Grupo 2: Comercio y servicios técnicos (6.000 - 15.000 UVT)', uvt_desde: 6000.01, uvt_hasta: 15000, tarifa_consolidada_pct: 2.0 },
  { codigo: 'RST-G2-T3', grupo_actividad: GrupoActividadRst.GRUPO_2_COMERCIO_SERVICIOS, descripcion: 'Grupo 2: Comercio y servicios técnicos (15.000 - 30.000 UVT)', uvt_desde: 15000.01, uvt_hasta: 30000, tarifa_consolidada_pct: 3.5 },
  { codigo: 'RST-G2-T4', grupo_actividad: GrupoActividadRst.GRUPO_2_COMERCIO_SERVICIOS, descripcion: 'Grupo 2: Comercio y servicios técnicos (30.000 - 100.000 UVT)', uvt_desde: 30000.01, uvt_hasta: 100000, tarifa_consolidada_pct: 4.5 },
  { codigo: 'RST-G3-T1', grupo_actividad: GrupoActividadRst.GRUPO_3_PROFESIONALES, descripcion: 'Grupo 3: Servicios profesionales, consultoría y educación (0 - 6.000 UVT)', uvt_desde: 0, uvt_hasta: 6000, tarifa_consolidada_pct: 5.9 },
  { codigo: 'RST-G3-T2', grupo_actividad: GrupoActividadRst.GRUPO_3_PROFESIONALES, descripcion: 'Grupo 3: Servicios profesionales y consultoría (6.000 - 12.000 UVT)', uvt_desde: 6000.01, uvt_hasta: 12000, tarifa_consolidada_pct: 7.3 },
  { codigo: 'RST-G4-T1', grupo_actividad: GrupoActividadRst.GRUPO_4_COMIDAS_TRANSPORTE, descripcion: 'Grupo 4: Expendio de comidas, bebidas y transporte (0 - 6.000 UVT)', uvt_desde: 0, uvt_hasta: 6000, tarifa_consolidada_pct: 3.1 },
  { codigo: 'RST-G4-T2', grupo_actividad: GrupoActividadRst.GRUPO_4_COMIDAS_TRANSPORTE, descripcion: 'Grupo 4: Expendio de comidas, bebidas y transporte (6.000 - 15.000 UVT)', uvt_desde: 6000.01, uvt_hasta: 15000, tarifa_consolidada_pct: 3.4 },
  { codigo: 'RST-G4-T3', grupo_actividad: GrupoActividadRst.GRUPO_4_COMIDAS_TRANSPORTE, descripcion: 'Grupo 4: Expendio de comidas, bebidas y transporte (15.000 - 30.000 UVT)', uvt_desde: 15000.01, uvt_hasta: 30000, tarifa_consolidada_pct: 4.0 },
  { codigo: 'RST-G4-T4', grupo_actividad: GrupoActividadRst.GRUPO_4_COMIDAS_TRANSPORTE, descripcion: 'Grupo 4: Expendio de comidas, bebidas y transporte (30.000 - 100.000 UVT)', uvt_desde: 30000.01, uvt_hasta: 100000, tarifa_consolidada_pct: 4.5 },
];

@Injectable()
export class DeclaracionesService {
  constructor(
    @InjectRepository(DeclaracionTributaria)
    private readonly declaracionRepo: Repository<DeclaracionTributaria>,
    @InjectRepository(AsientoLinea)
    private readonly lineaRepo: Repository<AsientoLinea>,
    @InjectRepository(PucCuenta)
    private readonly pucRepo: Repository<PucCuenta>,
    private readonly asientosService: AsientosService,
    private readonly auditoriaService: AuditoriaService,
    @Optional()
    private readonly periodosService?: PeriodosService,
    @Optional()
    @InjectRepository(TarifaRst)
    private readonly tarifaRstRepo?: Repository<TarifaRst>,
    @Optional()
    @InjectRepository(NominaParametroAnual)
    private readonly paramAnualRepo?: Repository<NominaParametroAnual>,
  ) {}

  private async validarPeriodoAbierto(empresaId: string, fecha: string): Promise<void> {
    if (this.periodosService?.validarPeriodoAbierto) {
      await this.periodosService.validarPeriodoAbierto(empresaId, fecha);
    }
  }

  private async sumarDesglosePorSubcuentas(
    empresaId: string,
    prefijo: string,
    fechaInicio: string,
    fechaFin: string,
  ): Promise<Array<{ codigo: string; nombre: string; debito: number; credito: number; base: number }>> {
    const qb: any = this.lineaRepo
      .createQueryBuilder('linea')
      .innerJoin(Asiento, 'asiento', 'asiento.id = linea.asiento_id')
      .innerJoin(PucCuenta, 'puc', 'puc.id = linea.cuenta_id')
      .where('asiento.empresa_id = :empresaId', { empresaId })
      .andWhere('asiento.estado = :estado', { estado: EstadoAsiento.CONTABILIZADO })
      .andWhere("(asiento.origen_documento_tipo IS NULL OR asiento.origen_documento_tipo <> 'REVERSION_NIIF')")
      .andWhere('asiento.fecha_contable >= :fechaInicio', { fechaInicio })
      .andWhere('asiento.fecha_contable <= :fechaFin', { fechaFin })
      .andWhere('puc.codigo LIKE :prefijo', { prefijo: `${prefijo}%` })
      .select('puc.codigo', 'codigo')
      .addSelect('puc.nombre', 'nombre')
      .addSelect('COALESCE(SUM(linea.debito), 0)', 'deb')
      .addSelect('COALESCE(SUM(linea.credito), 0)', 'cred')
      .addSelect('COALESCE(SUM(linea.base_impuesto), 0)', 'base')
      .groupBy('puc.codigo')
      .addGroupBy('puc.nombre');

    const rows = typeof qb.getRawMany === 'function' ? await qb.getRawMany() : [];
    return (rows || [])
      .filter((r: any) => r?.codigo)
      .map((r: any) => ({
        codigo: String(r.codigo),
        nombre: String(r.nombre || r.codigo),
        debito: Number(Number(r.deb || 0).toFixed(2)),
        credito: Number(Number(r.cred || 0).toFixed(2)),
        base: Number(Number(r.base || 0).toFixed(2)),
      }));
  }

  private async buscarSaldoFavorIvaAnterior(
    empresaId: string,
    anio: number,
    periodo: number,
    periodicidad: 'BIMESTRAL' | 'CUATRIMESTRAL',
  ): Promise<number> {
    if (!this.declaracionRepo.findOne) return 0;
    const maxPeriodo = periodicidad === 'BIMESTRAL' ? 6 : 3;
    const prevAnio = periodo > 1 ? anio : anio - 1;
    const prevPeriodo = periodo > 1 ? periodo - 1 : maxPeriodo;

    const prev = await this.declaracionRepo.findOne({
      where: {
        empresa_id: empresaId,
        tipo: TipoDeclaracionTributaria.FORMULARIO_300_IVA,
        anio: prevAnio,
        periodo: prevPeriodo,
        estado: Not(EstadoDeclaracionTributaria.ANULADA),
      },
      order: { created_at: 'DESC' },
    });
    return prev && Number(prev.saldo_a_favor) > 0 ? Number(prev.saldo_a_favor) : 0;
  }

  private async buscarCuentaAuxiliar(
    empresaId: string,
    idExplicito: string | undefined,
    codigos: string[],
    prefijo: string,
  ): Promise<PucCuenta | null> {
    if (idExplicito) {
      return await this.pucRepo.findOne({ where: { id: idExplicito, empresa_id: empresaId } });
    }
    for (const cod of codigos) {
      const exacta = await this.pucRepo.findOne({
        where: { empresa_id: empresaId, codigo: cod, permite_movimiento: true },
      });
      if (exacta) return exacta;
    }
    return await this.pucRepo.findOne({
      where: { empresa_id: empresaId, codigo: Like(`${prefijo}%`), permite_movimiento: true },
      order: { codigo: 'ASC' },
    });
  }

  private async sumarMovimientosPorPrefijo(
    empresaId: string,
    prefijo: string,
    fechaInicio: string,
    fechaFin: string,
  ): Promise<{ debito: number; credito: number; base: number }> {
    const row = await this.lineaRepo
      .createQueryBuilder('linea')
      .innerJoin(Asiento, 'asiento', 'asiento.id = linea.asiento_id')
      .innerJoin(PucCuenta, 'puc', 'puc.id = linea.cuenta_id')
      .where('asiento.empresa_id = :empresaId', { empresaId })
      .andWhere('asiento.estado = :estado', { estado: EstadoAsiento.CONTABILIZADO })
      .andWhere("(asiento.origen_documento_tipo IS NULL OR asiento.origen_documento_tipo <> 'REVERSION_NIIF')")
      .andWhere('asiento.fecha_contable >= :fechaInicio', { fechaInicio })
      .andWhere('asiento.fecha_contable <= :fechaFin', { fechaFin })
      .andWhere('puc.codigo LIKE :prefijo', { prefijo: `${prefijo}%` })
      .select('COALESCE(SUM(linea.debito), 0)', 'deb')
      .addSelect('COALESCE(SUM(linea.credito), 0)', 'cred')
      .addSelect('COALESCE(SUM(linea.base_impuesto), 0)', 'base')
      .getRawOne();

    return {
      debito: Number(Number(row?.deb || 0).toFixed(2)),
      credito: Number(Number(row?.cred || 0).toFixed(2)),
      base: Number(Number(row?.base || 0).toFixed(2)),
    };
  }

  async listarDeclaraciones(empresaId: string): Promise<DeclaracionTributaria[]> {
    return await this.declaracionRepo.find({
      where: { empresa_id: empresaId },
      order: { anio: 'DESC', created_at: 'DESC' },
    });
  }

  /**
   * 1. Formulario 300 — Liquidación de IVA (Bimestral / Cuatrimestral) y Cruce Contable 2408
   */
  async liquidarIva300(dto: LiquidarIva300Dto, usuario?: any) {
    const mesesPorPeriodo = dto.periodicidad === 'BIMESTRAL' ? 2 : 4;
    const mesInicio = (dto.periodo - 1) * mesesPorPeriodo + 1;
    const mesFin = Math.min(12, mesInicio + mesesPorPeriodo - 1);
    const ultimoDia = new Date(dto.anio, mesFin, 0).getDate();

    const fechaInicio = `${dto.anio}-${String(mesInicio).padStart(2, '0')}-01`;
    const fechaFin = `${dto.anio}-${String(mesFin).padStart(2, '0')}-${String(ultimoDia).padStart(2, '0')}`;

    if (dto.contabilizar_cruce) {
      await this.validarPeriodoAbierto(dto.empresa_id, dto.fecha_cierre || fechaFin);
    }

    const ingresosGravados = await this.sumarMovimientosPorPrefijo(dto.empresa_id, '41', fechaInicio, fechaFin);
    const devolucionesVentas = await this.sumarMovimientosPorPrefijo(dto.empresa_id, '4175', fechaInicio, fechaFin);
    const movIva2408 = await this.sumarMovimientosPorPrefijo(dto.empresa_id, '2408', fechaInicio, fechaFin);
    const reteIvaFavor = await this.sumarMovimientosPorPrefijo(dto.empresa_id, '135517', fechaInicio, fechaFin);
    const desglose2408 = await this.sumarDesglosePorSubcuentas(dto.empresa_id, '2408', fechaInicio, fechaFin);
    const desgloseIngresos = await this.sumarDesglosePorSubcuentas(dto.empresa_id, '41', fechaInicio, fechaFin);

    const ivaGenerado = movIva2408.credito;
    const ivaDescontable = movIva2408.debito;
    const reteIvaPracticadoPorClientes = Math.max(0, Number((reteIvaFavor.debito - reteIvaFavor.credito).toFixed(2)));
    const saldoFavorAnterior =
      dto.saldo_favor_anterior !== undefined
        ? Number(dto.saldo_favor_anterior)
        : await this.buscarSaldoFavorIvaAnterior(dto.empresa_id, dto.anio, dto.periodo, dto.periodicidad);

    const saldoNeto = Number(
      (ivaGenerado - ivaDescontable - reteIvaPracticadoPorClientes - saldoFavorAnterior).toFixed(2),
    );

    const valorAPagar = saldoNeto > 0 ? saldoNeto : 0;
    const saldoAFavor = saldoNeto < 0 ? Math.abs(saldoNeto) : 0;

    const datosLiquidacion = {
      periodicidad: dto.periodicidad,
      fecha_inicio: fechaInicio,
      fecha_fin: fechaFin,
      detalle_subcuentas_2408: desglose2408,
      detalle_ingresos_41: desgloseIngresos,
      renglones: {
        ingresos_brutos_operacionales: Number((ingresosGravados.credito - ingresosGravados.debito).toFixed(2)),
        devoluciones_en_ventas_4175: Number((devolucionesVentas.debito - devolucionesVentas.credito).toFixed(2)),
        base_gravable_iva_generado: Number(
          desglose2408.filter((s) => s.credito > 0).reduce((a, s) => a + s.base, 0).toFixed(2),
        ),
        base_iva_descontable: Number(
          desglose2408.filter((s) => s.debito > 0).reduce((a, s) => a + s.base, 0).toFixed(2),
        ),
        iva_generado_2408_credito: ivaGenerado,
        iva_descontable_2408_debito: ivaDescontable,
        reteiva_a_favor_135517: reteIvaPracticadoPorClientes,
        saldo_a_favor_periodo_anterior: saldoFavorAnterior,
        saldo_a_pagar_f300: valorAPagar,
        saldo_a_favor_f300: saldoAFavor,
      },
    };

    let asientoCruceId: string | null = null;
    if (dto.contabilizar_cruce && (ivaGenerado > 0 || ivaDescontable > 0)) {
      const cta2408 = await this.buscarCuentaAuxiliar(dto.empresa_id, undefined, ['240805', '240810', '2408'], '2408');
      const ctaPagar = await this.buscarCuentaAuxiliar(
        dto.empresa_id,
        dto.cuenta_iva_por_pagar_id,
        ['240898', '2408'],
        '2408',
      );
      const ctaFavor = await this.buscarCuentaAuxiliar(
        dto.empresa_id,
        dto.cuenta_saldo_favor_id,
        ['135520', '1355'],
        '1355',
      );

      if (!cta2408 || !ctaPagar || !ctaFavor) {
        throw new BadRequestException(
          'Faltan cuentas PUC de IVA (2408) o Saldo a Favor (1355) para contabilizar el cruce.',
        );
      }

      const neto2408 = Number((ivaGenerado - ivaDescontable).toFixed(2));
      if (Math.abs(neto2408) >= 0.01) {
        const lineas: any[] = [];
        if (neto2408 > 0) {
          lineas.push({
            cuenta_id: cta2408.id,
            debito: neto2408,
            credito: 0,
            glosa_detalle: `Cierre IVA neto período ${dto.anio}-P${dto.periodo}`,
          });
          lineas.push({
            cuenta_id: ctaPagar.id,
            debito: 0,
            credito: neto2408,
            glosa_detalle: `IVA por pagar Formulario 300 ${dto.anio}-P${dto.periodo}`,
          });
        } else {
          const montoFavor = Math.abs(neto2408);
          lineas.push({
            cuenta_id: ctaFavor.id,
            debito: montoFavor,
            credito: 0,
            glosa_detalle: `Saldo a favor IVA Formulario 300 ${dto.anio}-P${dto.periodo}`,
          });
          lineas.push({
            cuenta_id: cta2408.id,
            debito: 0,
            credito: montoFavor,
            glosa_detalle: `Cancelación IVA descontable en exceso ${dto.anio}-P${dto.periodo}`,
          });
        }

        const asiento = await this.asientosService.create({
          empresa_id: dto.empresa_id,
          tipo_comprobante: TipoComprobante.AJU,
          fecha_contable: dto.fecha_cierre || fechaFin,
          glosa_general: `Liquidación y Cruce IVA Formulario 300 (${dto.anio} P${dto.periodo})`,
          origen_sistema: 'TRIBUTARIO',
          origen_documento_tipo: 'CRUCE_IVA_300',
          origen_documento_id: `F300-${dto.empresa_id}-${dto.anio}-${dto.periodo}`,
          created_by: usuario?.id || usuario?.sub,
          lineas,
        });
        asientoCruceId = asiento.id;
      }
    }

    const declaracion = this.declaracionRepo.create({
      empresa_id: dto.empresa_id,
      tipo: TipoDeclaracionTributaria.FORMULARIO_300_IVA,
      anio: dto.anio,
      periodo: dto.periodo,
      datos_liquidacion: datosLiquidacion,
      valor_a_pagar: valorAPagar,
      saldo_a_favor: saldoAFavor,
      estado: asientoCruceId
        ? EstadoDeclaracionTributaria.CONTABILIZADA
        : EstadoDeclaracionTributaria.BORRADOR,
      asiento_causacion_id: asientoCruceId,
      created_by: usuario?.id || usuario?.sub || null,
    });

    return await this.declaracionRepo.save(declaracion);
  }

  /**
   * 2. Formulario 350 — Retención en la Fuente Mensual + Autorretención Especial Decreto 2201
   */
  async liquidarRetefuente350(dto: LiquidarRetefuente350Dto, usuario?: any) {
    const ultimoDia = new Date(dto.anio, dto.mes, 0).getDate();
    const fechaInicio = `${dto.anio}-${String(dto.mes).padStart(2, '0')}-01`;
    const fechaFin = `${dto.anio}-${String(dto.mes).padStart(2, '0')}-${String(ultimoDia).padStart(2, '0')}`;

    const conceptos = [
      { codigo: '236505', nombre: 'Rentas de Trabajo (Salarios)' },
      { codigo: '236515', nombre: 'Honorarios' },
      { codigo: '236520', nombre: 'Comisiones' },
      { codigo: '236525', nombre: 'Servicios' },
      { codigo: '236530', nombre: 'Arrendamientos' },
      { codigo: '236535', nombre: 'Rendimientos Financieros' },
      { codigo: '236540', nombre: 'Compras' },
      { codigo: '236570', nombre: 'Otras Retenciones y Patrimonio' },
      { codigo: '236575', nombre: 'Autorretenciones Contabilizadas (Dto. 2201)' },
      { codigo: '2367', nombre: 'Retención de IVA (ReteIVA)' },
    ];

    const renglones: any[] = [];
    let totalRetencionesSinAuto = 0;
    let autorretencionContabilizada236575 = 0;

    for (const c of conceptos) {
      const mov = await this.sumarMovimientosPorPrefijo(dto.empresa_id, c.codigo, fechaInicio, fechaFin);
      const neto = Math.max(0, Number((mov.credito - mov.debito).toFixed(2)));
      if (c.codigo === '236575') {
        autorretencionContabilizada236575 = neto;
      } else {
        totalRetencionesSinAuto = Number((totalRetencionesSinAuto + neto).toFixed(2));
      }
      renglones.push({
        codigo_puc: c.codigo,
        concepto: c.nombre,
        base_gravable: mov.base,
        valor_retenido: neto,
      });
    }

    // Cálculo de Autorretención Especial Renta (Decreto 2201) evitando doble conteo con 236575 contabilizada
    const ing41 = await this.sumarMovimientosPorPrefijo(dto.empresa_id, '41', fechaInicio, fechaFin);
    const baseAutorretencion = Math.max(0, Number((ing41.credito - ing41.debito).toFixed(2)));
    const tarifaAuto = Number(dto.tarifa_autorretencion_especial || 0);
    const autorretencionEspecialTeorica = Number(((baseAutorretencion * tarifaAuto) / 100).toFixed(2));
    const aplicarTeorica =
      autorretencionContabilizada236575 <= 0 &&
      dto.incluir_autorretencion_teorica_si_cero !== false &&
      autorretencionEspecialTeorica > 0;
    const autorretencionAplicadaEnTotal =
      autorretencionContabilizada236575 > 0
        ? autorretencionContabilizada236575
        : aplicarTeorica
          ? autorretencionEspecialTeorica
          : 0;

    const totalAPagar = Number((totalRetencionesSinAuto + autorretencionAplicadaEnTotal).toFixed(2));

    const declaracion = this.declaracionRepo.create({
      empresa_id: dto.empresa_id,
      tipo: TipoDeclaracionTributaria.FORMULARIO_350_RETEFUENTE,
      anio: dto.anio,
      periodo: dto.mes,
      datos_liquidacion: {
        fecha_inicio: fechaInicio,
        fecha_fin: fechaFin,
        renglones,
        autorretencion_especial_decreto_2201: {
          base_ingresos_41: baseAutorretencion,
          tarifa_porcentaje: tarifaAuto,
          contabilizada_236575: autorretencionContabilizada236575,
          valor_calculado: autorretencionEspecialTeorica,
          valor_aplicado_en_total: autorretencionAplicadaEnTotal,
          origen:
            autorretencionContabilizada236575 > 0
              ? 'CONTABILIDAD_236575'
              : aplicarTeorica
                ? 'CALCULO_TEORICO_SIN_REGISTRO_236575'
                : 'CERO',
        },
        total_declaracion_350: totalAPagar,
      },
      valor_a_pagar: totalAPagar,
      saldo_a_favor: 0,
      estado: EstadoDeclaracionTributaria.BORRADOR,
      created_by: usuario?.id || usuario?.sub || null,
    });

    return await this.declaracionRepo.save(declaracion);
  }

  /**
   * 3. Declaración Territorial de ICA o ReteICA por Municipio DANE
   */
  async liquidarIcaOReteIca(dto: LiquidarIcaDto, usuario?: any) {
    const ultimoDia = new Date(dto.anio, dto.periodo, 0).getDate();
    const fechaInicio = `${dto.anio}-${String(dto.periodo).padStart(2, '0')}-01`;
    const fechaFin = `${dto.anio}-${String(dto.periodo).padStart(2, '0')}-${String(ultimoDia).padStart(2, '0')}`;

    let baseGravable = 0;
    let valorLiquidado = 0;

    if (dto.tipo === 'ICA') {
      const ing41 = await this.sumarMovimientosPorPrefijo(dto.empresa_id, '41', fechaInicio, fechaFin);
      baseGravable = Math.max(0, Number((ing41.credito - ing41.debito).toFixed(2)));
      valorLiquidado = Number(((baseGravable * dto.tarifa_por_mil) / 1000).toFixed(2));
    } else {
      const rete2368 = await this.sumarMovimientosPorPrefijo(dto.empresa_id, '2368', fechaInicio, fechaFin);
      baseGravable = rete2368.base;
      valorLiquidado = Math.max(0, Number((rete2368.credito - rete2368.debito).toFixed(2)));
    }

    const declaracion = this.declaracionRepo.create({
      empresa_id: dto.empresa_id,
      tipo:
        dto.tipo === 'ICA'
          ? TipoDeclaracionTributaria.ICA_TERRITORIAL
          : TipoDeclaracionTributaria.RETEICA,
      anio: dto.anio,
      periodo: dto.periodo,
      municipio_dane: dto.municipio_dane,
      datos_liquidacion: {
        fecha_inicio: fechaInicio,
        fecha_fin: fechaFin,
        municipio_dane: dto.municipio_dane,
        tarifa_por_mil: dto.tarifa_por_mil,
        base_gravable: baseGravable,
        impuesto_liquidado: valorLiquidado,
      },
      valor_a_pagar: valorLiquidado,
      saldo_a_favor: 0,
      estado: EstadoDeclaracionTributaria.BORRADOR,
      created_by: usuario?.id || usuario?.sub || null,
    });

    return await this.declaracionRepo.save(declaracion);
  }

  /**
   * 4. Provisión Impuesto de Renta (Formulario 110) & Tasa Mínima de Tributación (TTD 15% - Ley 2277)
   */
  async liquidarProvisionRenta110(dto: LiquidarRenta110Dto, usuario?: any) {
    const fechaInicio = `${dto.anio}-01-01`;
    const fechaFin = `${dto.anio}-12-31`;

    if (dto.contabilizar_provision) {
      await this.validarPeriodoAbierto(dto.empresa_id, dto.fecha_provision || fechaFin);
    }

    const ing = await this.sumarMovimientosPorPrefijo(dto.empresa_id, '4', fechaInicio, fechaFin);
    const gas = await this.sumarMovimientosPorPrefijo(dto.empresa_id, '5', fechaInicio, fechaFin);
    const cos6 = await this.sumarMovimientosPorPrefijo(dto.empresa_id, '6', fechaInicio, fechaFin);
    const cos7 = await this.sumarMovimientosPorPrefijo(dto.empresa_id, '7', fechaInicio, fechaFin);
    const gmf511595 = await this.sumarMovimientosPorPrefijo(dto.empresa_id, '511595', fechaInicio, fechaFin);

    // Retenciones y anticipos de Renta registrados en 1355 durante el año gravable
    const reteFavor135515 = await this.sumarMovimientosPorPrefijo(dto.empresa_id, '135515', fechaInicio, fechaFin);
    const autoRentaFavor135519 = await this.sumarMovimientosPorPrefijo(dto.empresa_id, '135519', fechaInicio, fechaFin);
    const otrosAnticipos135505 = await this.sumarMovimientosPorPrefijo(dto.empresa_id, '135505', fechaInicio, fechaFin);

    const totalIngresos = Number((ing.credito - ing.debito).toFixed(2));
    const totalGastosCostos = Number(
      (gas.debito - gas.credito + (cos6.debito - cos6.credito) + (cos7.debito - cos7.credito)).toFixed(2),
    );
    const utilidadContable = Number((totalIngresos - totalGastosCostos).toFixed(2));

    // 50% del GMF (4x1000) es no deducible en Renta (Art. 115 E.T.)
    const gmfNoDeducible50 = Number(((gmf511595.debito - gmf511595.credito) * 0.5).toFixed(2));
    const gastosNoDeducibles = Number((Math.max(0, gmfNoDeducible50) + Number(dto.gastos_no_deducibles_adicionales || 0)).toFixed(2));

    const rentaLiquidaGravable = Math.max(0, Number((utilidadContable + gastosNoDeducibles).toFixed(2)));
    const tarifa = Number(dto.tarifa_renta ?? 35);
    const impuestoRentaBasico = Number(((rentaLiquidaGravable * tarifa) / 100).toFixed(2));

    // Tasa de Tributación Depurada (TTD mínima parametrizable, por defecto 15% - Ley 2277 de 2022)
    const ttdMinima = Number(dto.ttd_minima_porcentaje ?? 15);
    let tasaTributacionDepurada = 0;
    let impuestoAdicionalTtd = 0;
    if (utilidadContable > 0) {
      tasaTributacionDepurada = Number(((impuestoRentaBasico / utilidadContable) * 100).toFixed(2));
      if (tasaTributacionDepurada < ttdMinima) {
        const impuestoMinimoTtd = Number(((utilidadContable * ttdMinima) / 100).toFixed(2));
        impuestoAdicionalTtd = Math.max(0, Number((impuestoMinimoTtd - impuestoRentaBasico).toFixed(2)));
      }
    }

    const totalImpuestoRenta = Number((impuestoRentaBasico + impuestoAdicionalTtd).toFixed(2));

    const retencionesRentaFavor = Math.max(
      0,
      Number((reteFavor135515.debito - reteFavor135515.credito).toFixed(2)),
    );
    const autorretencionesRentaFavor = Math.max(
      0,
      Number((autoRentaFavor135519.debito - autoRentaFavor135519.credito).toFixed(2)),
    );
    const anticipoContable135505 = Math.max(
      0,
      Number((otrosAnticipos135505.debito - otrosAnticipos135505.credito).toFixed(2)),
    );
    const anticipoAnioAnterior = Number(dto.anticipo_renta_anio_anterior ?? anticipoContable135505);
    const saldoFavorAnterior = Number(dto.saldo_favor_renta_anterior ?? 0);

    const totalCreditosYRetenciones = Number(
      (retencionesRentaFavor + autorretencionesRentaFavor + anticipoAnioAnterior + saldoFavorAnterior).toFixed(2),
    );
    const saldoNetoPagarF110 = Math.max(0, Number((totalImpuestoRenta - totalCreditosYRetenciones).toFixed(2)));
    const saldoFavorF110 = Math.max(0, Number((totalCreditosYRetenciones - totalImpuestoRenta).toFixed(2)));
    let asientoId: string | null = null;

    if (dto.contabilizar_provision && totalImpuestoRenta > 0) {
      const ctaGasto = await this.buscarCuentaAuxiliar(
        dto.empresa_id,
        dto.cuenta_gasto_renta_id,
        ['540505', '5405'],
        '5405',
      );
      const ctaPasivo = await this.buscarCuentaAuxiliar(
        dto.empresa_id,
        dto.cuenta_pasivo_renta_id,
        ['240405', '2404'],
        '2404',
      );
      if (!ctaGasto || !ctaPasivo) {
        throw new BadRequestException(
          'Faltan cuentas PUC de Provisión Impuesto de Renta (5405 / 2404).',
        );
      }

      const asiento = await this.asientosService.create({
        empresa_id: dto.empresa_id,
        tipo_comprobante: TipoComprobante.AJU,
        fecha_contable: dto.fecha_provision || fechaFin,
        glosa_general: `Provisión Impuesto de Renta F110 Año ${dto.anio} (Tarifa ${tarifa}% + TTD)`,
        origen_sistema: 'TRIBUTARIO',
        origen_documento_tipo: 'PROVISION_RENTA',
        origen_documento_id: `F110-${dto.empresa_id}-${dto.anio}`,
        created_by: usuario?.id || usuario?.sub,
        lineas: [
          {
            cuenta_id: ctaGasto.id,
            debito: totalImpuestoRenta,
            credito: 0,
            glosa_detalle: `Gasto provisión impuesto de renta ${dto.anio}`,
          },
          {
            cuenta_id: ctaPasivo.id,
            debito: 0,
            credito: totalImpuestoRenta,
            glosa_detalle: `Impuesto de renta por pagar ${dto.anio}`,
          },
        ],
      });
      asientoId = asiento.id;
    }

    const declaracion = this.declaracionRepo.create({
      empresa_id: dto.empresa_id,
      tipo: TipoDeclaracionTributaria.PROVISION_RENTA_110,
      anio: dto.anio,
      periodo: 1,
      datos_liquidacion: {
        total_ingresos: totalIngresos,
        total_gastos_costos: totalGastosCostos,
        utilidad_contable: utilidadContable,
        gmf_no_deducible_50: Math.max(0, gmfNoDeducible50),
        gastos_no_deducibles_totales: gastosNoDeducibles,
        renta_liquida_gravable: rentaLiquidaGravable,
        tarifa_renta_porcentaje: tarifa,
        ttd_minima_porcentaje: ttdMinima,
        impuesto_renta_basico: impuestoRentaBasico,
        tasa_tributacion_depurada_ttd_pct: tasaTributacionDepurada,
        alerta_ttd_menor_15: tasaTributacionDepurada < ttdMinima && utilidadContable > 0,
        impuesto_adicional_ttd: impuestoAdicionalTtd,
        total_provision_renta: totalImpuestoRenta,
        retenciones_renta_135515: retencionesRentaFavor,
        autorretenciones_renta_135519: autorretencionesRentaFavor,
        anticipo_renta_anio_anterior: anticipoAnioAnterior,
        saldo_favor_renta_anterior: saldoFavorAnterior,
        total_creditos_y_retenciones: totalCreditosYRetenciones,
        saldo_a_pagar_neto_f110: saldoNetoPagarF110,
        saldo_a_favor_f110: saldoFavorF110,
      },
      valor_a_pagar: saldoNetoPagarF110,
      saldo_a_favor: saldoFavorF110,
      estado: asientoId
        ? EstadoDeclaracionTributaria.CONTABILIZADA
        : EstadoDeclaracionTributaria.BORRADOR,
      asiento_causacion_id: asientoId,
      created_by: usuario?.id || usuario?.sub || null,
    });

    await this.auditoriaService.registrarLog({
      empresa_id: dto.empresa_id,
      usuario_id: usuario?.id || usuario?.sub || null,
      usuario_email: usuario?.email || 'sistema@pacyolo.com',
      metodo_http: 'POST',
      ruta: '/api/v1/tributario/declaraciones/renta-110',
      accion: 'LIQUIDACION_PROVISION_RENTA_110',
      modulo: 'TRIBUTARIO',
      entidad_id: declaracion.id,
      datos_nuevos: {
        anio: dto.anio,
        total_impuesto_renta: totalImpuestoRenta,
        saldo_a_pagar_neto: saldoNetoPagarF110,
      },
    });

    return await this.declaracionRepo.save(declaracion);
  }

  /**
   * 5. Pago Contable de Declaración Tributaria (Comprobante de Egreso EGR)
   */
  async pagarDeclaracion(id: string, dto: PagarDeclaracionDto, usuario?: any): Promise<DeclaracionTributaria> {
    const decl = await this.declaracionRepo.findOne({ where: { id, empresa_id: dto.empresa_id } });
    if (!decl) {
      throw new NotFoundException(`Declaración tributaria ${id} no encontrada.`);
    }
    if (decl.estado === EstadoDeclaracionTributaria.ANULADA) {
      throw new BadRequestException('No se puede registrar pago sobre una declaración anulada.');
    }
    if (decl.estado === EstadoDeclaracionTributaria.PAGADA || decl.asiento_pago_id) {
      throw new BadRequestException('La declaración ya tiene un pago registrado.');
    }
    const valorPagar = Number(decl.valor_a_pagar || 0);
    if (valorPagar <= 0) {
      throw new BadRequestException('Esta declaración tiene valor a pagar en $0 o saldo a favor.');
    }

    await this.validarPeriodoAbierto(dto.empresa_id, dto.fecha_pago);

    const ctaBanco = await this.pucRepo.findOne({
      where: { id: dto.cuenta_banco_id, empresa_id: dto.empresa_id, permite_movimiento: true },
    });
    if (!ctaBanco) {
      throw new BadRequestException('La cuenta bancaria/caja seleccionada no es una auxiliar válida de esta empresa.');
    }

    const codigosPasivoPorTipo: Record<TipoDeclaracionTributaria, { codigos: string[]; prefijo: string }> = {
      [TipoDeclaracionTributaria.FORMULARIO_300_IVA]: { codigos: ['240898', '240801', '2408'], prefijo: '2408' },
      [TipoDeclaracionTributaria.FORMULARIO_350_RETEFUENTE]: { codigos: ['236540', '236525', '2365'], prefijo: '2365' },
      [TipoDeclaracionTributaria.ICA_TERRITORIAL]: { codigos: ['241205', '236805', '511505'], prefijo: '2368' },
      [TipoDeclaracionTributaria.RETEICA]: { codigos: ['236805', '2368'], prefijo: '2368' },
      [TipoDeclaracionTributaria.PROVISION_RENTA_110]: { codigos: ['240405', '2404'], prefijo: '2404' },
      [TipoDeclaracionTributaria.ANTICIPO_RST_2593]: { codigos: ['240405', '249505', '240805'], prefijo: '24' },
    };
    const cfg = codigosPasivoPorTipo[decl.tipo] || { codigos: ['2408'], prefijo: '24' };
    const ctaPasivo = await this.buscarCuentaAuxiliar(
      dto.empresa_id,
      dto.cuenta_pasivo_id,
      cfg.codigos,
      cfg.prefijo,
    );
    if (!ctaPasivo) {
      throw new BadRequestException(
        `No se encontró cuenta PUC de pasivo tributario (${cfg.codigos.join(' / ')}) para registrar el pago.`,
      );
    }

    const asiento = await this.asientosService.create({
      empresa_id: dto.empresa_id,
      tipo_comprobante: TipoComprobante.EGR,
      fecha_contable: dto.fecha_pago,
      glosa_general: `Pago Declaración ${decl.tipo} ${decl.anio}-P${decl.periodo}${dto.referencia_pago ? ' · Ref: ' + dto.referencia_pago : ''}`,
      origen_sistema: 'TRIBUTARIO',
      origen_documento_tipo: 'PAGO_DECLARACION',
      origen_documento_id: `PAG-${decl.id}`,
      created_by: usuario?.id || usuario?.sub,
      lineas: [
        {
          cuenta_id: ctaPasivo.id,
          debito: valorPagar,
          credito: 0,
          glosa_detalle: `Cancelación impuesto ${decl.tipo} ${decl.anio}-P${decl.periodo}`,
          documento_referencia: dto.referencia_pago || decl.id,
        },
        {
          cuenta_id: ctaBanco.id,
          debito: 0,
          credito: valorPagar,
          glosa_detalle: `Desembolso DIAN/Territorial ${decl.tipo}`,
          documento_referencia: dto.referencia_pago || decl.id,
        },
      ],
    });

    decl.estado = EstadoDeclaracionTributaria.PAGADA;
    decl.asiento_pago_id = asiento.id;
    decl.fecha_pago = dto.fecha_pago;
    decl.referencia_pago = dto.referencia_pago || null;
    const guardada = await this.declaracionRepo.save(decl);

    await this.auditoriaService.registrarLog({
      empresa_id: dto.empresa_id,
      usuario_id: usuario?.id || usuario?.sub || null,
      usuario_email: usuario?.email || 'sistema@pacyolo.com',
      metodo_http: 'POST',
      ruta: `/api/v1/tributario/declaraciones/${id}/pagar`,
      accion: 'PAGO_DECLARACION_TRIBUTARIA_EGR',
      modulo: 'TRIBUTARIO',
      entidad_id: decl.id,
      datos_nuevos: { asiento_pago_id: asiento.id, valor_pagado: valorPagar, fecha_pago: dto.fecha_pago },
    });

    return guardada;
  }

  /**
   * 6a. Anulación de Pago (LIFO paso 1)
   */
  async anularPagoDeclaracion(
    id: string,
    empresaId: string,
    motivo: string,
    usuario?: any,
  ): Promise<DeclaracionTributaria> {
    const decl = await this.declaracionRepo.findOne({ where: { id, empresa_id: empresaId } });
    if (!decl) {
      throw new NotFoundException(`Declaración tributaria ${id} no encontrada.`);
    }
    if (decl.estado !== EstadoDeclaracionTributaria.PAGADA || !decl.asiento_pago_id) {
      throw new BadRequestException('La declaración no tiene un pago activo para reversar.');
    }
    if (decl.fecha_pago) {
      await this.validarPeriodoAbierto(empresaId, decl.fecha_pago);
    }

    await this.asientosService.anular(decl.asiento_pago_id, motivo, usuario?.id || usuario?.sub, true);

    decl.asiento_pago_id = null;
    decl.fecha_pago = null;
    decl.referencia_pago = null;
    decl.estado = decl.asiento_causacion_id
      ? EstadoDeclaracionTributaria.CONTABILIZADA
      : EstadoDeclaracionTributaria.BORRADOR;

    const guardada = await this.declaracionRepo.save(decl);

    await this.auditoriaService.registrarLog({
      empresa_id: empresaId,
      usuario_id: usuario?.id || usuario?.sub || null,
      usuario_email: usuario?.email || 'sistema@pacyolo.com',
      metodo_http: 'POST',
      ruta: `/api/v1/tributario/declaraciones/${id}/anular-pago`,
      accion: 'ANULACION_PAGO_DECLARACION_LIFO',
      modulo: 'TRIBUTARIO',
      entidad_id: decl.id,
      datos_nuevos: { motivo },
    });

    return guardada;
  }

  /**
   * 6b. Anulación de Declaración Tributaria (Pilar 5 LIFO — bloquea si existe pago EGR activo)
   */
  async anularDeclaracion(
    id: string,
    empresaId: string,
    motivo: string,
    usuario?: any,
  ): Promise<DeclaracionTributaria> {
    const decl = await this.declaracionRepo.findOne({ where: { id, empresa_id: empresaId } });
    if (!decl) {
      throw new NotFoundException(`Declaración tributaria ${id} no encontrada.`);
    }
    if (decl.estado === EstadoDeclaracionTributaria.ANULADA) {
      throw new BadRequestException('La declaración ya se encuentra anulada.');
    }
    if (decl.estado === EstadoDeclaracionTributaria.PAGADA || decl.asiento_pago_id) {
      throw new BadRequestException(
        'Por el Pilar 5 de Gobernanza (LIFO), primero debes anular el comprobante de pago (EGR) antes de anular la declaración.',
      );
    }

    if (decl.asiento_causacion_id) {
      await this.asientosService.anular(
        decl.asiento_causacion_id,
        motivo,
        usuario?.id || usuario?.sub,
        true,
      );
    }

    decl.estado = EstadoDeclaracionTributaria.ANULADA;
    const guardada = await this.declaracionRepo.save(decl);

    await this.auditoriaService.registrarLog({
      empresa_id: empresaId,
      usuario_id: usuario?.id || usuario?.sub || null,
      usuario_email: usuario?.email || 'sistema@pacyolo.com',
      metodo_http: 'POST',
      ruta: `/api/v1/tributario/declaraciones/${id}/anular`,
      accion: 'ANULACION_DECLARACION_TRIBUTARIA',
      modulo: 'TRIBUTARIO',
      entidad_id: decl.id,
      datos_nuevos: { motivo, asiento_causacion_id: decl.asiento_causacion_id },
    });

    return guardada;
  }

  // ============================================================================
  // RÉGIMEN SIMPLE DE TRIBUTACIÓN (RST — Formulario 2593 Bimestral)
  // ============================================================================

  async sembrarTarifasRst(empresaId: string): Promise<TarifaRst[]> {
    if (!this.tarifaRstRepo) return [];
    const existentes = await this.tarifaRstRepo.find({ where: { empresa_id: empresaId } });
    const cods = new Set(existentes.map((e) => e.codigo));
    const creadas: TarifaRst[] = [];
    for (const item of TARIFAS_RST_ESTANDAR) {
      if (cods.has(item.codigo)) continue;
      const ent = this.tarifaRstRepo.create({ empresa_id: empresaId, ...item, activo: true, en_uso: false });
      creadas.push(await this.tarifaRstRepo.save(ent));
    }
    return await this.tarifaRstRepo.find({
      where: { empresa_id: empresaId },
      order: { grupo_actividad: 'ASC', uvt_desde: 'ASC' },
    });
  }

  async listarTarifasRst(empresaId: string): Promise<TarifaRst[]> {
    if (!this.tarifaRstRepo) return [];
    const lista = await this.tarifaRstRepo.find({
      where: { empresa_id: empresaId },
      order: { grupo_actividad: 'ASC', uvt_desde: 'ASC' },
    });
    if (lista.length === 0) {
      return await this.sembrarTarifasRst(empresaId);
    }
    return lista;
  }

  async guardarTarifaRst(dto: UpsertTarifaRstDto): Promise<TarifaRst> {
    if (!this.tarifaRstRepo) throw new BadRequestException('Repositorio RST no disponible.');
    const codigo = dto.codigo.trim().toUpperCase();
    let tarifa = await this.tarifaRstRepo.findOne({ where: { empresa_id: dto.empresa_id, codigo } });
    if (tarifa) {
      tarifa.grupo_actividad = dto.grupo_actividad;
      tarifa.descripcion = dto.descripcion.trim();
      tarifa.uvt_desde = dto.uvt_desde;
      tarifa.uvt_hasta = dto.uvt_hasta;
      tarifa.tarifa_consolidada_pct = dto.tarifa_consolidada_pct;
      if (dto.activo !== undefined) tarifa.activo = dto.activo;
    } else {
      tarifa = this.tarifaRstRepo.create({
        empresa_id: dto.empresa_id,
        codigo,
        grupo_actividad: dto.grupo_actividad,
        descripcion: dto.descripcion.trim(),
        uvt_desde: dto.uvt_desde,
        uvt_hasta: dto.uvt_hasta,
        tarifa_consolidada_pct: dto.tarifa_consolidada_pct,
        activo: dto.activo ?? true,
        en_uso: false,
      });
    }
    return await this.tarifaRstRepo.save(tarifa);
  }

  async eliminarTarifaRst(empresaId: string, id: string): Promise<{ ok: boolean }> {
    if (!this.tarifaRstRepo) throw new BadRequestException('Repositorio RST no disponible.');
    const tarifa = await this.tarifaRstRepo.findOne({ where: { id, empresa_id: empresaId } });
    if (!tarifa) throw new NotFoundException('Tarifa RST no encontrada.');
    if (tarifa.en_uso) {
      throw new BadRequestException(
        `La tarifa RST '${tarifa.codigo}' ya fue utilizada en liquidaciones y no puede eliminarse; desactívela en su lugar.`,
      );
    }
    await this.tarifaRstRepo.remove(tarifa);
    return { ok: true };
  }

  async liquidarAnticipoRst2593(dto: LiquidarRst2593Dto, usuario?: any) {
    const mesInicio = (dto.bimestre - 1) * 2 + 1;
    const mesFin = dto.bimestre * 2;
    const ultimoDia = new Date(dto.anio, mesFin, 0).getDate();
    const fechaInicio = `${dto.anio}-${String(mesInicio).padStart(2, '0')}-01`;
    const fechaFin = `${dto.anio}-${String(mesFin).padStart(2, '0')}-${String(ultimoDia).padStart(2, '0')}`;

    const [ingresosRows, devolucionesRows, tarifas, paramAnual] = await Promise.all([
      this.sumarDesglosePorSubcuentas(dto.empresa_id, '41', fechaInicio, fechaFin),
      this.sumarDesglosePorSubcuentas(dto.empresa_id, '4175', fechaInicio, fechaFin),
      this.listarTarifasRst(dto.empresa_id),
      this.paramAnualRepo?.findOne?.({ where: { empresa_id: dto.empresa_id, anio: dto.anio } }) ??
        Promise.resolve(null),
    ]);

    const uvt = Number(paramAnual?.uvt || 0) > 0 ? Number(paramAnual!.uvt) : 49799;
    const ingresosBrutosTotal = ingresosRows
      .filter((r) => !r.codigo.startsWith('4175'))
      .reduce((s, r) => s + Math.max(0, r.credito - r.debito), 0);
    const devoluciones = devolucionesRows.reduce((s, r) => s + Math.max(0, r.debito - r.credito), 0);
    const ingresosNetosBimestre = Number(Math.max(0, ingresosBrutosTotal - devoluciones).toFixed(2));
    const ingresosEnUvtAnualizados = Number(((ingresosNetosBimestre * 6) / uvt).toFixed(2));

    const candidatas = tarifas.filter(
      (t) => t.activo && t.grupo_actividad === dto.grupo_actividad,
    );
    const tramo =
      candidatas.find(
        (t) =>
          ingresosEnUvtAnualizados >= Number(t.uvt_desde) &&
          ingresosEnUvtAnualizados <= Number(t.uvt_hasta),
      ) || candidatas[0];

    const tarifaPct = Number(tramo?.tarifa_consolidada_pct || 0);
    const impuestoBruto = Number(((ingresosNetosBimestre * tarifaPct) / 100).toFixed(2));
    const descPension = Number(dto.descuento_pension_empleador || 0);
    const descBancarizacion = Number(dto.descuento_bancarizacion || 0);
    const neto = Number((impuestoBruto - descPension - descBancarizacion).toFixed(2));
    const valorAPagar = Math.max(0, neto);
    const saldoAFavor = neto < 0 ? Math.abs(neto) : 0;

    if (tramo && !tramo.en_uso && this.tarifaRstRepo) {
      tramo.en_uso = true;
      await this.tarifaRstRepo.save(tramo);
    }

    let asientoId: string | null = null;
    if (dto.contabilizar_anticipo && valorAPagar > 0) {
      const fechaContable = dto.fecha_cierre || fechaFin;
      await this.validarPeriodoAbierto(dto.empresa_id, fechaContable);
      const ctaGasto = await this.buscarCuentaAuxiliar(
        dto.empresa_id,
        dto.cuenta_gasto_id,
        ['511595', '511505', '539595'],
        '5115',
      );
      const ctaPasivo = await this.buscarCuentaAuxiliar(
        dto.empresa_id,
        dto.cuenta_pasivo_id,
        ['240405', '249505', '240805'],
        '24',
      );
      if (!ctaGasto || !ctaPasivo) {
        throw new BadRequestException(
          'No se encontraron cuentas auxiliares (5115 / 24xx) para contabilizar el anticipo RST.',
        );
      }
      const asiento = await this.asientosService.create({
        empresa_id: dto.empresa_id,
        tipo_comprobante: TipoComprobante.AJU,
        fecha_contable: fechaContable,
        glosa_general: `Causación Anticipo Bimestral RST F2593 - Bimestre ${dto.bimestre}/${dto.anio}`,
        origen_sistema: 'TRIBUTARIO_RST_2593',
        origen_documento_tipo: 'ANTICIPO_RST_2593',
        origen_documento_id: `RST_${dto.anio}_B${dto.bimestre}`,
        created_by: usuario?.id || usuario?.sub,
        lineas: [
          {
            cuenta_id: ctaGasto.id,
            debito: valorAPagar,
            credito: 0,
            glosa_detalle: `Gasto Régimen Simple Bimestre ${dto.bimestre}/${dto.anio} (${tarifaPct}%)`,
          },
          {
            cuenta_id: ctaPasivo.id,
            debito: 0,
            credito: valorAPagar,
            glosa_detalle: `Anticipo RST F2593 por pagar DIAN Bim. ${dto.bimestre}/${dto.anio}`,
          },
        ],
      });
      asientoId = asiento.id;
    }

    const datosLiquidacion = {
      bimestre: dto.bimestre,
      rango: `${fechaInicio} a ${fechaFin}`,
      grupo_actividad: dto.grupo_actividad,
      uvt_aplicada: uvt,
      ingresos_brutos_bimestre: Number(ingresosBrutosTotal.toFixed(2)),
      devoluciones_bimestre: Number(devoluciones.toFixed(2)),
      ingresos_netos_bimestre: ingresosNetosBimestre,
      ingresos_anualizados_uvt: ingresosEnUvtAnualizados,
      tarifa_codigo: tramo?.codigo || 'SIN_TARIFA',
      tarifa_consolidada_pct: tarifaPct,
      impuesto_simple_bruto: impuestoBruto,
      descuento_pension_empleador: descPension,
      descuento_bancarizacion: descBancarizacion,
    };

    const decl = this.declaracionRepo.create({
      empresa_id: dto.empresa_id,
      tipo: TipoDeclaracionTributaria.ANTICIPO_RST_2593,
      anio: dto.anio,
      periodo: dto.bimestre,
      datos_liquidacion: datosLiquidacion,
      valor_a_pagar: valorAPagar,
      saldo_a_favor: saldoAFavor,
      estado: asientoId ? EstadoDeclaracionTributaria.CONTABILIZADA : EstadoDeclaracionTributaria.BORRADOR,
      asiento_causacion_id: asientoId,
      created_by: usuario?.id || usuario?.sub || null,
    });

    const guardada = await this.declaracionRepo.save(decl);
    await this.auditoriaService.registrarLog({
      empresa_id: dto.empresa_id,
      usuario_id: usuario?.id || usuario?.sub || null,
      usuario_email: usuario?.email || 'sistema@pacyolo.com',
      metodo_http: 'POST',
      ruta: '/api/v1/tributario/declaraciones/rst-2593',
      accion: 'LIQUIDAR_RST_F2593',
      modulo: 'TRIBUTARIO',
      entidad_id: guardada.id,
      datos_nuevos: { ...datosLiquidacion, valor_a_pagar: valorAPagar },
    });

    return guardada;
  }
}
