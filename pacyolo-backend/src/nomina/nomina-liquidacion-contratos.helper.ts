import { NominaContrato } from './entities/nomina-maestros.entity.js';
import { NominaTipoContratoConfig } from '../parametros/entities/nomina-tipo-contrato-config.entity.js';

function r2(n: number): number {
  return Number(n.toFixed(2));
}

function parseIsoParts(fecha: string | Date): { anio: number; mes: number; dia: number } {
  const iso = fecha instanceof Date ? fecha.toISOString().split('T')[0] : String(fecha).split('T')[0];
  const [y, m, d] = iso.split('-').map(Number);
  return { anio: y, mes: m, dia: d };
}

export function formatIsoDate(fecha: string | Date): string {
  return fecha instanceof Date ? fecha.toISOString().split('T')[0] : String(fecha).split('T')[0];
}

/**
 * Calcula días laborales bajo año comercial colombiano (meses de 30 días / año de 360 días),
 * incluyendo tanto la fecha inicial como la final.
 */
export function calcularDiasComerciales360(fechaInicio: string | Date, fechaFin: string | Date): number {
  const ini = parseIsoParts(fechaInicio);
  const fin = parseIsoParts(fechaFin);

  const dIni = Math.min(30, ini.dia);
  const dFin = Math.min(30, fin.dia);

  const dias = (fin.anio - ini.anio) * 360 + (fin.mes - ini.mes) * 30 + (dFin - dIni) + 1;
  return Math.max(0, dias);
}

export type CausalRetiro =
  | 'RENUNCIA_VOLUNTARIA'
  | 'MUTUO_ACUERDO'
  | 'JUSTA_CAUSA'
  | 'TERMINACION_OBRA_PLAZO'
  | 'SIN_JUSTA_CAUSA';

export function calcularIndemnizacionArt64Cst(params: {
  causal: CausalRetiro | string;
  tipoContrato: string;
  salarioBasico: number;
  smmlv: number;
  fechaIngreso: string | Date;
  fechaRetiro: string | Date;
  fechaFinContrato?: string | Date | null;
}): { dias_indemnizacion: number; valor_indemnizacion: number } {
  if (params.causal !== 'SIN_JUSTA_CAUSA') {
    return { dias_indemnizacion: 0, valor_indemnizacion: 0 };
  }

  const salarioDia = params.salarioBasico / 30;
  const tipoUpper = String(params.tipoContrato || '').toUpperCase();

  if (tipoUpper === 'TERMINO_FIJO' || tipoUpper === 'OBRA_LABOR') {
    if (!params.fechaFinContrato) {
      const diasMin = tipoUpper === 'OBRA_LABOR' ? 15 : 0;
      return {
        dias_indemnizacion: diasMin,
        valor_indemnizacion: r2(salarioDia * diasMin),
      };
    }
    const retIso = formatIsoDate(params.fechaRetiro);
    const finIso = formatIsoDate(params.fechaFinContrato);
    if (finIso <= retIso) {
      return { dias_indemnizacion: 0, valor_indemnizacion: 0 };
    }
    const diasRestantes = Math.max(0, calcularDiasComerciales360(retIso, finIso) - 1);
    const diasAplicar = tipoUpper === 'OBRA_LABOR' ? Math.max(15, diasRestantes) : diasRestantes;
    return {
      dias_indemnizacion: diasAplicar,
      valor_indemnizacion: r2(salarioDia * diasAplicar),
    };
  }

  // Término indefinido / Salario Integral (Art. 64 CST)
  const diasTotales = calcularDiasComerciales360(params.fechaIngreso, params.fechaRetiro);
  const aniosServicio = diasTotales / 360;
  const esSalarioAlto = params.salarioBasico >= 10 * params.smmlv;

  const primerAnioDias = esSalarioAlto ? 20 : 30;
  const adicionalPorAnioDias = esSalarioAlto ? 15 : 20;

  let diasIndem = primerAnioDias;
  if (aniosServicio > 1) {
    diasIndem += (aniosServicio - 1) * adicionalPorAnioDias;
  }
  const diasRedondeados = Number(diasIndem.toFixed(2));
  return {
    dias_indemnizacion: diasRedondeados,
    valor_indemnizacion: r2(salarioDia * diasRedondeados),
  };
}

export interface LiquidacionDefinitivaInput {
  contrato: Pick<
    NominaContrato,
    | 'tipo_contrato'
    | 'salario_basico'
    | 'es_salario_integral'
    | 'aplica_auxilio_transporte'
    | 'fecha_ingreso'
    | 'fecha_fin_contrato'
    | 'dias_vacaciones_disfrutados'
    | 'ultimo_corte_cesantias'
    | 'ultimo_corte_prima'
  >;
  tipoContratoConfig?: Partial<NominaTipoContratoConfig> | null;
  smmlv: number;
  auxilioTransporte: number;
  fechaRetiro: string;
  causalRetiro?: CausalRetiro | string;
  promedioVariable?: number;
  diasSalarioPendiente?: number;
  otrasDeducciones?: number;
  indemnizacionManual?: number;
}

export function calcularLiquidacionDefinitivaExacta(input: LiquidacionDefinitivaInput) {
  const { contrato, tipoContratoConfig, smmlv, auxilioTransporte, fechaRetiro } = input;
  const salario = Number(contrato.salario_basico);
  const variable = Math.max(0, Number(input.promedioVariable || 0));
  const ingresoIso = formatIsoDate(contrato.fecha_ingreso);
  const retiroIso = formatIsoDate(fechaRetiro);
  const { anio: anioRetiro, mes: mesRetiro } = parseIsoParts(retiroIso);

  const esAprendizajeLegacy =
    String(contrato.tipo_contrato).toUpperCase() === 'APRENDIZAJE_SENA' ||
    String(contrato.tipo_contrato).toUpperCase() === 'APRENDIZAJE_LECTIVO' ||
    String(contrato.tipo_contrato).toUpperCase() === 'PRACTICAS';
  const esIntegral = Boolean(
    contrato.es_salario_integral || tipoContratoConfig?.es_salario_integral_defecto,
  );

  const aplicaPrestaciones = tipoContratoConfig
    ? Boolean(tipoContratoConfig.aplica_prestaciones_sociales) && !esIntegral
    : !esIntegral && !esAprendizajeLegacy;
  const aplicaVacaciones = tipoContratoConfig
    ? Boolean(tipoContratoConfig.aplica_vacaciones)
    : !esAprendizajeLegacy;
  const aplicaAuxTipo = tipoContratoConfig
    ? Boolean(tipoContratoConfig.aplica_auxilio_transporte)
    : !esAprendizajeLegacy && !esIntegral;

  const auxilioBase =
    contrato.aplica_auxilio_transporte && aplicaAuxTipo && !esIntegral && salario <= 2 * smmlv
      ? Number(auxilioTransporte)
      : 0;

  // Bases legales CST: Cesantías y Prima incluyen auxilio de transporte (si aplica) + variable; Vacaciones NO incluyen auxilio
  const basePrestaciones = r2(salario + auxilioBase + variable);
  const baseVacaciones = r2(salario + variable);

  // Corte Cesantías: desde ultimo_corte_cesantias o 01-ene del año del retiro (o ingreso si es posterior)
  const inicioAnioRetiro = `${anioRetiro}-01-01`;
  const corteCesantiasRef = contrato.ultimo_corte_cesantias
    ? formatIsoDate(contrato.ultimo_corte_cesantias)
    : inicioAnioRetiro;
  const desdeCesantias = ingresoIso > corteCesantiasRef ? ingresoIso : corteCesantiasRef;
  const diasCesantias = aplicaPrestaciones && desdeCesantias <= retiroIso
    ? calcularDiasComerciales360(desdeCesantias, retiroIso)
    : 0;

  // Corte Prima: inicio del semestre del retiro (01-ene o 01-jul) o ingreso si es posterior
  const inicioSemestre = mesRetiro <= 6 ? `${anioRetiro}-01-01` : `${anioRetiro}-07-01`;
  const cortePrimaRef = contrato.ultimo_corte_prima
    ? formatIsoDate(contrato.ultimo_corte_prima)
    : inicioSemestre;
  const desdePrima = ingresoIso > cortePrimaRef ? ingresoIso : cortePrimaRef;
  const diasPrima = aplicaPrestaciones && desdePrima <= retiroIso
    ? calcularDiasComerciales360(desdePrima, retiroIso)
    : 0;

  // Vacaciones: totales trabajados descontando días de vacaciones ya disfrutados
  const diasTotalesContrato = calcularDiasComerciales360(ingresoIso, retiroIso);
  const diasVacacionesCausados = aplicaVacaciones ? (diasTotalesContrato * 15) / 360 : 0;
  const diasVacacionesDisfrutados = Math.max(0, Number(contrato.dias_vacaciones_disfrutados || 0));
  const diasVacacionesPendientes = Math.max(0, Number((diasVacacionesCausados - diasVacacionesDisfrutados).toFixed(4)));
  const diasBaseVacEquiv = Number(((diasVacacionesPendientes * 360) / 15).toFixed(2));

  const cesantias = aplicaPrestaciones ? r2((basePrestaciones * diasCesantias) / 360) : 0;
  const interesesCesantias = aplicaPrestaciones
    ? r2((cesantias * diasCesantias * 0.12) / 360)
    : 0;
  const prima = aplicaPrestaciones ? r2((basePrestaciones * diasPrima) / 360) : 0;
  const vacaciones = aplicaVacaciones ? r2((baseVacaciones * diasVacacionesPendientes) / 30) : 0;

  const diasSalarioPend = Math.max(0, Math.min(30, Number(input.diasSalarioPendiente || 0)));
  const salarioPendiente = r2(((salario + auxilioBase) / 30) * diasSalarioPend);

  const indemAuto = calcularIndemnizacionArt64Cst({
    causal: input.causalRetiro || 'RENUNCIA_VOLUNTARIA',
    tipoContrato: contrato.tipo_contrato,
    salarioBasico: salario,
    smmlv,
    fechaIngreso: ingresoIso,
    fechaRetiro: retiroIso,
    fechaFinContrato: contrato.fecha_fin_contrato,
  });

  const indemnizacion =
    input.indemnizacionManual !== undefined && input.indemnizacionManual !== null
      ? r2(Math.max(0, Number(input.indemnizacionManual)))
      : indemAuto.valor_indemnizacion;

  const deducciones = r2(Math.max(0, Number(input.otrasDeducciones || 0)));
  const totalDevengadoLiquidacion = r2(
    cesantias + interesesCesantias + prima + vacaciones + salarioPendiente + indemnizacion,
  );
  const totalNetoLiquidacion = r2(Math.max(0, totalDevengadoLiquidacion - deducciones));

  return {
    dias_totales_contrato: diasTotalesContrato,
    desde_cesantias: desdeCesantias,
    dias_cesantias: diasCesantias,
    desde_prima: desdePrima,
    dias_prima: diasPrima,
    dias_vacaciones_pendientes: Number(diasVacacionesPendientes.toFixed(2)),
    dias_base_vacaciones_equiv: diasBaseVacEquiv,
    base_prestaciones: basePrestaciones,
    base_vacaciones: baseVacaciones,
    auxilio_transporte_base: auxilioBase,
    cesantias,
    intereses_cesantias: interesesCesantias,
    prima,
    vacaciones,
    dias_salario_pendiente: diasSalarioPend,
    salario_pendiente: salarioPendiente,
    dias_indemnizacion_sugeridos: indemAuto.dias_indemnizacion,
    indemnizacion_sugerida: indemAuto.valor_indemnizacion,
    indemnizacion,
    deducciones,
    total_prestaciones: r2(cesantias + interesesCesantias + prima + vacaciones),
    total_bruto: totalDevengadoLiquidacion,
    total_liquidacion: totalNetoLiquidacion,
  };
}

export function calcularPrimaSemestralContrato(params: {
  contrato: Pick<
    NominaContrato,
    'salario_basico' | 'es_salario_integral' | 'aplica_auxilio_transporte' | 'fecha_ingreso' | 'tipo_contrato'
  >;
  tipoContratoConfig?: Partial<NominaTipoContratoConfig> | null;
  smmlv: number;
  auxilioTransporte: number;
  anio: number;
  semestre: number;
  promedioVariable?: number;
}) {
  const esAprendizaje =
    String(params.contrato.tipo_contrato).toUpperCase() === 'APRENDIZAJE_SENA' ||
    String(params.contrato.tipo_contrato).toUpperCase() === 'APRENDIZAJE_LECTIVO' ||
    String(params.contrato.tipo_contrato).toUpperCase() === 'PRACTICAS';
  const esIntegral = Boolean(
    params.contrato.es_salario_integral || params.tipoContratoConfig?.es_salario_integral_defecto,
  );
  const aplicaPrestaciones = params.tipoContratoConfig
    ? Boolean(params.tipoContratoConfig.aplica_prestaciones_sociales) && !esIntegral
    : !esIntegral && !esAprendizaje;

  if (!aplicaPrestaciones) {
    return { dias_semestre: 0, base_prima: 0, valor_prima: 0 };
  }

  const inicioSemestre = params.semestre === 1 ? `${params.anio}-01-01` : `${params.anio}-07-01`;
  const finSemestre = params.semestre === 1 ? `${params.anio}-06-30` : `${params.anio}-12-30`;
  const ingresoIso = formatIsoDate(params.contrato.fecha_ingreso);
  if (ingresoIso > finSemestre) {
    return { dias_semestre: 0, base_prima: 0, valor_prima: 0 };
  }

  const desde = ingresoIso > inicioSemestre ? ingresoIso : inicioSemestre;
  const diasSemestre = Math.min(180, calcularDiasComerciales360(desde, finSemestre));
  const salario = Number(params.contrato.salario_basico);
  const aplicaAuxTipo = params.tipoContratoConfig
    ? Boolean(params.tipoContratoConfig.aplica_auxilio_transporte)
    : true;
  const aux =
    params.contrato.aplica_auxilio_transporte && aplicaAuxTipo && salario <= 2 * params.smmlv
      ? Number(params.auxilioTransporte)
      : 0;
  const basePrima = r2(salario + aux + Math.max(0, Number(params.promedioVariable || 0)));
  const valorPrima = r2((basePrima * diasSemestre) / 360);

  return {
    dias_semestre: diasSemestre,
    base_prima: basePrima,
    valor_prima: valorPrima,
  };
}
