import * as crypto from 'crypto';
import { FacturaVenta } from './entities/factura-venta.entity.js';
import { ResolucionDian } from './entities/resolucion-dian.entity.js';
import { Empresa } from '../empresas/entities/empresa.entity.js';

function esc(v: string | number | null | undefined): string {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function f2(n: number | null | undefined): string {
  return Number(n || 0).toFixed(2);
}

/**
 * CUFE oficial DIAN Anexo Técnico UBL 2.1 (SHA-384, 96 chars hex).
 * Funciona tanto en modo Producción/Habilitación como en modo SIN_AUTORIZACION (clave técnica local).
 */
export function calcularCufeDianUbl(params: {
  numeroFactura: string;
  fechaEmision: string;
  horaEmision: string;
  subtotalSinImpuestos: number;
  valorIva: number;
  valorInc: number;
  valorIca?: number;
  totalFactura: number;
  nitEmisor: string;
  docAdquiriente: string;
  claveTecnica?: string | null;
  ambiente?: string | null;
}): string {
  const clTec = (params.claveTecnica || '').trim() || 'NO-CLTEC-SIN-AUTORIZACION';
  const tipoAmb = params.ambiente === 'PRODUCCION' ? '1' : '2';
  const cadena = [
    params.numeroFactura,
    params.fechaEmision,
    params.horaEmision,
    f2(params.subtotalSinImpuestos),
    '01',
    f2(params.valorIva),
    '04',
    f2(params.valorInc),
    '03',
    f2(params.valorIca || 0),
    f2(params.totalFactura),
    params.nitEmisor.replace(/\D/g, '') || '0',
    params.docAdquiriente.replace(/\D/g, '') || '222222222222',
    clTec,
    tipoAmb,
  ].join('');

  return crypto.createHash('sha384').update(cadena, 'utf8').digest('hex');
}

export function generarQrDianUrl(cufe: string, ambiente?: string | null): string {
  const host =
    ambiente === 'PRODUCCION'
      ? 'https://catalogo-vpfe.dian.gov.co/document/searchqr'
      : 'https://catalogo-vpfe-hab.dian.gov.co/document/searchqr';
  return `${host}?documentkey=${cufe}`;
}

export function construirXmlUbl21Factura(params: {
  factura: FacturaVenta;
  empresa: Partial<Empresa> | null;
  resolucion?: Partial<ResolucionDian> | null;
  cufe: string;
  qrUrl: string;
}): { xml: string; xmlHash: string } {
  const { factura, empresa, resolucion, cufe, qrUrl } = params;
  const nitEmisor = String(empresa?.nit || '900000000').replace(/\D/g, '') || '900000000';
  const dvEmisor = empresa?.dv || '0';
  const razonEmisor = empresa?.razon_social || 'EMPRESA EMISORA PACYOLO';
  const cli = factura.cliente;
  const docAdq = String(cli?.numero_identificacion || '222222222222');
  const nombreAdq = cli?.razon_social || cli?.nombre_completo || 'CONSUMIDOR FINAL';
  const fechaFac = String(factura.fecha_emision).slice(0, 10);
  const horaFac = '12:00:00-05:00';
  const subtotalNeto = Number((Number(factura.subtotal || 0) - Number(factura.total_descuentos || 0)).toFixed(2));
  const totalIva = Number(factura.total_iva || 0);
  const totalInc = Number(factura.total_inc || 0);
  const totalConImp = Number((subtotalNeto + totalIva + totalInc).toFixed(2));
  const tipoAmb = resolucion?.ambiente === 'PRODUCCION' ? '1' : '2';
  const numRes = resolucion?.numero_resolucion || 'SIN-AUTORIZACION-LOCAL';
  const prefijo = resolucion?.prefijo || (factura.consecutivo.split('-')[0] || 'FAC');
  const swId = resolucion?.software_id || 'PACYOLO-ERP-LOCAL';
  const swPin = resolucion?.software_pin || '00000';
  const swSecCode = crypto.createHash('sha384').update(`${swId}${swPin}${factura.consecutivo}`).digest('hex');

  const lineasXml = (factura.lineas || [])
    .map((lin, idx) => {
      const baseLin = Number((Number(lin.subtotal || 0) - Number((lin as any).monto_descuento || 0)).toFixed(2));
      const ivaLin = Number(lin.monto_iva || 0);
      const incLin = Number(lin.monto_inc || 0);
      const codArt = lin.articulo?.codigo || `ITEM-${idx + 1}`;
      const nomArt = lin.articulo?.nombre || 'Producto / Servicio';
      return `  <cac:InvoiceLine>
    <cbc:ID>${idx + 1}</cbc:ID>
    <cbc:InvoicedQuantity unitCode="94">${Number(lin.cantidad || 1).toFixed(4)}</cbc:InvoicedQuantity>
    <cbc:LineExtensionAmount currencyID="COP">${f2(baseLin)}</cbc:LineExtensionAmount>
    <cac:TaxTotal>
      <cbc:TaxAmount currencyID="COP">${f2(ivaLin + incLin)}</cbc:TaxAmount>
      <cac:TaxSubtotal>
        <cbc:TaxableAmount currencyID="COP">${f2(baseLin)}</cbc:TaxableAmount>
        <cbc:TaxAmount currencyID="COP">${f2(ivaLin)}</cbc:TaxAmount>
        <cac:TaxCategory>
          <cbc:Percent>${f2(lin.tarifa_iva)}</cbc:Percent>
          <cac:TaxScheme>
            <cbc:ID>01</cbc:ID>
            <cbc:Name>IVA</cbc:Name>
          </cac:TaxScheme>
        </cac:TaxCategory>
      </cac:TaxSubtotal>
    </cac:TaxTotal>
    <cac:Item>
      <cbc:Description>${esc(nomArt)}${lin.presentacion_nombre ? ' [' + esc(lin.presentacion_nombre) + ']' : ''}</cbc:Description>
      <cac:StandardItemIdentification>
        <cbc:ID schemeID="999">${esc(codArt)}</cbc:ID>
      </cac:StandardItemIdentification>
    </cac:Item>
    <cac:Price>
      <cbc:PriceAmount currencyID="COP">${f2(lin.precio_unitario)}</cbc:PriceAmount>
      <cbc:BaseQuantity unitCode="94">1.0000</cbc:BaseQuantity>
    </cac:Price>
  </cac:InvoiceLine>`;
    })
    .join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2"
         xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2"
         xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2"
         xmlns:ext="urn:oasis:names:specification:ubl:schema:xsd:CommonExtensionComponents-2"
         xmlns:sts="dian:gov:co:facturaelectronica:Structures-2-1">
  <ext:UBLExtensions>
    <ext:UBLExtension>
      <ext:ExtensionContent>
        <sts:DianExtensions>
          <sts:InvoiceControl>
            <sts:InvoiceAuthorization>${esc(numRes)}</sts:InvoiceAuthorization>
            <sts:AuthorizationPeriod>
              <cbc:StartDate>${esc(resolucion?.fecha_vigencia_desde || fechaFac)}</cbc:StartDate>
              <cbc:EndDate>${esc(resolucion?.fecha_vigencia_hasta || fechaFac)}</cbc:EndDate>
            </sts:AuthorizationPeriod>
            <sts:AuthorizedInvoices>
              <sts:Prefix>${esc(prefijo)}</sts:Prefix>
              <sts:From>${resolucion?.rango_desde || 1}</sts:From>
              <sts:To>${resolucion?.rango_hasta || 999999}</sts:To>
            </sts:AuthorizedInvoices>
          </sts:InvoiceControl>
          <sts:InvoiceSource>
            <cbc:IdentificationCode listAgencyID="6" listID="ISO 3166-1">CO</cbc:IdentificationCode>
          </sts:InvoiceSource>
          <sts:SoftwareProvider>
            <sts:ProviderID schemeID="${esc(dvEmisor)}" schemeName="31">${esc(nitEmisor)}</sts:ProviderID>
            <sts:SoftwareID>${esc(swId)}</sts:SoftwareID>
          </sts:SoftwareProvider>
          <sts:SoftwareSecurityCode>${swSecCode}</sts:SoftwareSecurityCode>
          <sts:QRCode>${esc(qrUrl)}</sts:QRCode>
        </sts:DianExtensions>
      </ext:ExtensionContent>
    </ext:UBLExtension>
  </ext:UBLExtensions>
  <cbc:UBLVersionID>UBL 2.1</cbc:UBLVersionID>
  <cbc:CustomizationID>10</cbc:CustomizationID>
  <cbc:ProfileID>DIAN 2.1: Factura Electrónica de Venta</cbc:ProfileID>
  <cbc:ProfileExecutionID>${tipoAmb}</cbc:ProfileExecutionID>
  <cbc:ID>${esc(factura.consecutivo)}</cbc:ID>
  <cbc:UUID schemeID="${tipoAmb}" schemeName="CUFE-SHA384">${cufe}</cbc:UUID>
  <cbc:IssueDate>${fechaFac}</cbc:IssueDate>
  <cbc:IssueTime>${horaFac}</cbc:IssueTime>
  <cbc:InvoiceTypeCode>01</cbc:InvoiceTypeCode>
  <cbc:DocumentCurrencyCode>COP</cbc:DocumentCurrencyCode>
  <cbc:LineCountNumeric>${factura.lineas?.length || 0}</cbc:LineCountNumeric>
  <cac:AccountingSupplierParty>
    <cbc:AdditionalAccountID>1</cbc:AdditionalAccountID>
    <cac:Party>
      <cac:PartyTaxScheme>
        <cbc:RegistrationName>${esc(razonEmisor)}</cbc:RegistrationName>
        <cbc:CompanyID schemeID="${esc(dvEmisor)}" schemeName="31">${esc(nitEmisor)}</cbc:CompanyID>
        <cac:TaxScheme><cbc:ID>01</cbc:ID><cbc:Name>IVA</cbc:Name></cac:TaxScheme>
      </cac:PartyTaxScheme>
    </cac:Party>
  </cac:AccountingSupplierParty>
  <cac:AccountingCustomerParty>
    <cbc:AdditionalAccountID>${cli?.tipo_persona === 'JURIDICA' ? '1' : '2'}</cbc:AdditionalAccountID>
    <cac:Party>
      <cac:PartyTaxScheme>
        <cbc:RegistrationName>${esc(nombreAdq)}</cbc:RegistrationName>
        <cbc:CompanyID schemeName="${cli?.tipo_identificacion === 'NIT' ? '31' : '13'}">${esc(docAdq)}</cbc:CompanyID>
        <cac:TaxScheme><cbc:ID>ZZ</cbc:ID><cbc:Name>No aplica</cbc:Name></cac:TaxScheme>
      </cac:PartyTaxScheme>
    </cac:Party>
  </cac:AccountingCustomerParty>
  <cac:PaymentMeans>
    <cbc:ID>${factura.condicion_pago === 'CREDITO' ? '2' : '1'}</cbc:ID>
    <cbc:PaymentMeansCode>${factura.medio_pago === 'EFECTIVO' ? '10' : '47'}</cbc:PaymentMeansCode>
    <cbc:PaymentDueDate>${esc(factura.fecha_vencimiento || fechaFac)}</cbc:PaymentDueDate>
  </cac:PaymentMeans>
  <cac:TaxTotal>
    <cbc:TaxAmount currencyID="COP">${f2(totalIva)}</cbc:TaxAmount>
    <cac:TaxSubtotal>
      <cbc:TaxableAmount currencyID="COP">${f2(subtotalNeto)}</cbc:TaxableAmount>
      <cbc:TaxAmount currencyID="COP">${f2(totalIva)}</cbc:TaxAmount>
      <cac:TaxCategory>
        <cac:TaxScheme><cbc:ID>01</cbc:ID><cbc:Name>IVA</cbc:Name></cac:TaxScheme>
      </cac:TaxCategory>
    </cac:TaxSubtotal>
  </cac:TaxTotal>
  <cac:LegalMonetaryTotal>
    <cbc:LineExtensionAmount currencyID="COP">${f2(subtotalNeto)}</cbc:LineExtensionAmount>
    <cbc:TaxExclusiveAmount currencyID="COP">${f2(subtotalNeto)}</cbc:TaxableAmount>
    <cbc:TaxInclusiveAmount currencyID="COP">${f2(totalConImp)}</cbc:TaxInclusiveAmount>
    <cbc:PayableAmount currencyID="COP">${f2(factura.total_factura)}</cbc:PayableAmount>
  </cac:LegalMonetaryTotal>
${lineasXml}
</Invoice>`;

  const xmlHash = crypto.createHash('sha256').update(xml, 'utf8').digest('hex');
  return { xml, xmlHash };
}
