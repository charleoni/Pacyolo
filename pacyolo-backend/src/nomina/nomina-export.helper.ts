import { Empresa } from '../empresas/entities/empresa.entity.js';
import { NominaDetalle, NominaPeriodo } from './entities/nomina-liquidacion.entity.js';

function padRight(val: string | number | null | undefined, len: number): string {
  const s = String(val ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase();
  return s.slice(0, len).padEnd(len, ' ');
}

function padLeftZero(val: string | number | null | undefined, len: number): string {
  const s = String(val ?? '').replace(/[^0-9]/g, '');
  return s.slice(-len).padStart(len, '0');
}

function redondearCienPila(valor: number): number {
  if (!valor || valor <= 0) return 0;
  return Math.ceil(valor / 100) * 100;
}

function splitNombreCompleto(emp: any): {
  pApellido: string;
  sApellido: string;
  pNombre: string;
  sNombre: string;
} {
  if (emp?.primer_apellido || emp?.primer_nombre) {
    return {
      pApellido: emp.primer_apellido || '',
      sApellido: emp.segundo_apellido || '',
      pNombre: emp.primer_nombre || '',
      sNombre: emp.otros_nombres || '',
    };
  }
  const parts = String(emp?.nombre_completo || 'EMPLEADO')
    .trim()
    .split(/\s+/);
  if (parts.length === 1) return { pApellido: parts[0], sApellido: '', pNombre: parts[0], sNombre: '' };
  if (parts.length === 2) return { pApellido: parts[1], sApellido: '', pNombre: parts[0], sNombre: '' };
  if (parts.length === 3) return { pApellido: parts[1], sApellido: parts[2], pNombre: parts[0], sNombre: '' };
  return { pApellido: parts[2], sApellido: parts[3], pNombre: parts[0], sNombre: parts[1] };
}

export function generarArchivoPilaRes2388(params: {
  empresa: Partial<Empresa> | null;
  periodo: NominaPeriodo;
  detalles: NominaDetalle[];
  codigoOperador?: string;
}) {
  const { empresa, periodo, detalles } = params;
  const nitClean = String(empresa?.nit || '900000000').replace(/[^0-9]/g, '');
  const nitSinDv = nitClean.length > 9 ? nitClean.slice(0, 9) : nitClean;
  const dv = (empresa as any)?.digito_verificacion ?? (empresa as any)?.dv ?? (nitClean.length > 9 ? nitClean.slice(-1) : '0');
  const periodoYm = `${periodo.anio}-${String(periodo.mes).padStart(2, '0')}`;
  const operador = (params.codigoOperador || '88').padStart(2, '0');

  const totalIbc = detalles.reduce((acc, d) => acc + Number(d.ibc_seguridad_social || 0), 0);
  const totalSalud = detalles.reduce(
    (acc, d) => acc + redondearCienPila(Number(d.deduccion_salud || 0) + Number(d.aporte_salud_patronal || 0)),
    0,
  );
  const totalPension = detalles.reduce(
    (acc, d) =>
      acc +
      redondearCienPila(
        Number(d.deduccion_pension || 0) +
          Number(d.aporte_pension_patronal || 0) +
          Number(d.deduccion_fsp || 0),
      ),
    0,
  );
  const totalArl = detalles.reduce((acc, d) => acc + redondearCienPila(Number(d.aporte_arl || 0)), 0);
  const totalParafiscales = detalles.reduce(
    (acc, d) =>
      acc +
      redondearCienPila(Number(d.aporte_caja || 0)) +
      redondearCienPila(Number(d.aporte_sena || 0)) +
      redondearCienPila(Number(d.aporte_icbf || 0)),
    0,
  );

  // Registro Tipo 01 — Encabezado Aportante Resolución 2388
  const reg01 = [
    '01',
    '1',
    '0001',
    padRight(empresa?.razon_social || 'EMPRESA PACYOLO SAS', 200),
    'NI',
    padRight(nitSinDv, 16),
    String(dv).slice(0, 1),
    'E',
    padLeftZero(periodo.numero_periodo, 10),
    new Date(periodo.fecha_pago || periodo.fecha_fin).toISOString().split('T')[0],
    'U', // Planilla Única
    operador,
    periodoYm,
    padLeftZero(detalles.length, 5),
    padLeftZero(Math.round(totalIbc), 12),
  ].join('');

  const lineasTipo02: string[] = [];
  detalles.forEach((d, idx) => {
    const emp: any = d.contrato?.empleado || {};
    const nombres = splitNombreCompleto(emp);
    const tipoDoc = padRight(emp.tipo_identificacion || 'CC', 2);
    const numDoc = padRight(emp.numero_identificacion || '0', 16);
    const tipoCot =
      String(d.contrato?.tipo_contrato || '').toUpperCase() === 'APRENDIZAJE_SENA'
        ? d.contrato?.etapa_aprendizaje === 'LECTIVA'
          ? '12'
          : '19'
        : '01';
    const diasPila = Math.min(30, Math.max(0, Number(d.dias_cotizados_pila || d.dias_trabajados || 30)));
    const diasArl = Math.min(30, Math.max(0, Number(d.dias_trabajados || 0)));
    const novIge = Number(d.dias_incapacidad_eps || 0) > 0 ? 'X' : ' ';
    const novIrp = Number(d.dias_incapacidad_arl || 0) > 0 ? 'X' : ' ';
    const novSln = Number(d.dias_licencia_no_remunerada || 0) > 0 ? 'X' : ' ';
    const novLma = Number(d.dias_licencia_remunerada || 0) > 0 ? 'X' : ' ';
    const novVac = Number(d.dias_vacaciones || 0) > 0 ? 'X' : ' ';
    const novIng = ' ';
    const novRet = d.contrato?.estado === 'RETIRADO' ? 'X' : ' ';

    const ibc = Math.round(Number(d.ibc_seguridad_social || 0));
    const salarioBasico = Math.round(Number(d.contrato?.salario_basico || 0));
    const cotSalud = redondearCienPila(Number(d.deduccion_salud || 0) + Number(d.aporte_salud_patronal || 0));
    const cotPension = redondearCienPila(
      Number(d.deduccion_pension || 0) + Number(d.aporte_pension_patronal || 0),
    );
    const cotFsp = redondearCienPila(Number(d.deduccion_fsp || 0));
    const cotArl = redondearCienPila(Number(d.aporte_arl || 0));
    const cotCaja = redondearCienPila(Number(d.aporte_caja || 0));
    const cotSena = redondearCienPila(Number(d.aporte_sena || 0));
    const cotIcbf = redondearCienPila(Number(d.aporte_icbf || 0));
    const exonerado = Number(d.aporte_salud_patronal || 0) === 0 ? 'S' : 'N';

    const reg02 = [
      '02',
      padLeftZero(idx + 1, 5),
      tipoDoc,
      numDoc,
      tipoCot,
      '00',
      'N',
      'N',
      padLeftZero(emp.departamento_codigo || '11', 2),
      padLeftZero(emp.codigo_municipio || '11001', 5),
      padRight(nombres.pApellido, 20),
      padRight(nombres.sApellido, 30),
      padRight(nombres.pNombre, 20),
      padRight(nombres.sNombre, 30),
      novIng,
      novRet,
      ' ', // TDE
      ' ', // TAE
      ' ', // TDP
      ' ', // TAP
      ' ', // VSP
      ' ', // VST
      novSln,
      novIge,
      novLma,
      novVac,
      novIrp,
      padRight(d.contrato?.afp_nombre || 'PORVENIR', 20),
      padRight(d.contrato?.eps_nombre || 'EPS_SURA', 20),
      padRight(d.contrato?.caja_compensacion_nombre || 'CCF', 20),
      padLeftZero(diasPila, 2),
      padLeftZero(diasPila, 2),
      padLeftZero(diasArl, 2),
      padLeftZero(diasPila, 2),
      padLeftZero(salarioBasico, 9),
      d.contrato?.es_salario_integral ? 'X' : ' ',
      padLeftZero(ibc, 9),
      padLeftZero(cotPension, 9),
      padLeftZero(cotFsp, 9),
      padLeftZero(cotSalud, 9),
      padLeftZero(cotArl, 9),
      padLeftZero(cotCaja, 9),
      padLeftZero(cotSena, 9),
      padLeftZero(cotIcbf, 9),
      exonerado,
    ].join('');
    lineasTipo02.push(reg02);
  });

  const contenido = [reg01, ...lineasTipo02].join('\r\n');
  const filename = `PILA_2388_${periodo.anio}${String(periodo.mes).padStart(2, '0')}_P${periodo.numero_periodo}.txt`;

  return {
    filename,
    contenido,
    resumen_pila: {
      total_cotizantes: detalles.length,
      total_ibc: Number(totalIbc.toFixed(2)),
      total_salud: totalSalud,
      total_pension_y_fsp: totalPension,
      total_arl: totalArl,
      total_parafiscales: totalParafiscales,
      total_general_pila: totalSalud + totalPension + totalArl + totalParafiscales,
    },
  };
}

export type FormatoDispersionAch = 'BANCOLOMBIA_PAB' | 'ACH_COLOMBIA' | 'CSV_TESORERIA';

export function generarArchivoDispersionAch(params: {
  empresa: Partial<Empresa> | null;
  periodo: NominaPeriodo;
  detalles: NominaDetalle[];
  formato?: FormatoDispersionAch;
  cuentaOrigen?: string;
  descripcionPago?: string;
}) {
  const formato: FormatoDispersionAch = params.formato || 'ACH_COLOMBIA';
  const { empresa, periodo, detalles } = params;
  const nitClean = String(empresa?.nit || '900000000').replace(/[^0-9]/g, '');
  const fechaIso = new Date(periodo.fecha_pago || periodo.fecha_fin)
    .toISOString()
    .split('T')[0]
    .replace(/-/g, '');
  const refLote = `NOM${periodo.anio}${String(periodo.mes).padStart(2, '0')}P${periodo.numero_periodo}`;

  const pagables = detalles.filter((d) => Number(d.neto_pagar) > 0);
  const totalDispersion = Number(
    pagables.reduce((acc, d) => acc + Number(d.neto_pagar), 0).toFixed(2),
  );
  const sinCuenta: Array<{ codigo_contrato: string; empleado: string; neto: number }> = [];

  const getCuentaInfo = (d: NominaDetalle) => {
    const emp: any = d.contrato?.empleado || {};
    const banco = d.contrato?.banco_pago_nombre || emp.banco_nombre || '';
    const tipoCuenta = (d.contrato?.tipo_cuenta_pago || emp.tipo_cuenta_bancaria || 'AHORROS').toUpperCase();
    const numCuenta = d.contrato?.numero_cuenta_pago || emp.numero_cuenta_bancaria || '';
    const codBanco = d.contrato?.codigo_banco_ach || '1007';
    if (!numCuenta) {
      sinCuenta.push({
        codigo_contrato: d.contrato?.codigo_contrato || '',
        empleado: emp.nombre_completo || 'Empleado',
        neto: Number(d.neto_pagar),
      });
    }
    return { emp, banco, tipoCuenta, numCuenta, codBanco };
  };

  let contenido = '';
  let ext = 'txt';

  if (formato === 'CSV_TESORERIA') {
    ext = 'csv';
    const header =
      'tipo_doc;identificacion;beneficiario;codigo_banco_ach;banco;tipo_cuenta;numero_cuenta;valor_pagar;referencia';
    const rows = pagables.map((d) => {
      const info = getCuentaInfo(d);
      return [
        info.emp.tipo_identificacion || 'CC',
        info.emp.numero_identificacion || '',
        info.emp.nombre_completo || '',
        info.codBanco,
        info.banco || 'NO_CONFIGURADO',
        info.tipoCuenta,
        info.numCuenta || 'SIN_CUENTA',
        Number(d.neto_pagar).toFixed(2),
        `${refLote}-${d.contrato?.codigo_contrato || ''}`,
      ].join(';');
    });
    contenido = [header, ...rows].join('\r\n');
  } else if (formato === 'BANCOLOMBIA_PAB') {
    const ctaOrig = padLeftZero(params.cuentaOrigen || '00000000000', 11);
    const encPab = [
      '1',
      padLeftZero(nitClean, 15),
      'I',
      ' '.repeat(15),
      '225', // Código transacción Pago Nómina PAB
      padRight(params.descripcionPago || 'PAGO NOMINA', 10),
      fechaIso,
      'A',
      fechaIso,
      padLeftZero(pagables.length, 6),
      padLeftZero(0, 17),
      padLeftZero(Math.round(totalDispersion * 100), 17),
      ctaOrig,
      'D',
    ].join('');

    const detPab = pagables.map((d) => {
      const info = getCuentaInfo(d);
      const tipoCtaCode = info.tipoCuenta.includes('CORRIENTE') ? '27' : '37';
      return [
        '6',
        padLeftZero(info.emp.numero_identificacion || '0', 15),
        padRight(info.emp.nombre_completo || 'EMPLEADO', 30),
        padLeftZero(info.codBanco, 9),
        padRight(info.numCuenta || '', 17),
        ' ',
        tipoCtaCode,
        padLeftZero(Math.round(Number(d.neto_pagar) * 100), 17),
        fechaIso,
        padRight(refLote, 21),
        '0',
      ].join('');
    });
    contenido = [encPab, ...detPab].join('\r\n');
  } else {
    // ACH_COLOMBIA plano estándar
    const encAch = [
      'RC',
      padLeftZero(nitClean, 15),
      padRight(empresa?.razon_social || 'EMPRESA', 40),
      fechaIso,
      padRight(refLote, 12),
      padLeftZero(pagables.length, 6),
      padLeftZero(Math.round(totalDispersion * 100), 18),
    ].join('|');
    const detAch = pagables.map((d, i) => {
      const info = getCuentaInfo(d);
      const tc = info.tipoCuenta.includes('CORRIENTE') ? 'CC' : 'CA';
      return [
        'DT',
        padLeftZero(i + 1, 5),
        padRight(info.emp.tipo_identificacion || 'CC', 2),
        padRight(info.emp.numero_identificacion || '0', 15),
        padRight(info.emp.nombre_completo || 'EMPLEADO', 40),
        padRight(info.codBanco, 6),
        tc,
        padRight(info.numCuenta || '', 20),
        padLeftZero(Math.round(Number(d.neto_pagar) * 100), 16),
        `${refLote}-${d.contrato?.codigo_contrato || ''}`,
      ].join('|');
    });
    contenido = [encAch, ...detAch].join('\r\n');
  }

  return {
    filename: `DISPERSION_${formato}_${periodo.anio}${String(periodo.mes).padStart(2, '0')}_P${periodo.numero_periodo}.${ext}`,
    formato,
    contenido,
    total_registros: pagables.length,
    total_dispersion: totalDispersion,
    sin_cuenta_bancaria: sinCuenta,
  };
}
