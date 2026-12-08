export const CUENTAS_EXCLUIDAS_1001_PREFIJOS = [
  '5105', // Salarios y gastos de personal (reportados en Formato 2276)
  '5205', // Gastos de personal ventas (reportados en Formato 2276)
  '5160', // Depreciaciones administrativas (sin erogación a tercero)
  '5260', // Depreciaciones ventas
  '5165', // Amortizaciones
  '5265',
  '5199', // Provisiones / deterioros
  '5299',
];

const MAPEO_TIPO_DOCUMENTO_DIAN: Record<string, string> = {
  RC: '11',
  REGISTRO_CIVIL: '11',
  '11': '11',
  TI: '12',
  TARJETA_IDENTIDAD: '12',
  '12': '12',
  CC: '13',
  CEDULA: '13',
  CEDULA_CIUDADANIA: '13',
  '13': '13',
  TE: '21',
  '21': '21',
  CE: '22',
  CEDULA_EXTRANJERIA: '22',
  '22': '22',
  NIT: '31',
  '31': '31',
  PA: '41',
  PP: '41',
  PASAPORTE: '41',
  '41': '41',
  DIE: '42',
  '42': '42',
  CUANTIAS_MENORES: '43',
  '43': '43',
  PEP: '47',
  PPT: '47',
  '47': '47',
};

export function mapearTipoDocumentoDian(
  tipo?: string | null,
  numero?: string | null,
  dv?: number | string | null,
): string {
  const num = String(numero || '').trim();
  if (num === '222222222') return '43';
  const norm = String(tipo || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '_');
  if (norm && MAPEO_TIPO_DOCUMENTO_DIAN[norm]) {
    return MAPEO_TIPO_DOCUMENTO_DIAN[norm];
  }
  if (dv !== undefined && dv !== null && String(dv).trim() !== '') {
    return '31';
  }
  return '13';
}

export interface TerceroDemograficoDian {
  tipo_identificacion?: string | null;
  tipo_persona?: string | null;
  numero_identificacion?: string | null;
  digito_verificacion?: number | string | null;
  razon_social?: string | null;
  nombre_completo?: string | null;
  primer_nombre?: string | null;
  otros_nombres?: string | null;
  primer_apellido?: string | null;
  segundo_apellido?: string | null;
  direccion?: string | null;
  pais_codigo?: string | null;
  departamento_codigo?: string | null;
  codigo_municipio?: string | null;
}

export function desglosarNombresTerceroDian(t: TerceroDemograficoDian) {
  const tdoc = mapearTipoDocumentoDian(
    t.tipo_identificacion,
    t.numero_identificacion,
    t.digito_verificacion,
  );
  const esJuridica =
    tdoc === '31' ||
    tdoc === '43' ||
    String(t.tipo_persona || '').toUpperCase() === 'JURIDICA';

  if (esJuridica) {
    return {
      tipo_documento_dian: tdoc,
      primer_apellido: '',
      segundo_apellido: '',
      primer_nombre: '',
      otros_nombres: '',
      razon_social: (t.razon_social || t.nombre_completo || '').trim(),
    };
  }

  let apl1 = (t.primer_apellido || '').trim();
  let apl2 = (t.segundo_apellido || '').trim();
  let nom1 = (t.primer_nombre || '').trim();
  let nom2 = (t.otros_nombres || '').trim();

  if (!apl1 && !nom1 && t.nombre_completo) {
    const partes = t.nombre_completo.trim().split(/\s+/).filter(Boolean);
    if (partes.length === 1) {
      nom1 = partes[0];
    } else if (partes.length === 2) {
      nom1 = partes[0];
      apl1 = partes[1];
    } else if (partes.length === 3) {
      nom1 = partes[0];
      apl1 = partes[1];
      apl2 = partes[2];
    } else if (partes.length >= 4) {
      nom1 = partes[0];
      nom2 = partes.slice(1, partes.length - 2).join(' ');
      apl1 = partes[partes.length - 2];
      apl2 = partes[partes.length - 1];
    }
  }

  return {
    tipo_documento_dian: tdoc,
    primer_apellido: apl1,
    segundo_apellido: apl2,
    primer_nombre: nom1,
    otros_nombres: nom2,
    razon_social: '',
  };
}

export function normalizarPaisDian(pais?: string | null): string {
  const p = String(pais || 'CO').trim().toUpperCase();
  if (!p || p === 'CO' || p === 'COL' || p === 'COLOMBIA') return '169';
  if (/^\d{3}$/.test(p)) return p;
  const tabla: Record<string, string> = {
    US: '249',
    USA: '249',
    ES: '245',
    ESP: '245',
    MX: '493',
    MEX: '493',
    EC: '239',
    ECU: '239',
    PE: '589',
    PER: '589',
    PA: '580',
    PAN: '580',
    VE: '850',
    VEN: '850',
  };
  return tabla[p] || '169';
}

export function extraerDeptoYMunicipioDian(depto?: string | null, municipio?: string | null) {
  const munClean = String(municipio || '11001').replace(/\D/g, '');
  const mun5 = munClean.length >= 5 ? munClean.slice(0, 5) : '11001';
  const deptoClean = String(depto || '').replace(/\D/g, '');
  const dpto2 = deptoClean.length >= 2 ? deptoClean.slice(0, 2) : mun5.slice(0, 2);
  const mun3 = mun5.slice(2, 5);
  return {
    departamento: dpto2,
    municipio: mun3,
    municipio_dane_5: mun5,
  };
}

export const SUGERENCIAS_MAPEOS_EXOGENA_1001 = [
  { prefijo: '5110', formato_dian: '1001', concepto_dian: '5002', tipo_valor: 'DEBITO_NETO', descripcion: 'Honorarios (5002)' },
  { prefijo: '5120', formato_dian: '1001', concepto_dian: '5005', tipo_valor: 'DEBITO_NETO', descripcion: 'Arrendamientos (5005)' },
  { prefijo: '5135', formato_dian: '1001', concepto_dian: '5004', tipo_valor: 'DEBITO_NETO', descripcion: 'Servicios Generales (5004)' },
  { prefijo: '5145', formato_dian: '1001', concepto_dian: '5004', tipo_valor: 'DEBITO_NETO', descripcion: 'Mantenimiento y Reparaciones (5004)' },
  { prefijo: '5195', formato_dian: '1001', concepto_dian: '5016', tipo_valor: 'DEBITO_NETO', descripcion: 'Otros Costos y Gastos (5016)' },
  { prefijo: '6135', formato_dian: '1001', concepto_dian: '5007', tipo_valor: 'DEBITO_NETO', descripcion: 'Compra Activos Movibles / Costo Ventas (5007)' },
  { prefijo: '5305', formato_dian: '1001', concepto_dian: '5006', tipo_valor: 'DEBITO_NETO', descripcion: 'Intereses y Rendimientos Financieros (5006)' },
  { prefijo: '4135', formato_dian: '1007', concepto_dian: '4001', tipo_valor: 'CREDITO_NETO', descripcion: 'Ingresos Brutos Actividades Ordinarias (4001)' },
  { prefijo: '4210', formato_dian: '1007', concepto_dian: '4002', tipo_valor: 'CREDITO_NETO', descripcion: 'Otros Ingresos Brutos (4002)' },
];

export const VERSION_FORMATO_RES_000162: Record<string, { version: string; tag: string }> = {
  '1001': { version: '10', tag: 'pagos' },
  '1003': { version: '7', tag: 'retenciones' },
  '1005': { version: '7', tag: 'ivad' },
  '1006': { version: '8', tag: 'ivag' },
  '1007': { version: '9', tag: 'ingresos' },
  '1008': { version: '7', tag: 'cxc' },
  '1009': { version: '7', tag: 'cxp' },
  '1010': { version: '9', tag: 'socios' },
  '1011': { version: '6', tag: 'declaraciones' },
  '1012': { version: '7', tag: 'saldos' },
  '2276': { version: '4', tag: 'cert' },
};

function escXml(val: any): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function construirXmlExogenaRes000162(
  anio: number,
  formato: string,
  filas: Array<Record<string, any>>,
): string {
  const meta = VERSION_FORMATO_RES_000162[formato] || { version: '1', tag: 'registro' };
  const totalPrincipal = filas.reduce((acc, f) => acc + Number(f.valor_principal || 0), 0);
  const hoy = new Date().toISOString().slice(0, 10);

  const nodos = filas
    .map((f) => {
      const comunes = [
        `cpt="${escXml(f.concepto)}"`,
        `tdoc="${escXml(f.tipo_documento)}"`,
        `nid="${escXml(f.numero_documento)}"`,
        ...(f.dv ? [`dv="${escXml(f.dv)}"`] : []),
        ...(f.primer_apellido ? [`apl1="${escXml(f.primer_apellido)}"`] : []),
        ...(f.segundo_apellido ? [`apl2="${escXml(f.segundo_apellido)}"`] : []),
        ...(f.primer_nombre ? [`nom1="${escXml(f.primer_nombre)}"`] : []),
        ...(f.otros_nombres ? [`nom2="${escXml(f.otros_nombres)}"`] : []),
        ...(f.razon_social_o_nombre && !f.primer_apellido && !f.primer_nombre
          ? [`raz="${escXml(f.razon_social_o_nombre)}"`]
          : []),
        ...(f.direccion ? [`dir="${escXml(f.direccion)}"`] : []),
        ...(f.departamento ? [`dpto="${escXml(f.departamento)}"`] : []),
        `mun="${escXml(f.municipio_codigo_3 || String(f.municipio_dane || '11001').slice(2, 5))}"`,
        `pais="${escXml(f.pais || '169')}"`,
      ];

      let especificos: string[] = [];
      if (formato === '1001') {
        especificos = [
          `pago="${Math.round(Number(f.valor_principal || 0))}"`,
          `pnd="${Math.round(Number(f.valor_no_deducible || 0))}"`,
          `ivamd="${Math.round(Number(f.valor_iva_costo || 0))}"`,
          `ivamnd="0"`,
          `retp="${Math.round(Number(f.valor_retencion_o_iva || 0))}"`,
          `reta="${Math.round(Number(f.valor_reteiva || 0))}"`,
        ];
      } else if (formato === '1003') {
        especificos = [
          `val="${Math.round(Number(f.valor_retencion_o_iva || 0))}"`,
          `ret="${Math.round(Number(f.valor_principal || 0))}"`,
        ];
      } else if (formato === '1005' || formato === '1006') {
        especificos = [
          `imp="${Math.round(Number(f.valor_principal || 0))}"`,
          `impd="${Math.round(Number(f.valor_iva_costo || 0))}"`,
          ...(formato === '1006' ? [`incc="${Math.round(Number(f.valor_retencion_o_iva || 0))}"`] : []),
        ];
      } else if (formato === '1007') {
        especificos = [
          `ing="${Math.round(Number(f.valor_principal || 0))}"`,
          `dev="${Math.round(Number(f.valor_no_deducible || 0))}"`,
        ];
      } else if (formato === '2276') {
        especificos = [
          `paga="${Math.round(Number(f.valor_principal || 0))}"`,
          `auxt="${Math.round(Number(f.auxilio_transporte || 0))}"`,
          `ces="${Math.round(Number(f.cesantias_intereses || 0))}"`,
          `apo="${Math.round(Number(f.aportes_salud || 0))}"`,
          `apop="${Math.round(Number(f.aportes_pension_fsp || 0))}"`,
          `ret="${Math.round(Number(f.valor_retencion_o_iva || 0))}"`,
        ];
      } else {
        especificos = [
          `sal="${Math.round(Number(f.valor_principal || 0))}"`,
          `val="${Math.round(Number(f.valor_principal || 0))}"`,
        ];
      }

      return `  <${meta.tag} ${[...comunes, ...especificos].join(' ')} />`;
    })
    .join('\n');

  return [
    '<?xml version="1.0" encoding="ISO-8859-1"?>',
    '<mas xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">',
    '  <Cab>',
    `    <Ano>${anio}</Ano>`,
    '    <CodCpt>1</CodCpt>',
    `    <Formato>${escXml(formato)}</Formato>`,
    `    <Version>${meta.version}</Version>`,
    '    <NumEnvio>1</NumEnvio>',
    `    <FecEnvio>${hoy}T00:00:00</FecEnvio>`,
    `    <FecInicial>${anio}-01-01</FecInicial>`,
    `    <FecFinal>${anio}-12-31</FecFinal>`,
    `    <ValorTotal>${Math.round(totalPrincipal)}</ValorTotal>`,
    `    <CantReg>${filas.length}</CantReg>`,
    '  </Cab>',
    nodos,
    '</mas>',
  ].join('\n');
}
