import * as crypto from 'crypto';
import {
  NivelRiesgoArl,
  NominaContrato,
  NominaParametroAnual,
  TipoContratoLaboral,
} from './entities/nomina-maestros.entity.js';
import { NovedadEmpleadoDto } from './dto/nomina.dto.js';

const TARIFAS_ARL: Record<NivelRiesgoArl, number> = {
  [NivelRiesgoArl.I]: 0.00522,
  [NivelRiesgoArl.II]: 0.01044,
  [NivelRiesgoArl.III]: 0.02436,
  [NivelRiesgoArl.IV]: 0.0435,
  [NivelRiesgoArl.V]: 0.0696,
};

function r2(n: number): number {
  return Number(n.toFixed(2));
}

function calcularRetefuenteLaboralArt383(baseGravableCop: number, uvt: number): number {
  if (uvt <= 0 || baseGravableCop <= 0) return 0;
  const uvtGravable = baseGravableCop / uvt;
  if (uvtGravable <= 95) return 0;
  if (uvtGravable <= 150) return r2((uvtGravable - 95) * 0.19 * uvt);
  if (uvtGravable <= 360) return r2(((uvtGravable - 150) * 0.28 + 10.45) * uvt);
  if (uvtGravable <= 640) return r2(((uvtGravable - 360) * 0.33 + 69.25) * uvt);
  return r2(((uvtGravable - 640) * 0.35 + 161.65) * uvt);
}

export function liquidarDetalleEmpleado(
  contrato: NominaContrato,
  param: Pick<
    NominaParametroAnual,
    'smmlv' | 'auxilio_transporte' | 'uvt' | 'aplica_exoneracion_art_114_1'
  >,
  novedad?: Partial<NovedadEmpleadoDto>,
) {
  const dias = novedad?.dias_trabajados ?? 30;
  const salarioBasico = Number(contrato.salario_basico);
  const smmlv = Number(param.smmlv);
  const auxTranspLegal = Number(param.auxilio_transporte);
  const uvt = Number(param.uvt);

  const sueldoBasicoPeriodo = r2((salarioBasico / 30) * dias);
  const esAprendizaje = contrato.tipo_contrato === TipoContratoLaboral.APRENDIZAJE_SENA;

  const tieneDerechoAux =
    contrato.aplica_auxilio_transporte &&
    !contrato.es_salario_integral &&
    !esAprendizaje &&
    salarioBasico <= 2 * smmlv;

  const auxilioTransportePeriodo = tieneDerechoAux ? r2((auxTranspLegal / 30) * dias) : 0;

  const hed = r2(Number(novedad?.horas_extras_diurnas_valor || 0));
  const hen = r2(Number(novedad?.horas_extras_nocturnas_valor || 0));
  const rec = r2(Number(novedad?.recargos_nocturnos_festivos_valor || 0));
  const com = r2(Number(novedad?.comisiones_bonificaciones || 0));
  const otrasDed = r2(Number(novedad?.otras_deducciones || 0));

  const totalDevengado = r2(
    sueldoBasicoPeriodo + auxilioTransportePeriodo + hed + hen + rec + com,
  );

  // IBC Seguridad Social (sin auxilio de transporte; si es integral, 70%)
  const baseSinAux = r2(totalDevengado - auxilioTransportePeriodo);
  const ibcBruto = contrato.es_salario_integral ? r2(baseSinAux * 0.7) : baseSinAux;
  const ibcMinimo = r2((smmlv / 30) * dias);
  const ibc = Math.max(ibcBruto, ibcMinimo);

  // Deducciones Empleado
  const deduccionSalud = esAprendizaje ? 0 : r2(ibc * 0.04);
  const deduccionPension = esAprendizaje ? 0 : r2(ibc * 0.04);

  let porcentajeFsp = 0;
  if (!esAprendizaje && ibc >= 4 * smmlv) {
    if (ibc < 16 * smmlv) porcentajeFsp = 0.01;
    else if (ibc < 17 * smmlv) porcentajeFsp = 0.012;
    else if (ibc < 18 * smmlv) porcentajeFsp = 0.014;
    else if (ibc < 19 * smmlv) porcentajeFsp = 0.016;
    else if (ibc < 20 * smmlv) porcentajeFsp = 0.018;
    else porcentajeFsp = 0.02;
  }
  const deduccionFsp = r2(ibc * porcentajeFsp);

  // Retefuente laboral (ingresos - auxilio - INCR [salud+pension+fsp], menos 25% renta exenta)
  const netoTributario = Math.max(0, baseSinAux - deduccionSalud - deduccionPension - deduccionFsp);
  const baseGravableRetefuente = r2(netoTributario * 0.75);
  const deduccionRetefuente = esAprendizaje
    ? 0
    : calcularRetefuenteLaboralArt383(baseGravableRetefuente, uvt);

  const totalDed = r2(
    deduccionSalud + deduccionPension + deduccionFsp + deduccionRetefuente + otrasDed,
  );
  const netoPagar = r2(totalDevengado - totalDed);

  // Aportes Patronales & Parafiscales
  const exonerado114 = Boolean(param.aplica_exoneracion_art_114_1) && ibc < 10 * smmlv && !esAprendizaje;
  const aporteSaludPatronal = esAprendizaje ? r2(ibc * 0.125) : exonerado114 ? 0 : r2(ibc * 0.085);
  const aportePensionPatronal = esAprendizaje ? 0 : r2(ibc * 0.12);
  const tarifaArl = TARIFAS_ARL[contrato.nivel_riesgo_arl || NivelRiesgoArl.I] || 0.00522;
  const aporteArl = r2(ibc * tarifaArl);
  const aporteCaja = esAprendizaje ? 0 : r2(ibc * 0.04);
  const aporteSena = esAprendizaje || exonerado114 ? 0 : r2(ibc * 0.02);
  const aporteIcbf = esAprendizaje || exonerado114 ? 0 : r2(ibc * 0.03);

  const totalAportesPatronales = r2(
    aporteSaludPatronal +
      aportePensionPatronal +
      aporteArl +
      aporteCaja +
      aporteSena +
      aporteIcbf,
  );

  // Provisiones de Prestaciones Sociales
  const noProvisionaPrestaciones = contrato.es_salario_integral || esAprendizaje;
  const provCesantias = noProvisionaPrestaciones ? 0 : r2(totalDevengado * 0.0833);
  const provInteresesCesantias = noProvisionaPrestaciones ? 0 : r2(totalDevengado * 0.01);
  const provPrima = noProvisionaPrestaciones ? 0 : r2(totalDevengado * 0.0833);
  const provVacaciones = esAprendizaje ? 0 : r2(sueldoBasicoPeriodo * 0.0417);

  const totalProvisiones = r2(
    provCesantias + provInteresesCesantias + provPrima + provVacaciones,
  );

  return {
    dias_trabajados: dias,
    sueldo_basico_periodo: sueldoBasicoPeriodo,
    auxilio_transporte_periodo: auxilioTransportePeriodo,
    horas_extras_diurnas_valor: hed,
    horas_extras_nocturnas_valor: hen,
    recargos_nocturnos_festivos_valor: rec,
    comisiones_bonificaciones: com,
    total_devengado: totalDevengado,
    ibc_seguridad_social: ibc,
    deduccion_salud: deduccionSalud,
    deduccion_pension: deduccionPension,
    deduccion_fsp: deduccionFsp,
    deduccion_retefuente: deduccionRetefuente,
    otras_deducciones: otrasDed,
    total_deducido: totalDed,
    neto_pagar: netoPagar,
    aporte_salud_patronal: aporteSaludPatronal,
    aporte_pension_patronal: aportePensionPatronal,
    aporte_arl: aporteArl,
    aporte_caja: aporteCaja,
    aporte_sena: aporteSena,
    aporte_icbf: aporteIcbf,
    total_aportes_patronales: totalAportesPatronales,
    prov_cesantias: provCesantias,
    prov_intereses_cesantias: provInteresesCesantias,
    prov_prima: provPrima,
    prov_vacaciones: provVacaciones,
    total_provisiones: totalProvisiones,
  };
}

export function generarXmlYCuneNominaDian(params: {
  empresaNit: string;
  empresaRazonSocial: string;
  numeroDocumento: string;
  fechaGen: string;
  empleadoDocumento: string;
  empleadoNombre: string;
  devengadoTotal: number;
  deducidoTotal: number;
  comprobanteTotal: number;
}): { cune: string; xml: string } {
  const cadenaCune = [
    params.numeroDocumento,
    params.fechaGen,
    params.devengadoTotal.toFixed(2),
    params.deducidoTotal.toFixed(2),
    params.comprobanteTotal.toFixed(2),
    params.empresaNit,
    params.empleadoDocumento,
    '103', // TipoXML NominaIndividual DIAN
    '2', // Ambiente pruebas/producción
  ].join('');

  const cune = crypto.createHash('sha384').update(cadenaCune).digest('hex');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<NominaIndividual xmlns="dian:gov:co:facturaelectronica:NominaIndividual">
  <InformacionGeneral FechaGen="${params.fechaGen}" TipoXML="103" CUNE="${cune}" />
  <NumeroSecuenciaXML Numero="${params.numeroDocumento}" />
  <Empleador NIT="${params.empresaNit}" RazonSocial="${params.empresaRazonSocial}" />
  <Trabajador NumeroDocumento="${params.empleadoDocumento}" PrimerNombre="${params.empleadoNombre}" />
  <DevengadosTotal>${params.devengadoTotal.toFixed(2)}</DevengadosTotal>
  <DeduccionesTotal>${params.deducidoTotal.toFixed(2)}</DeduccionesTotal>
  <ComprobanteTotal>${params.comprobanteTotal.toFixed(2)}</ComprobanteTotal>
</NominaIndividual>`;

  return { cune, xml };
}
