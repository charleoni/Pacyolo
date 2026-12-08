import * as crypto from 'crypto';
import * as zlib from 'zlib';
import { Empresa } from '../empresas/entities/empresa.entity.js';
import { NominaDetalle, NominaPeriodo } from './entities/nomina-liquidacion.entity.js';

function escapeXml(val: string | number | null | undefined): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function f2(n: number | null | undefined): string {
  return Number(n || 0).toFixed(2);
}

function splitNombre(emp: any): {
  primerApellido: string;
  segundoApellido: string;
  primerNombre: string;
  otrosNombres: string;
} {
  if (emp?.primer_apellido || emp?.primer_nombre) {
    return {
      primerApellido: emp.primer_apellido || 'APELLIDO',
      segundoApellido: emp.segundo_apellido || '',
      primerNombre: emp.primer_nombre || 'NOMBRE',
      otrosNombres: emp.otros_nombres || '',
    };
  }
  const parts = String(emp?.nombre_completo || 'EMPLEADO')
    .trim()
    .split(/\s+/);
  if (parts.length === 1) return { primerApellido: parts[0], segundoApellido: '', primerNombre: parts[0], otrosNombres: '' };
  if (parts.length === 2) return { primerApellido: parts[1], segundoApellido: '', primerNombre: parts[0], otrosNombres: '' };
  if (parts.length === 3) return { primerApellido: parts[1], segundoApellido: parts[2], primerNombre: parts[0], otrosNombres: '' };
  return { primerApellido: parts[2], segundoApellido: parts[3], primerNombre: parts[0], otrosNombres: parts[1] };
}

export interface DianSoftwareConfig {
  ambiente?: string;
  prefijoNe?: string;
  prefijoNa?: string;
  softwareId?: string | null;
  softwarePin?: string | null;
  testsetId?: string | null;
  privateKeyPem?: string | null;
}

/**
 * CUNE oficial DIAN Resolución 000013 / Anexo Técnico v1.0 (SHA-384 de 96 caracteres hexadecimales):
 * NumNE + FecGen + HorGen + ValDev + ValDed + ValTolNE + NitNE + DocEmp + TipoXML + SoftwarePIN + TipAmb
 */
export function calcularCuneOficialRes000013(params: {
  numeroDocumento: string;
  fechaGen: string;
  horaGen: string;
  devengadoTotal: number;
  deducidoTotal: number;
  comprobanteTotal: number;
  empresaNit: string;
  empleadoDocumento: string;
  tipoXml: '102' | '103';
  softwarePin: string;
  ambiente: string;
}): string {
  const cadena = [
    params.numeroDocumento,
    params.fechaGen,
    params.horaGen,
    f2(params.devengadoTotal),
    f2(params.deducidoTotal),
    f2(params.comprobanteTotal),
    params.empresaNit,
    params.empleadoDocumento,
    params.tipoXml,
    params.softwarePin,
    params.ambiente,
  ].join('');
  return crypto.createHash('sha384').update(cadena, 'utf8').digest('hex');
}

function construirBloqueSignatureXades(xmlSinFirma: string, privateKeyPem?: string | null): {
  bloqueFirma: string;
  modoFirma: 'FIRMADO_CERTIFICADO_REAL' | 'XMLDSIG_CANONICAL_PRUEBAS';
} {
  const digest = crypto.createHash('sha256').update(xmlSinFirma, 'utf8').digest('base64');
  let sigValue = '';
  let modoFirma: 'FIRMADO_CERTIFICADO_REAL' | 'XMLDSIG_CANONICAL_PRUEBAS' = 'XMLDSIG_CANONICAL_PRUEBAS';

  if (privateKeyPem && privateKeyPem.includes('PRIVATE KEY')) {
    try {
      const signer = crypto.createSign('RSA-SHA256');
      signer.update(xmlSinFirma, 'utf8');
      sigValue = signer.sign(privateKeyPem, 'base64');
      modoFirma = 'FIRMADO_CERTIFICADO_REAL';
    } catch {
      sigValue = crypto.createHmac('sha256', 'PACYOLO-XADES-SIM').update(digest).digest('base64');
    }
  } else {
    sigValue = crypto.createHmac('sha256', 'PACYOLO-XADES-SIM').update(digest).digest('base64');
  }

  const bloqueFirma = `  <ext:UBLExtensions xmlns:ext="urn:oasis:names:specification:ubl:schema:xsd:CommonExtensionComponents-2">
    <ext:UBLExtension>
      <ext:ExtensionContent>
        <ds:Signature xmlns:ds="http://www.w3.org/2000/09/xmldsig#" Id="xmldsig-pacyolo">
          <ds:SignedInfo>
            <ds:CanonicalizationMethod Algorithm="http://www.w3.org/TR/2001/REC-xml-c14n-20010315"/>
            <ds:SignatureMethod Algorithm="http://www.w3.org/2001/04/xmldsig-more#rsa-sha256"/>
            <ds:Reference URI="">
              <ds:Transforms>
                <ds:Transform Algorithm="http://www.w3.org/2000/09/xmldsig#enveloped-signature"/>
              </ds:Transforms>
              <ds:DigestMethod Algorithm="http://www.w3.org/2001/04/xmlenc#sha256"/>
              <ds:DigestValue>${digest}</ds:DigestValue>
            </ds:Reference>
          </ds:SignedInfo>
          <ds:SignatureValue>${sigValue}</ds:SignatureValue>
        </ds:Signature>
      </ext:ExtensionContent>
    </ext:UBLExtension>
  </ext:UBLExtensions>`;

  return { bloqueFirma, modoFirma };
}

export interface ResumenConsolidadoDetalle {
  contrato: any;
  dias_trabajados: number;
  sueldo_basico_periodo: number;
  auxilio_transporte_periodo: number;
  horas_extras_diurnas_valor: number;
  horas_extras_nocturnas_valor: number;
  recargos_nocturnos_festivos_valor: number;
  comisiones_bonificaciones: number;
  otros_devengos_no_salariales: number;
  valor_incapacidades_licencias: number;
  valor_vacaciones: number;
  total_devengado: number;
  deduccion_salud: number;
  deduccion_pension: number;
  deduccion_fsp: number;
  deduccion_retefuente: number;
  otras_deducciones: number;
  total_deducido: number;
  neto_pagar: number;
}

export function consolidarDetallesMensualesDian(detalles: NominaDetalle[]): ResumenConsolidadoDetalle[] {
  const porContrato = new Map<string, ResumenConsolidadoDetalle>();

  for (const d of detalles) {
    const existing = porContrato.get(d.contrato_id);
    if (!existing) {
      porContrato.set(d.contrato_id, {
        contrato: d.contrato,
        dias_trabajados: Number(d.dias_trabajados || 0),
        sueldo_basico_periodo: Number(d.sueldo_basico_periodo || 0),
        auxilio_transporte_periodo: Number(d.auxilio_transporte_periodo || 0),
        horas_extras_diurnas_valor: Number(d.horas_extras_diurnas_valor || 0),
        horas_extras_nocturnas_valor: Number(d.horas_extras_nocturnas_valor || 0),
        recargos_nocturnos_festivos_valor: Number(d.recargos_nocturnos_festivos_valor || 0),
        comisiones_bonificaciones: Number(d.comisiones_bonificaciones || 0),
        otros_devengos_no_salariales: Number(d.otros_devengos_no_salariales || 0),
        valor_incapacidades_licencias: Number(d.valor_incapacidades_licencias || 0),
        valor_vacaciones: Number(d.valor_vacaciones || 0),
        total_devengado: Number(d.total_devengado || 0),
        deduccion_salud: Number(d.deduccion_salud || 0),
        deduccion_pension: Number(d.deduccion_pension || 0),
        deduccion_fsp: Number(d.deduccion_fsp || 0),
        deduccion_retefuente: Number(d.deduccion_retefuente || 0),
        otras_deducciones: Number(d.otras_deducciones || 0),
        total_deducido: Number(d.total_deducido || 0),
        neto_pagar: Number(d.neto_pagar || 0),
      });
    } else {
      existing.dias_trabajados = Math.min(30, existing.dias_trabajados + Number(d.dias_trabajados || 0));
      existing.sueldo_basico_periodo += Number(d.sueldo_basico_periodo || 0);
      existing.auxilio_transporte_periodo += Number(d.auxilio_transporte_periodo || 0);
      existing.horas_extras_diurnas_valor += Number(d.horas_extras_diurnas_valor || 0);
      existing.horas_extras_nocturnas_valor += Number(d.horas_extras_nocturnas_valor || 0);
      existing.recargos_nocturnos_festivos_valor += Number(d.recargos_nocturnos_festivos_valor || 0);
      existing.comisiones_bonificaciones += Number(d.comisiones_bonificaciones || 0);
      existing.otros_devengos_no_salariales += Number(d.otros_devengos_no_salariales || 0);
      existing.valor_incapacidades_licencias += Number(d.valor_incapacidades_licencias || 0);
      existing.valor_vacaciones += Number(d.valor_vacaciones || 0);
      existing.total_devengado += Number(d.total_devengado || 0);
      existing.deduccion_salud += Number(d.deduccion_salud || 0);
      existing.deduccion_pension += Number(d.deduccion_pension || 0);
      existing.deduccion_fsp += Number(d.deduccion_fsp || 0);
      existing.deduccion_retefuente += Number(d.deduccion_retefuente || 0);
      existing.otras_deducciones += Number(d.otras_deducciones || 0);
      existing.total_deducido += Number(d.total_deducido || 0);
      existing.neto_pagar += Number(d.neto_pagar || 0);
    }
  }

  return Array.from(porContrato.values());
}

/**
 * Genera XML oficial DIAN <NominaIndividual TipoXML="102"> completo según Anexo Técnico v1.0
 */
export function generarXmlNominaIndividual102(params: {
  empresa: Partial<Empresa> | null;
  periodo: Pick<NominaPeriodo, 'anio' | 'mes' | 'fecha_inicio' | 'fecha_fin' | 'fecha_pago' | 'frecuencia'>;
  detalle: ResumenConsolidadoDetalle;
  prefijo?: string;
  consecutivo: string | number;
  fechaGen?: string;
  horaGen?: string;
  config?: DianSoftwareConfig;
}) {
  const { empresa, periodo, detalle } = params;
  const ctr = detalle.contrato || {};
  const emp = ctr.empleado || {};
  const cfg = params.config || {};

  const ambiente = cfg.ambiente || '2';
  const prefijo = params.prefijo || cfg.prefijoNe || 'NE';
  const consecutivo = String(params.consecutivo);
  const numeroDocumento = `${prefijo}${consecutivo}`;
  const fechaGen = params.fechaGen || new Date(periodo.fecha_fin || new Date()).toISOString().split('T')[0];
  const horaGen = params.horaGen || '12:00:00-05:00';
  const empresaNit = String(empresa?.nit || '900000000').replace(/[^0-9]/g, '');
  const dv = String((empresa as any)?.dv ?? (empresa as any)?.digito_verificacion ?? '0');
  const softwareId = cfg.softwareId || '00000000-0000-0000-0000-000000000000';
  const softwarePin = cfg.softwarePin || '12345';
  const docEmpleado = String(emp.numero_identificacion || '0');

  const cune = calcularCuneOficialRes000013({
    numeroDocumento,
    fechaGen,
    horaGen,
    devengadoTotal: detalle.total_devengado,
    deducidoTotal: detalle.total_deducido,
    comprobanteTotal: detalle.neto_pagar,
    empresaNit,
    empleadoDocumento: docEmpleado,
    tipoXml: '102',
    softwarePin,
    ambiente,
  });

  const softwareSc = crypto
    .createHash('sha384')
    .update(`${softwareId}${softwarePin}${numeroDocumento}`, 'utf8')
    .digest('hex');

  const qrUrl = `https://catalogo-vpfe.dian.gov.co/document/searchqr?documentkey=${cune}`;
  const nombres = splitNombre(emp);
  const fechaIngreso = ctr.fecha_ingreso
    ? new Date(ctr.fecha_ingreso).toISOString().split('T')[0]
    : fechaGen;
  const fechaIni = new Date(periodo.fecha_inicio || fechaGen).toISOString().split('T')[0];
  const fechaFin = new Date(periodo.fecha_fin || fechaGen).toISOString().split('T')[0];
  const fechaPago = new Date(periodo.fecha_pago || fechaFin).toISOString().split('T')[0];
  const tipoContratoCod =
    String(ctr.tipo_contrato).toUpperCase() === 'TERMINO_FIJO'
      ? '1'
      : String(ctr.tipo_contrato).toUpperCase() === 'TERMINO_INDEFINIDO'
        ? '2'
        : String(ctr.tipo_contrato).toUpperCase() === 'OBRA_LABOR'
          ? '3'
          : String(ctr.tipo_contrato).toUpperCase().includes('APRENDIZAJE')
            ? '4'
            : '5';
  const periodoNominaCod = periodo.frecuencia === 'QUINCENAL' ? '4' : '5';

  const xmlBody = `<NominaIndividual xmlns="dian:gov:co:facturaelectronica:NominaIndividual" xmlns:xs="http://www.w3.org/2001/XMLSchema-instance" xmlns:ds="http://www.w3.org/2000/09/xmldsig#" SchemaLocation="" Version="V1.0: Documento Soporte de Pago de Nómina Electrónica">
__SIGNATURE_PLACEHOLDER__
  <Novedad CUNE="${cune}">false</Novedad>
  <Periodo FechaIngreso="${fechaIngreso}"${ctr.fecha_retiro ? ` FechaRetiro="${new Date(ctr.fecha_retiro).toISOString().split('T')[0]}"` : ''} FechaLiquidacionInicio="${fechaIni}" FechaLiquidacionFin="${fechaFin}" TiempoLaborado="${detalle.dias_trabajados}" FechaGen="${fechaGen}"/>
  <NumeroSecuenciaXML CodigoTrabajador="${escapeXml(ctr.codigo_contrato || docEmpleado)}" Prefijo="${escapeXml(prefijo)}" Consecutivo="${escapeXml(consecutivo)}" Numero="${escapeXml(numeroDocumento)}"/>
  <LugarGeneracionXML Pais="CO" DepartamentoEstado="${escapeXml(emp.departamento_codigo || '11')}" MunicipioCiudad="${escapeXml(empresa?.codigo_municipio || emp.codigo_municipio || '11001')}" Idioma="es"/>
  <ProveedorXML RazonSocial="${escapeXml(empresa?.razon_social || 'PACYOLO ERP')}" NIT="${empresaNit}" DV="${dv}" SoftwareID="${escapeXml(softwareId)}" SoftwareSC="${softwareSc}"/>
  <CodigoQR>${escapeXml(qrUrl)}</CodigoQR>
  <InformacionGeneral Version="V1.0: Documento Soporte de Pago de Nómina Electrónica" Ambiente="${ambiente}" TipoXML="102" CUNE="${cune}" EncripCUNE="CUNE-SHA384" FechaGen="${fechaGen}" HoraGen="${horaGen}" PeriodoNomina="${periodoNominaCod}" TipoMoneda="COP" TRM="0"/>
  <Notas>Nómina electrónica generada por PACYOLO ERP (${periodo.anio}-${String(periodo.mes).padStart(2, '0')})</Notas>
  <Empleador RazonSocial="${escapeXml(empresa?.razon_social || 'EMPRESA')}" NIT="${empresaNit}" DV="${dv}" Pais="CO" DepartamentoEstado="11" MunicipioCiudad="${escapeXml(empresa?.codigo_municipio || '11001')}" Direccion="${escapeXml(empresa?.direccion || 'Colombia')}"/>
  <Trabajador TipoTrabajador="01" SubTipoTrabajador="00" AltoRiesgoPension="false" TipoDocumento="13" NumeroDocumento="${escapeXml(docEmpleado)}" PrimerApellido="${escapeXml(nombres.primerApellido)}" SegundoApellido="${escapeXml(nombres.segundoApellido)}" PrimerNombre="${escapeXml(nombres.primerNombre)}" OtrosNombres="${escapeXml(nombres.otrosNombres)}" LugarTrabajoPais="CO" LugarTrabajoDepartamentoEstado="${escapeXml(emp.departamento_codigo || '11')}" LugarTrabajoMunicipioCiudad="${escapeXml(emp.codigo_municipio || '11001')}" LugarTrabajoDireccion="${escapeXml(emp.direccion || 'Colombia')}" SalarioIntegral="${Boolean(ctr.es_salario_integral)}" TipoContrato="${tipoContratoCod}" Sueldo="${f2(ctr.salario_basico || detalle.sueldo_basico_periodo)}" CodigoTrabajador="${escapeXml(ctr.codigo_contrato || '')}"/>
  <Pago Forma="1" Metodo="10" Banco="${escapeXml(ctr.banco_pago_nombre || emp.banco_nombre || 'TRANSFERENCIA')}" TipoCuenta="${escapeXml(ctr.tipo_cuenta_pago || emp.tipo_cuenta_bancaria || 'AHORROS')}" NumeroCuenta="${escapeXml(ctr.numero_cuenta_pago || emp.numero_cuenta_bancaria || '')}"/>
  <FechasPagos>
    <FechaPago>${fechaPago}</FechaPago>
  </FechasPagos>
  <Devengados>
    <Basico DiasTrabajados="${detalle.dias_trabajados}" SueldoTrabajado="${f2(detalle.sueldo_basico_periodo)}"/>
    <Transporte AuxilioTransporte="${f2(detalle.auxilio_transporte_periodo)}"/>${detalle.horas_extras_diurnas_valor > 0 ? `\n    <HEDs><HED Cantidad="1" Porcentaje="25.00" Pago="${f2(detalle.horas_extras_diurnas_valor)}"/></HEDs>` : ''}${detalle.horas_extras_nocturnas_valor > 0 ? `\n    <HENs><HEN Cantidad="1" Porcentaje="75.00" Pago="${f2(detalle.horas_extras_nocturnas_valor)}"/></HENs>` : ''}${detalle.recargos_nocturnos_festivos_valor > 0 ? `\n    <HRNs><HRN Cantidad="1" Porcentaje="35.00" Pago="${f2(detalle.recargos_nocturnos_festivos_valor)}"/></HRNs>` : ''}${detalle.valor_vacaciones > 0 ? `\n    <Vacaciones><VacacionesComunes Cantidad="1" Pago="${f2(detalle.valor_vacaciones)}"/></Vacaciones>` : ''}${detalle.valor_incapacidades_licencias > 0 ? `\n    <Incapacidades><Incapacidad Cantidad="1" Tipo="1" Pago="${f2(detalle.valor_incapacidades_licencias)}"/></Incapacidades>` : ''}${detalle.comisiones_bonificaciones > 0 ? `\n    <Comisiones><Comision>${f2(detalle.comisiones_bonificaciones)}</Comision></Comisiones>` : ''}${detalle.otros_devengos_no_salariales > 0 ? `\n    <Bonificaciones><Bonificacion BonificacionNS="${f2(detalle.otros_devengos_no_salariales)}"/></Bonificaciones>` : ''}
  </Devengados>
  <Deducciones>
    <Salud Porcentaje="4.00" Deduccion="${f2(detalle.deduccion_salud)}"/>
    <FondoPension Porcentaje="4.00" Deduccion="${f2(detalle.deduccion_pension)}"/>${detalle.deduccion_fsp > 0 ? `\n    <FondoSP Porcentaje="1.00" Deduccion="${f2(detalle.deduccion_fsp)}"/>` : ''}${detalle.deduccion_retefuente > 0 ? `\n    <RetencionFuente>${f2(detalle.deduccion_retefuente)}</RetencionFuente>` : ''}${detalle.otras_deducciones > 0 ? `\n    <OtrasDeducciones><OtraDeduccion>${f2(detalle.otras_deducciones)}</OtraDeduccion></OtrasDeducciones>` : ''}
  </Deducciones>
  <Redondeo>0.00</Redondeo>
  <DevengadosTotal>${f2(detalle.total_devengado)}</DevengadosTotal>
  <DeduccionesTotal>${f2(detalle.total_deducido)}</DeduccionesTotal>
  <ComprobanteTotal>${f2(detalle.neto_pagar)}</ComprobanteTotal>
</NominaIndividual>`;

  const cleanForHash = xmlBody.replace('__SIGNATURE_PLACEHOLDER__\n', '');
  const { bloqueFirma, modoFirma } = construirBloqueSignatureXades(cleanForHash, cfg.privateKeyPem);
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n${xmlBody.replace('__SIGNATURE_PLACEHOLDER__', bloqueFirma)}`;

  return { numeroDocumento, cune, qrUrl, xml, modoFirma };
}

/**
 * Genera XML <NominaIndividualDeAjuste TipoXML="103"> (TipoNota 1 = Reemplazar, 2 = Eliminar)
 */
export function generarXmlNominaAjuste103(params: {
  empresa: Partial<Empresa> | null;
  periodo: Pick<NominaPeriodo, 'anio' | 'mes' | 'fecha_inicio' | 'fecha_fin' | 'fecha_pago' | 'frecuencia'>;
  detalle: ResumenConsolidadoDetalle;
  tipoNota: 1 | 2;
  numeroPred: string;
  cunePred: string;
  fechaGenPred: string;
  prefijo?: string;
  consecutivo: string | number;
  motivo?: string;
  config?: DianSoftwareConfig;
}) {
  const { empresa, periodo, detalle, tipoNota } = params;
  const ctr = detalle.contrato || {};
  const emp = ctr.empleado || {};
  const cfg = params.config || {};

  const ambiente = cfg.ambiente || '2';
  const prefijo = params.prefijo || cfg.prefijoNa || 'NA';
  const consecutivo = String(params.consecutivo);
  const numeroDocumento = `${prefijo}${consecutivo}`;
  const fechaGen = new Date().toISOString().split('T')[0];
  const horaGen = '12:00:00-05:00';
  const empresaNit = String(empresa?.nit || '900000000').replace(/[^0-9]/g, '');
  const dv = String((empresa as any)?.dv ?? (empresa as any)?.digito_verificacion ?? '0');
  const softwareId = cfg.softwareId || '00000000-0000-0000-0000-000000000000';
  const softwarePin = cfg.softwarePin || '12345';
  const docEmpleado = tipoNota === 2 ? '0' : String(emp.numero_identificacion || '0');

  const valDev = tipoNota === 2 ? 0 : detalle.total_devengado;
  const valDed = tipoNota === 2 ? 0 : detalle.total_deducido;
  const valTol = tipoNota === 2 ? 0 : detalle.neto_pagar;

  const cune = calcularCuneOficialRes000013({
    numeroDocumento,
    fechaGen,
    horaGen,
    devengadoTotal: valDev,
    deducidoTotal: valDed,
    comprobanteTotal: valTol,
    empresaNit,
    empleadoDocumento: docEmpleado,
    tipoXml: '103',
    softwarePin,
    ambiente,
  });

  const softwareSc = crypto
    .createHash('sha384')
    .update(`${softwareId}${softwarePin}${numeroDocumento}`, 'utf8')
    .digest('hex');

  const qrUrl = `https://catalogo-vpfe.dian.gov.co/document/searchqr?documentkey=${cune}`;
  const nombres = splitNombre(emp);
  const fechaFin = new Date(periodo.fecha_fin || fechaGen).toISOString().split('T')[0];

  const cuerpoNota =
    tipoNota === 2
      ? `  <Eliminar>
    <EliminandoPredecesor NumeroPred="${escapeXml(params.numeroPred)}" CUNEPred="${escapeXml(params.cunePred)}" FechaGenPred="${escapeXml(params.fechaGenPred)}"/>
    <NumeroSecuenciaXML Prefijo="${escapeXml(prefijo)}" Consecutivo="${escapeXml(consecutivo)}" Numero="${escapeXml(numeroDocumento)}"/>
    <LugarGeneracionXML Pais="CO" DepartamentoEstado="11" MunicipioCiudad="${escapeXml(empresa?.codigo_municipio || '11001')}" Idioma="es"/>
    <ProveedorXML RazonSocial="${escapeXml(empresa?.razon_social || 'PACYOLO ERP')}" NIT="${empresaNit}" DV="${dv}" SoftwareID="${escapeXml(softwareId)}" SoftwareSC="${softwareSc}"/>
    <CodigoQR>${escapeXml(qrUrl)}</CodigoQR>
    <InformacionGeneral Version="V1.0: Nota de Ajuste de Documento Soporte de Pago de Nómina Electrónica" Ambiente="${ambiente}" TipoXML="103" CUNE="${cune}" EncripCUNE="CUNE-SHA384" FechaGen="${fechaGen}" HoraGen="${horaGen}"/>
    <Notas>${escapeXml(params.motivo || 'Eliminación de nómina electrónica predecesora')}</Notas>
    <Empleador RazonSocial="${escapeXml(empresa?.razon_social || 'EMPRESA')}" NIT="${empresaNit}" DV="${dv}" Pais="CO" DepartamentoEstado="11" MunicipioCiudad="${escapeXml(empresa?.codigo_municipio || '11001')}" Direccion="${escapeXml(empresa?.direccion || 'Colombia')}"/>
  </Eliminar>`
      : `  <Reemplazar>
    <ReemplazandoPredecesor NumeroPred="${escapeXml(params.numeroPred)}" CUNEPred="${escapeXml(params.cunePred)}" FechaGenPred="${escapeXml(params.fechaGenPred)}"/>
    <Periodo FechaIngreso="${ctr.fecha_ingreso ? new Date(ctr.fecha_ingreso).toISOString().split('T')[0] : fechaGen}" FechaLiquidacionInicio="${new Date(periodo.fecha_inicio || fechaGen).toISOString().split('T')[0]}" FechaLiquidacionFin="${fechaFin}" TiempoLaborado="${detalle.dias_trabajados}" FechaGen="${fechaGen}"/>
    <NumeroSecuenciaXML CodigoTrabajador="${escapeXml(ctr.codigo_contrato || docEmpleado)}" Prefijo="${escapeXml(prefijo)}" Consecutivo="${escapeXml(consecutivo)}" Numero="${escapeXml(numeroDocumento)}"/>
    <LugarGeneracionXML Pais="CO" DepartamentoEstado="11" MunicipioCiudad="${escapeXml(empresa?.codigo_municipio || '11001')}" Idioma="es"/>
    <ProveedorXML RazonSocial="${escapeXml(empresa?.razon_social || 'PACYOLO ERP')}" NIT="${empresaNit}" DV="${dv}" SoftwareID="${escapeXml(softwareId)}" SoftwareSC="${softwareSc}"/>
    <CodigoQR>${escapeXml(qrUrl)}</CodigoQR>
    <InformacionGeneral Version="V1.0: Nota de Ajuste de Documento Soporte de Pago de Nómina Electrónica" Ambiente="${ambiente}" TipoXML="103" CUNE="${cune}" EncripCUNE="CUNE-SHA384" FechaGen="${fechaGen}" HoraGen="${horaGen}" PeriodoNomina="5" TipoMoneda="COP" TRM="0"/>
    <Notas>${escapeXml(params.motivo || 'Reemplazo de nómina electrónica por corrección')}</Notas>
    <Empleador RazonSocial="${escapeXml(empresa?.razon_social || 'EMPRESA')}" NIT="${empresaNit}" DV="${dv}" Pais="CO" DepartamentoEstado="11" MunicipioCiudad="${escapeXml(empresa?.codigo_municipio || '11001')}" Direccion="${escapeXml(empresa?.direccion || 'Colombia')}"/>
    <Trabajador TipoTrabajador="01" SubTipoTrabajador="00" AltoRiesgoPension="false" TipoDocumento="13" NumeroDocumento="${escapeXml(docEmpleado)}" PrimerApellido="${escapeXml(nombres.primerApellido)}" SegundoApellido="${escapeXml(nombres.segundoApellido)}" PrimerNombre="${escapeXml(nombres.primerNombre)}" OtrosNombres="${escapeXml(nombres.otrosNombres)}" LugarTrabajoPais="CO" LugarTrabajoDepartamentoEstado="11" LugarTrabajoMunicipioCiudad="11001" LugarTrabajoDireccion="${escapeXml(emp.direccion || 'Colombia')}" SalarioIntegral="${Boolean(ctr.es_salario_integral)}" TipoContrato="2" Sueldo="${f2(ctr.salario_basico || detalle.sueldo_basico_periodo)}"/>
    <Pago Forma="1" Metodo="10"/>
    <FechasPagos><FechaPago>${fechaFin}</FechaPago></FechasPagos>
    <Devengados><Basico DiasTrabajados="${detalle.dias_trabajados}" SueldoTrabajado="${f2(detalle.sueldo_basico_periodo)}"/><Transporte AuxilioTransporte="${f2(detalle.auxilio_transporte_periodo)}"/></Devengados>
    <Deducciones><Salud Porcentaje="4.00" Deduccion="${f2(detalle.deduccion_salud)}"/><FondoPension Porcentaje="4.00" Deduccion="${f2(detalle.deduccion_pension)}"/></Deducciones>
    <Redondeo>0.00</Redondeo>
    <DevengadosTotal>${f2(valDev)}</DevengadosTotal>
    <DeduccionesTotal>${f2(valDed)}</DeduccionesTotal>
    <ComprobanteTotal>${f2(valTol)}</ComprobanteTotal>
  </Reemplazar>`;

  const xmlBody = `<NominaIndividualDeAjuste xmlns="dian:gov:co:facturaelectronica:NominaIndividualDeAjuste" xmlns:ds="http://www.w3.org/2000/09/xmldsig#" SchemaLocation="" Version="V1.0: Nota de Ajuste de Documento Soporte de Pago de Nómina Electrónica">
__SIGNATURE_PLACEHOLDER__
  <TipoNota>${tipoNota}</TipoNota>
${cuerpoNota}
</NominaIndividualDeAjuste>`;

  const cleanForHash = xmlBody.replace('__SIGNATURE_PLACEHOLDER__\n', '');
  const { bloqueFirma, modoFirma } = construirBloqueSignatureXades(cleanForHash, cfg.privateKeyPem);
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n${xmlBody.replace('__SIGNATURE_PLACEHOLDER__', bloqueFirma)}`;

  return { numeroDocumento, cune, qrUrl, xml, modoFirma };
}

/**
 * Empaqueta múltiples XML en un archivo ZIP PKZIP válido en memoria (sin dependencias externas)
 */
export function construirZipArchivosDian(archivos: Array<{ nombre: string; contenido: string }>): Buffer {
  const localChunks: Buffer[] = [];
  const centralChunks: Buffer[] = [];
  let offset = 0;

  for (const file of archivos) {
    const nameBuf = Buffer.from(file.nombre, 'utf8');
    const dataBuf = Buffer.from(file.contenido, 'utf8');
    const compressed = zlib.deflateRawSync(dataBuf);
    const crc = crc32(dataBuf);

    const localHeader = Buffer.alloc(30 + nameBuf.length);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0, 6);
    localHeader.writeUInt16LE(8, 8); // deflate
    localHeader.writeUInt16LE(0, 10);
    localHeader.writeUInt16LE(0, 12);
    localHeader.writeUInt32LE(crc >>> 0, 14);
    localHeader.writeUInt32LE(compressed.length, 18);
    localHeader.writeUInt32LE(dataBuf.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);
    nameBuf.copy(localHeader, 30);

    const centralHeader = Buffer.alloc(46 + nameBuf.length);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0, 8);
    centralHeader.writeUInt16LE(8, 10);
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0, 14);
    centralHeader.writeUInt32LE(crc >>> 0, 16);
    centralHeader.writeUInt32LE(compressed.length, 20);
    centralHeader.writeUInt32LE(dataBuf.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);
    nameBuf.copy(centralHeader, 46);

    localChunks.push(localHeader, compressed);
    centralChunks.push(centralHeader);
    offset += localHeader.length + compressed.length;
  }

  const centralSize = centralChunks.reduce((acc, b) => acc + b.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(archivos.length, 8);
  eocd.writeUInt16LE(archivos.length, 10);
  eocd.writeUInt32LE(centralSize, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localChunks, ...centralChunks, eocd]);
}

function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export function construirSobreSoapDian(params: {
  zipBase64: string;
  nombreZip: string;
  ambiente: string;
  testsetId?: string | null;
}) {
  const esPruebas = params.ambiente !== '1';
  const accion = esPruebas && params.testsetId ? 'SendTestSetAsync' : 'SendNominaSync';
  const endpoint =
    esPruebas
      ? 'https://vpfe-hab.dian.gov.co/WcfDianCustomerServices.svc'
      : 'https://vpfe.dian.gov.co/WcfDianCustomerServices.svc';

  const body =
    accion === 'SendTestSetAsync'
      ? `<wcf:SendTestSetAsync>
        <wcf:fileName>${escapeXml(params.nombreZip)}</wcf:fileName>
        <wcf:contentFile>${params.zipBase64}</wcf:contentFile>
        <wcf:testSetId>${escapeXml(params.testsetId || '')}</wcf:testSetId>
      </wcf:SendTestSetAsync>`
      : `<wcf:SendNominaSync>
        <wcf:fileName>${escapeXml(params.nombreZip)}</wcf:fileName>
        <wcf:contentFile>${params.zipBase64}</wcf:contentFile>
      </wcf:SendNominaSync>`;

  const soapEnvelope = `<?xml version="1.0" encoding="UTF-8"?>
<soap:Envelope xmlns:soap="http://www.w3.org/2003/05/soap-envelope" xmlns:wcf="http://wcf.dian.colombia">
  <soap:Header/>
  <soap:Body>
    ${body}
  </soap:Body>
</soap:Envelope>`;

  return { accion, endpoint, soapEnvelope };
}
