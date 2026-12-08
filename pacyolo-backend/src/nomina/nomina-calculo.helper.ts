import * as crypto from 'crypto';
import {
  NivelRiesgoArl,
  NominaContrato,
  NominaParametroAnual,
  TipoContratoLaboral,
} from './entities/nomina-maestros.entity.js';
import { NominaConcepto } from '../parametros/entities/nomina-concepto.entity.js';
import { NominaTipoContratoConfig } from '../parametros/entities/nomina-tipo-contrato-config.entity.js';
import { NovedadEmpleadoDto } from './dto/nomina.dto.js';

const TARIFAS_ARL: Record<NivelRiesgoArl, number> = {
  [NivelRiesgoArl.I]: 0.00522,
  [NivelRiesgoArl.II]: 0.01044,
  [NivelRiesgoArl.III]: 0.02436,
  [NivelRiesgoArl.IV]: 0.0435,
  [NivelRiesgoArl.V]: 0.0696,
};

export interface ConceptoCalculadoItem {
  concepto_id?: string | null;
  codigo_concepto: string;
  nombre_concepto: string;
  naturaleza: 'DEVENGO' | 'DEDUCCION';
  categoria_dian: string;
  codigo_dian?: string | null;
  cantidad: number;
  valor_base: number;
  factor_aplicado: number;
  valor_total: number;
  es_constitutivo_salario: boolean;
  afecta_ibc: boolean;
  cuenta_puc_codigo?: string | null;
}

export interface LiquidacionOpcionesParametricas {
  tipoContratoConfig?: Partial<NominaTipoContratoConfig> | null;
  conceptosCatalogo?: Partial<NominaConcepto>[];
}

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
  > &
    Partial<
      Pick<
        NominaParametroAnual,
        | 'horas_mensuales_jornada'
        | 'porcentaje_limite_no_salarial'
        | 'tope_ibc_smmlv'
        | 'dias_mes_comercial'
        | 'porcentaje_salud_empleado'
        | 'porcentaje_pension_empleado'
        | 'porcentaje_pension_empleador'
        | 'porcentaje_caja'
        | 'porcentaje_sena'
        | 'porcentaje_icbf'
      >
    >,
  novedad?: Partial<NovedadEmpleadoDto>,
  opciones?: LiquidacionOpcionesParametricas,
) {
  const dias = novedad?.dias_trabajados ?? 30;
  const diasComercial = Number(param.dias_mes_comercial || 30);
  const horasJornada = Number(param.horas_mensuales_jornada || 220);
  const salarioBasico = Number(contrato.salario_basico);
  const smmlv = Number(param.smmlv);
  const auxTranspLegal = Number(param.auxilio_transporte);
  const uvt = Number(param.uvt);
  const valorHoraOrd = horasJornada > 0 ? salarioBasico / horasJornada : salarioBasico / 220;

  const tc = opciones?.tipoContratoConfig;
  const esAprendizajeLegacy =
    contrato.tipo_contrato === TipoContratoLaboral.APRENDIZAJE_SENA ||
    contrato.tipo_contrato === 'APRENDIZAJE_LECTIVO';
  const esIntegral = Boolean(contrato.es_salario_integral || tc?.es_salario_integral_defecto);

  const aplicaAuxTipo = tc ? Boolean(tc.aplica_auxilio_transporte) : !esAprendizajeLegacy && !esIntegral;
  const aplicaPrestaciones = tc
    ? Boolean(tc.aplica_prestaciones_sociales) && !esIntegral
    : !esIntegral && !esAprendizajeLegacy;
  const aplicaVacaciones = tc ? Boolean(tc.aplica_vacaciones) : !esAprendizajeLegacy;
  const cotizaSaludEmp = tc ? Boolean(tc.cotiza_salud_empleado) : !esAprendizajeLegacy;
  const cotizaPensionEmp = tc ? Boolean(tc.cotiza_pension_empleado) : !esAprendizajeLegacy;
  const cotizaPensionPat = tc ? Boolean(tc.cotiza_pension_empleador) : !esAprendizajeLegacy;
  const cotizaParafiscales = tc ? Boolean(tc.cotiza_parafiscales) : !esAprendizajeLegacy;
  const cotizaArl = tc ? Boolean(tc.cotiza_arl) : true;
  const pctSaludPatTipo = tc ? Number(tc.porcentaje_salud_empleador ?? 8.5) / 100 : esAprendizajeLegacy ? 0.125 : 0.085;
  const factorIbc = tc ? Number(tc.factor_ibc_porcentaje ?? 100) / 100 : esIntegral ? 0.7 : 1;

  const sueldoBasicoPeriodo = r2((salarioBasico / diasComercial) * dias);
  const tieneDerechoAux =
    contrato.aplica_auxilio_transporte &&
    aplicaAuxTipo &&
    !esIntegral &&
    salarioBasico <= 2 * smmlv;

  const auxilioTransportePeriodo = tieneDerechoAux
    ? r2((auxTranspLegal / diasComercial) * dias)
    : 0;

  const catalogo = opciones?.conceptosCatalogo || [];
  const porId = new Map(catalogo.filter((c) => c.id).map((c) => [c.id!, c]));
  const porCodigo = new Map(
    catalogo.filter((c) => c.codigo).map((c) => [String(c.codigo).toUpperCase(), c]),
  );

  const conceptosCalculados: ConceptoCalculadoItem[] = [];
  const agregarConceptoItem = (item: ConceptoCalculadoItem) => {
    if (item.valor_total > 0) conceptosCalculados.push(item);
  };

  const defSueldo = porCodigo.get('SUELDO');
  agregarConceptoItem({
    concepto_id: defSueldo?.id ?? null,
    codigo_concepto: 'SUELDO',
    nombre_concepto: defSueldo?.nombre || 'Sueldo Básico',
    naturaleza: 'DEVENGO',
    categoria_dian: defSueldo?.categoria_dian || 'SALARIO',
    codigo_dian: defSueldo?.codigo_dian || 'Basico',
    cantidad: dias,
    valor_base: salarioBasico,
    factor_aplicado: 1,
    valor_total: sueldoBasicoPeriodo,
    es_constitutivo_salario: true,
    afecta_ibc: true,
    cuenta_puc_codigo: defSueldo?.cuenta_puc_codigo || '510506',
  });

  if (auxilioTransportePeriodo > 0) {
    const defAux = porCodigo.get('AUX_TRANSP');
    agregarConceptoItem({
      concepto_id: defAux?.id ?? null,
      codigo_concepto: 'AUX_TRANSP',
      nombre_concepto: defAux?.nombre || 'Auxilio de Transporte Legal',
      naturaleza: 'DEVENGO',
      categoria_dian: defAux?.categoria_dian || 'AUXILIO_TRANSPORTE',
      codigo_dian: defAux?.codigo_dian || 'Transporte',
      cantidad: dias,
      valor_base: auxTranspLegal,
      factor_aplicado: 1,
      valor_total: auxilioTransportePeriodo,
      es_constitutivo_salario: false,
      afecta_ibc: false,
      cuenta_puc_codigo: defAux?.cuenta_puc_codigo || '510527',
    });
  }

  let hed = 0;
  let hen = 0;
  let rec = 0;
  let comisionesBonosSal = 0;
  let otrosNoSalariales = 0;
  let valorIncapacidadesLicencias = 0;
  let valorVacaciones = 0;
  let otrasDed = 0;
  let totalDevengosConstitutivosExtras = 0;
  let totalDevengosBasePrestacionesExtras = 0;

  let diasIncapEps = Math.max(0, Number(novedad?.dias_incapacidad_eps || 0));
  let diasIncapArl = Math.max(0, Number(novedad?.dias_incapacidad_arl || 0));
  let diasLicRem = Math.max(0, Number(novedad?.dias_licencia_remunerada || 0));
  let diasLicNoRem = Math.max(0, Number(novedad?.dias_licencia_no_remunerada || 0));
  let diasVacDisf = Math.max(0, Number(novedad?.dias_vacaciones_disfrutados || 0));
  let diasVacComp = Math.max(0, Number(novedad?.dias_vacaciones_compensados || 0));

  const listaNovedades: Array<{
    concepto_id?: string;
    codigo_concepto: string;
    cantidad?: number;
    valor?: number;
  }> = [...(novedad?.novedades_conceptos || [])];

  const tieneCodigo = (cod: string) =>
    listaNovedades.some((x) => String(x.codigo_concepto || '').trim().toUpperCase() === cod);

  if (diasIncapEps > 0 && !tieneCodigo('INCAP_EPS')) {
    listaNovedades.push({ codigo_concepto: 'INCAP_EPS', cantidad: diasIncapEps });
  }
  if (diasIncapArl > 0 && !tieneCodigo('INCAP_ARL')) {
    listaNovedades.push({ codigo_concepto: 'INCAP_ARL', cantidad: diasIncapArl });
  }
  if (diasLicRem > 0 && !tieneCodigo('LIC_REMUNERADA')) {
    listaNovedades.push({ codigo_concepto: 'LIC_REMUNERADA', cantidad: diasLicRem });
  }
  if (diasLicNoRem > 0 && !tieneCodigo('LIC_NO_REMUNERADA')) {
    listaNovedades.push({ codigo_concepto: 'LIC_NO_REMUNERADA', cantidad: diasLicNoRem });
  }
  if (diasVacDisf > 0 && !tieneCodigo('VACACIONES_DISF')) {
    listaNovedades.push({ codigo_concepto: 'VACACIONES_DISF', cantidad: diasVacDisf });
  }
  if (diasVacComp > 0 && !tieneCodigo('VACACIONES_COMP')) {
    listaNovedades.push({ codigo_concepto: 'VACACIONES_COMP', cantidad: diasVacComp });
  }

  // Resetea contadores desde la lista efectiva para evitar doble suma si venían tanto en campos como en array
  diasIncapEps = 0;
  diasIncapArl = 0;
  diasLicRem = 0;
  diasLicNoRem = 0;
  diasVacDisf = 0;
  diasVacComp = 0;

  if (listaNovedades.length > 0) {
    for (const novItem of listaNovedades) {
      const code = String(novItem.codigo_concepto || '').trim().toUpperCase();
      const def = (novItem.concepto_id ? porId.get(novItem.concepto_id) : undefined) || porCodigo.get(code);
      const esDeduccionPorCodigo =
        ['LIBRANZA', 'EMBARGO', 'PRESTAMO', 'OTRAS_DED', 'ANTICIPO'].includes(code) ||
        code.startsWith('DED_');
      const naturaleza = (
        def?.naturaleza === 'DEDUCCION' || (!def && esDeduccionPorCodigo) ? 'DEDUCCION' : 'DEVENGO'
      ) as 'DEVENGO' | 'DEDUCCION';
      const catDian =
        def?.categoria_dian ||
        (code.startsWith('INCAP_')
          ? 'INCAPACIDAD'
          : code.startsWith('LIC_')
            ? 'LICENCIA'
            : code.startsWith('VACACIONES')
              ? 'VACACIONES'
              : naturaleza === 'DEDUCCION'
                ? 'OTRA_DEDUCCION'
                : 'BONIFICACION');
      const modo = def?.modo_calculo || 'VALOR_FIJO';
      const defaultFactor = code === 'INCAP_EPS' ? 0.6667 : code === 'LIC_NO_REMUNERADA' ? 0 : 1;
      const factor = Number(def?.factor_porcentaje ?? defaultFactor);
      const cantidad = Number(novItem.cantidad || 0);

      if (code === 'INCAP_EPS' && cantidad > 0) diasIncapEps += cantidad;
      else if (code === 'INCAP_ARL' && cantidad > 0) diasIncapArl += cantidad;
      else if (code === 'LIC_REMUNERADA' && cantidad > 0) diasLicRem += cantidad;
      else if (code === 'LIC_NO_REMUNERADA' && cantidad > 0) diasLicNoRem += cantidad;
      else if (code === 'VACACIONES_DISF' && cantidad > 0) diasVacDisf += cantidad;
      else if (code === 'VACACIONES_COMP' && cantidad > 0) diasVacComp += cantidad;

      let valorCalculado = r2(Number(novItem.valor || 0));
      let valorBase = valorCalculado;
      if (modo === 'HORAS_FACTOR' && cantidad > 0) {
        valorBase = r2(valorHoraOrd);
        valorCalculado = r2(valorHoraOrd * factor * cantidad);
      } else if (modo === 'PORCENTAJE_SALARIO' && valorCalculado <= 0) {
        valorBase = sueldoBasicoPeriodo;
        valorCalculado = r2(sueldoBasicoPeriodo * (factor / 100));
      } else if (
        (modo === 'DIAS_FACTOR' || ['INCAPACIDAD', 'LICENCIA', 'VACACIONES'].includes(catDian)) &&
        valorCalculado <= 0 &&
        cantidad > 0
      ) {
        const valorDia = salarioBasico / diasComercial;
        valorBase = r2(valorDia);
        valorCalculado = r2(valorDia * factor * cantidad);
        if (code === 'INCAP_EPS') {
          const pisoSmmlvDia = r2((smmlv / diasComercial) * cantidad);
          valorCalculado = Math.max(pisoSmmlvDia, valorCalculado);
        }
      }
      if (valorCalculado <= 0) continue;

      const esConstitutivo =
        def?.es_constitutivo_salario ??
        (code !== 'LIC_NO_REMUNERADA' && code !== 'VACACIONES_COMP');
      const afectaIbc =
        def?.afecta_ibc ?? (code !== 'VACACIONES_COMP' && esConstitutivo);
      const afectaPrestaciones =
        def?.afecta_prestaciones ??
        (code !== 'VACACIONES_DISF' && code !== 'VACACIONES_COMP' && code !== 'LIC_NO_REMUNERADA' && esConstitutivo);

      agregarConceptoItem({
        concepto_id: def?.id ?? novItem.concepto_id ?? null,
        codigo_concepto: code,
        nombre_concepto: def?.nombre || code,
        naturaleza,
        categoria_dian: catDian,
        codigo_dian: def?.codigo_dian || null,
        cantidad: cantidad > 0 ? cantidad : 1,
        valor_base: valorBase,
        factor_aplicado: factor,
        valor_total: valorCalculado,
        es_constitutivo_salario: esConstitutivo,
        afecta_ibc: afectaIbc,
        cuenta_puc_codigo: def?.cuenta_puc_codigo || null,
      });

      if (naturaleza === 'DEDUCCION') {
        otrasDed = r2(otrasDed + valorCalculado);
      } else {
        if (code === 'HED' || code === 'HEDDF') hed = r2(hed + valorCalculado);
        else if (code === 'HEN' || code === 'HENDF') hen = r2(hen + valorCalculado);
        else if (catDian === 'RECARGO' || code === 'RN' || code === 'RDF') rec = r2(rec + valorCalculado);
        else if (catDian === 'INCAPACIDAD' || catDian === 'LICENCIA') {
          valorIncapacidadesLicencias = r2(valorIncapacidadesLicencias + valorCalculado);
        } else if (catDian === 'VACACIONES') {
          valorVacaciones = r2(valorVacaciones + valorCalculado);
        } else if (esConstitutivo) comisionesBonosSal = r2(comisionesBonosSal + valorCalculado);
        else otrosNoSalariales = r2(otrosNoSalariales + valorCalculado);

        if (esConstitutivo || afectaIbc) {
          totalDevengosConstitutivosExtras = r2(totalDevengosConstitutivosExtras + valorCalculado);
        }
        if (afectaPrestaciones) {
          totalDevengosBasePrestacionesExtras = r2(totalDevengosBasePrestacionesExtras + valorCalculado);
        }
      }
    }
  } else {
    hed = r2(Number(novedad?.horas_extras_diurnas_valor || 0));
    hen = r2(Number(novedad?.horas_extras_nocturnas_valor || 0));
    rec = r2(Number(novedad?.recargos_nocturnos_festivos_valor || 0));
    comisionesBonosSal = r2(Number(novedad?.comisiones_bonificaciones || 0));
    otrasDed = r2(Number(novedad?.otras_deducciones || 0));

    totalDevengosConstitutivosExtras = r2(hed + hen + rec + comisionesBonosSal);
    totalDevengosBasePrestacionesExtras = totalDevengosConstitutivosExtras;

    const legacyPairs: Array<[string, number]> = [
      ['HED', hed],
      ['HEN', hen],
      ['RN', rec],
      ['COMISION', comisionesBonosSal],
      ['OTRAS_DED', otrasDed],
    ];
    for (const [cod, val] of legacyPairs) {
      if (val <= 0) continue;
      const def = porCodigo.get(cod);
      const nat = cod === 'OTRAS_DED' ? 'DEDUCCION' : 'DEVENGO';
      agregarConceptoItem({
        concepto_id: def?.id ?? null,
        codigo_concepto: cod,
        nombre_concepto: def?.nombre || cod,
        naturaleza: nat,
        categoria_dian: def?.categoria_dian || (nat === 'DEDUCCION' ? 'OTRA_DEDUCCION' : 'COMISION'),
        codigo_dian: def?.codigo_dian || null,
        cantidad: 1,
        valor_base: val,
        factor_aplicado: 1,
        valor_total: val,
        es_constitutivo_salario: nat === 'DEVENGO',
        afecta_ibc: nat === 'DEVENGO',
        cuenta_puc_codigo: def?.cuenta_puc_codigo || null,
      });
    }
  }

  const diasCotizadosPila = Math.min(
    diasComercial,
    dias + diasIncapEps + diasIncapArl + diasLicRem + diasLicNoRem + diasVacDisf,
  );

  const totalDevengado = r2(
    sueldoBasicoPeriodo +
      auxilioTransportePeriodo +
      hed +
      hen +
      rec +
      comisionesBonosSal +
      otrosNoSalariales +
      valorIncapacidadesLicencias +
      valorVacaciones,
  );

  // Regla Ley 1393/2010: pagos no constitutivos de salario que excedan el 40% del total remunerado integran el IBC
  const baseConstitutiva = r2(sueldoBasicoPeriodo + totalDevengosConstitutivosExtras);
  const totalRemuneracionSinAux = r2(baseConstitutiva + otrosNoSalariales);
  const pctLimiteNoSal = Number(param.porcentaje_limite_no_salarial ?? 40) / 100;
  const exceso40Ley1393 =
    otrosNoSalariales > 0 && pctLimiteNoSal >= 0
      ? r2(Math.max(0, otrosNoSalariales - totalRemuneracionSinAux * pctLimiteNoSal))
      : 0;

  const baseIbcLicNoRem =
    diasLicNoRem > 0 ? r2((salarioBasico / diasComercial) * diasLicNoRem) : 0;
  const ibcBruto = r2((baseConstitutiva + exceso40Ley1393) * factorIbc);
  const ibcMinimo = r2((smmlv / diasComercial) * diasCotizadosPila);
  const topeIbcMax = r2(((Number(param.tope_ibc_smmlv ?? 25) * smmlv) / diasComercial) * diasCotizadosPila);
  const ibc =
    diasCotizadosPila <= 0
      ? 0
      : Math.min(Math.max(r2(ibcBruto + baseIbcLicNoRem), ibcMinimo), topeIbcMax);

  const pctSaludEmp = Number(param.porcentaje_salud_empleado ?? 4) / 100;
  const pctPensionEmp = Number(param.porcentaje_pension_empleado ?? 4) / 100;
  const pctPensionPat = Number(param.porcentaje_pension_empleador ?? 12) / 100;
  const pctCaja = Number(param.porcentaje_caja ?? 4) / 100;
  const pctSena = Number(param.porcentaje_sena ?? 2) / 100;
  const pctIcbf = Number(param.porcentaje_icbf ?? 3) / 100;

  // Deducciones Empleado
  const deduccionSalud = cotizaSaludEmp ? r2(ibc * pctSaludEmp) : 0;
  const deduccionPension = cotizaPensionEmp ? r2(ibc * pctPensionEmp) : 0;

  let porcentajeFsp = 0;
  if (cotizaPensionEmp && ibc >= 4 * smmlv) {
    if (ibc < 16 * smmlv) porcentajeFsp = 0.01;
    else if (ibc < 17 * smmlv) porcentajeFsp = 0.012;
    else if (ibc < 18 * smmlv) porcentajeFsp = 0.014;
    else if (ibc < 19 * smmlv) porcentajeFsp = 0.016;
    else if (ibc < 20 * smmlv) porcentajeFsp = 0.018;
    else porcentajeFsp = 0.02;
  }
  const deduccionFsp = r2(ibc * porcentajeFsp);

  // Retefuente laboral Art. 383 + Ley 2277 (Proc. 1 y Proc. 2, deducibles, AFC, tope 40% / 1340 UVT anuales)
  const netoTributario = Math.max(0, baseConstitutiva - deduccionSalud - deduccionPension - deduccionFsp);
  let baseGravableRetefuente = 0;
  let deduccionRetefuente = 0;

  if (cotizaSaludEmp && netoTributario > 0) {
    const depDed = contrato.dependientes_economicos ? Math.min(r2(baseConstitutiva * 0.1), r2(32 * uvt)) : 0;
    const prepagadaDed = Math.min(Number(contrato.deduccion_medicina_prepagada || 0), r2(16 * uvt));
    const viviendaDed = Math.min(Number(contrato.deduccion_intereses_vivienda || 0), r2(100 * uvt));
    const afcExento = Math.min(Number(contrato.aporte_voluntario_afc || 0), r2(baseConstitutiva * 0.3));

    const subtotalDespuesDed = Math.max(0, netoTributario - depDed - prepagadaDed - viviendaDed - afcExento);
    const rentaExenta25Raw = r2(subtotalDespuesDed * 0.25);
    const topeRentaExenta25 = uvt > 0 ? r2((790 / 12) * uvt) : rentaExenta25Raw;
    const rentaExenta25 = Math.min(rentaExenta25Raw, topeRentaExenta25);

    const totalBeneficiosRaw = r2(depDed + prepagadaDed + viviendaDed + afcExento + rentaExenta25);
    const topeGlobal40Pct = r2(netoTributario * 0.4);
    const topeGlobalUvt = uvt > 0 ? r2((1340 / 12) * uvt) : topeGlobal40Pct;
    const beneficiosAceptados = Math.min(totalBeneficiosRaw, topeGlobal40Pct, topeGlobalUvt);

    baseGravableRetefuente = r2(Math.max(0, netoTributario - beneficiosAceptados));
    if (Number(contrato.procedimiento_retefuente || 1) === 2 && Number(contrato.porcentaje_retefuente_proc2 || 0) > 0) {
      deduccionRetefuente = r2(baseGravableRetefuente * (Number(contrato.porcentaje_retefuente_proc2) / 100));
    } else {
      deduccionRetefuente = calcularRetefuenteLaboralArt383(baseGravableRetefuente, uvt);
    }
  }

  const defSalud = porCodigo.get('SALUD_EMP');
  const defPension = porCodigo.get('PENSION_EMP');
  const defFsp = porCodigo.get('FSP');
  const defRete = porCodigo.get('RETEFUENTE');

  agregarConceptoItem({
    concepto_id: defSalud?.id ?? null,
    codigo_concepto: 'SALUD_EMP',
    nombre_concepto: defSalud?.nombre || 'Aporte Salud Trabajador',
    naturaleza: 'DEDUCCION',
    categoria_dian: 'SEGURIDAD_SOCIAL',
    codigo_dian: 'Salud',
    cantidad: 1,
    valor_base: ibc,
    factor_aplicado: Number(param.porcentaje_salud_empleado ?? 4),
    valor_total: deduccionSalud,
    es_constitutivo_salario: false,
    afecta_ibc: false,
    cuenta_puc_codigo: defSalud?.cuenta_puc_codigo || '237005',
  });
  agregarConceptoItem({
    concepto_id: defPension?.id ?? null,
    codigo_concepto: 'PENSION_EMP',
    nombre_concepto: defPension?.nombre || 'Aporte Pensión Trabajador',
    naturaleza: 'DEDUCCION',
    categoria_dian: 'SEGURIDAD_SOCIAL',
    codigo_dian: 'FondoPension',
    cantidad: 1,
    valor_base: ibc,
    factor_aplicado: Number(param.porcentaje_pension_empleado ?? 4),
    valor_total: deduccionPension,
    es_constitutivo_salario: false,
    afecta_ibc: false,
    cuenta_puc_codigo: defPension?.cuenta_puc_codigo || '238030',
  });
  agregarConceptoItem({
    concepto_id: defFsp?.id ?? null,
    codigo_concepto: 'FSP',
    nombre_concepto: defFsp?.nombre || 'Fondo de Solidaridad Pensional',
    naturaleza: 'DEDUCCION',
    categoria_dian: 'SEGURIDAD_SOCIAL',
    codigo_dian: 'FondoSP',
    cantidad: 1,
    valor_base: ibc,
    factor_aplicado: porcentajeFsp * 100,
    valor_total: deduccionFsp,
    es_constitutivo_salario: false,
    afecta_ibc: false,
    cuenta_puc_codigo: defFsp?.cuenta_puc_codigo || '238030',
  });
  agregarConceptoItem({
    concepto_id: defRete?.id ?? null,
    codigo_concepto: 'RETEFUENTE',
    nombre_concepto: defRete?.nombre || 'Retención en la Fuente Laboral',
    naturaleza: 'DEDUCCION',
    categoria_dian: 'RETENCION',
    codigo_dian: 'RetencionFuente',
    cantidad: 1,
    valor_base: baseGravableRetefuente,
    factor_aplicado: 1,
    valor_total: deduccionRetefuente,
    es_constitutivo_salario: false,
    afecta_ibc: false,
    cuenta_puc_codigo: defRete?.cuenta_puc_codigo || '236505',
  });

  const totalDed = r2(
    deduccionSalud + deduccionPension + deduccionFsp + deduccionRetefuente + otrasDed,
  );
  const netoPagar = r2(totalDevengado - totalDed);

  // Aportes Patronales & Parafiscales
  const exonerado114 = Boolean(param.aplica_exoneracion_art_114_1) && ibc < 10 * smmlv && cotizaSaludEmp;
  const aporteSaludPatronal = !cotizaSaludEmp
    ? r2(ibc * pctSaludPatTipo)
    : exonerado114
      ? 0
      : r2(ibc * pctSaludPatTipo);
  const aportePensionPatronal = cotizaPensionPat ? r2(ibc * pctPensionPat) : 0;
  const tarifaArl = TARIFAS_ARL[contrato.nivel_riesgo_arl || NivelRiesgoArl.I] || 0.00522;
  const ibcActivoArl =
    diasCotizadosPila > 0
      ? r2(Math.max(0, ibc - baseIbcLicNoRem) * (dias / diasCotizadosPila))
      : 0;
  const aporteArl = cotizaArl && dias > 0 ? r2(ibcActivoArl * tarifaArl) : 0;

  const diasParafiscales = Math.max(0, diasCotizadosPila - diasIncapEps - diasIncapArl - diasLicNoRem);
  const ibcParafiscales =
    diasCotizadosPila > 0
      ? r2(Math.max(0, ibc - baseIbcLicNoRem) * (diasParafiscales / diasCotizadosPila))
      : 0;
  const aporteCaja = cotizaParafiscales ? r2(ibcParafiscales * pctCaja) : 0;
  const aporteSena = !cotizaParafiscales || exonerado114 ? 0 : r2(ibcParafiscales * pctSena);
  const aporteIcbf = !cotizaParafiscales || exonerado114 ? 0 : r2(ibcParafiscales * pctIcbf);

  const totalAportesPatronales = r2(
    aporteSaludPatronal +
      aportePensionPatronal +
      aporteArl +
      aporteCaja +
      aporteSena +
      aporteIcbf,
  );

  // Provisiones de Prestaciones Sociales (base: sueldo + auxilio + conceptos prestacionales)
  const basePrestaciones = r2(
    sueldoBasicoPeriodo + auxilioTransportePeriodo + totalDevengosBasePrestacionesExtras,
  );
  const provCesantias = aplicaPrestaciones ? r2(basePrestaciones * 0.0833) : 0;
  const provInteresesCesantias = aplicaPrestaciones ? r2(basePrestaciones * 0.01) : 0;
  const provPrima = aplicaPrestaciones ? r2(basePrestaciones * 0.0833) : 0;
  const provVacaciones = aplicaVacaciones ? r2(sueldoBasicoPeriodo * 0.0417) : 0;

  const totalProvisiones = r2(
    provCesantias + provInteresesCesantias + provPrima + provVacaciones,
  );

  return {
    dias_trabajados: dias,
    dias_incapacidad_eps: diasIncapEps,
    dias_incapacidad_arl: diasIncapArl,
    dias_licencia_remunerada: diasLicRem,
    dias_licencia_no_remunerada: diasLicNoRem,
    dias_vacaciones: diasVacDisf,
    dias_cotizados_pila: diasCotizadosPila,
    sueldo_basico_periodo: sueldoBasicoPeriodo,
    auxilio_transporte_periodo: auxilioTransportePeriodo,
    valor_incapacidades_licencias: valorIncapacidadesLicencias,
    valor_vacaciones: valorVacaciones,
    horas_extras_diurnas_valor: hed,
    horas_extras_nocturnas_valor: hen,
    recargos_nocturnos_festivos_valor: rec,
    comisiones_bonificaciones: comisionesBonosSal,
    otros_devengos_no_salariales: otrosNoSalariales,
    exceso_40_ley_1393: exceso40Ley1393,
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
    conceptos_calculados: conceptosCalculados,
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
  softwarePin?: string;
  ambiente?: string;
  tipoXml?: '102' | '103';
}): { cune: string; xml: string } {
  const tipoXml = params.tipoXml || '102';
  const ambiente = params.ambiente || '2';
  const softwarePin = params.softwarePin || '12345';
  const horaGen = '12:00:00-05:00';
  const cadenaCune = [
    params.numeroDocumento,
    params.fechaGen,
    horaGen,
    params.devengadoTotal.toFixed(2),
    params.deducidoTotal.toFixed(2),
    params.comprobanteTotal.toFixed(2),
    params.empresaNit,
    params.empleadoDocumento,
    tipoXml,
    softwarePin,
    ambiente,
  ].join('');

  const cune = crypto.createHash('sha384').update(cadenaCune).digest('hex');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<NominaIndividual xmlns="dian:gov:co:facturaelectronica:NominaIndividual" Version="V1.0: Documento Soporte de Pago de Nómina Electrónica">
  <InformacionGeneral FechaGen="${params.fechaGen}" HoraGen="${horaGen}" Ambiente="${ambiente}" TipoXML="${tipoXml}" CUNE="${cune}" EncripCUNE="CUNE-SHA384" />
  <NumeroSecuenciaXML Numero="${params.numeroDocumento}" />
  <CodigoQR>https://catalogo-vpfe.dian.gov.co/document/searchqr?documentkey=${cune}</CodigoQR>
  <Empleador NIT="${params.empresaNit}" RazonSocial="${params.empresaRazonSocial}" />
  <Trabajador NumeroDocumento="${params.empleadoDocumento}" PrimerNombre="${params.empleadoNombre}" />
  <DevengadosTotal>${params.devengadoTotal.toFixed(2)}</DevengadosTotal>
  <DeduccionesTotal>${params.deducidoTotal.toFixed(2)}</DeduccionesTotal>
  <ComprobanteTotal>${params.comprobanteTotal.toFixed(2)}</ComprobanteTotal>
</NominaIndividual>`;

  return { cune, xml };
}
