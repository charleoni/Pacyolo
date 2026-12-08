/**
 * Utilidad transversal para exportar tablas/reportes del ERP a archivo CSV compatible con Excel (UTF-8 con BOM).
 */
export function exportarCsv(
  nombreArchivo: string,
  objetos: Array<Record<string, any>>,
): void;
export function exportarCsv(
  nombreArchivo: string,
  encabezados: string[],
  filas: Array<Array<string | number | null | undefined>>,
): void;
export function exportarCsv(
  nombreArchivo: string,
  encabezadosOrObjetos: string[] | Array<Record<string, any>>,
  filasArg?: Array<Array<string | number | null | undefined>>,
): void {
  const escapingObjects = !filasArg && encabezadosOrObjetos.length > 0 && typeof encabezadosOrObjetos[0] === 'object' && !Array.isArray(encabezadosOrObjetos[0]);
  let encabezados: string[];
  let filas: Array<Array<string | number | null | undefined>>;

  if (escapingObjects) {
    const objs = encabezadosOrObjetos as Array<Record<string, any>>;
    encabezados = Object.keys(objs[0]);
    filas = objs.map((obj) => encabezados.map((k) => obj[k]));
  } else if (!filasArg) {
    encabezados = [];
    filas = [];
  } else {
    encabezados = encabezadosOrObjetos as string[];
    filas = filasArg;
  }

  const escapar = (val: string | number | null | undefined): string => {
    const str = val === null || val === undefined ? '' : String(val);
    return `"${str.replace(/"/g, '""')}"`;
  };

  const contenido = [
    encabezados.map(escapar).join(','),
    ...filas.map((f) => f.map(escapar).join(',')),
  ].join('\n');

  const blob = new Blob(['\uFEFF' + contenido], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = nombreArchivo.endsWith('.csv') ? nombreArchivo : `${nombreArchivo}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

export interface HojaXlsx {
  nombre: string;
  encabezados: string[];
  filas: Array<Array<string | number | boolean | null | undefined>>;
}

function escaparXmlXlsx(val: string): string {
  return val
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function colExcel(indice0: number): string {
  let n = indice0 + 1;
  let s = '';
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

function limpiarHojaNombre(nombre: string, usadas: Set<string>, idx: number): string {
  let base = (nombre || `Hoja${idx + 1}`).replace(/[\\/*?:[\]]/g, ' ').trim().slice(0, 28);
  if (!base) base = `Hoja${idx + 1}`;
  let cand = base;
  let c = 2;
  while (usadas.has(cand.toLowerCase())) {
    const suf = `_${c++}`;
    cand = `${base.slice(0, 31 - suf.length)}${suf}`;
  }
  usadas.add(cand.toLowerCase());
  return cand;
}

function crc32Bytes(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    crc ^= data[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function zipStoreBytes(files: Array<{ name: string; bytes: Uint8Array }>): Uint8Array {
  const enc = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const f of files) {
    const nameBytes = enc.encode(f.name);
    const data = f.bytes;
    const crc = crc32Bytes(data);

    const lh = new Uint8Array(30);
    const lv = new DataView(lh.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true);
    lv.setUint16(8, 0, true); // stored
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    localParts.push(lh, nameBytes, data);

    const ch = new Uint8Array(46);
    const cv = new DataView(ch.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, offset, true);
    centralParts.push(ch, nameBytes);

    offset += lh.length + nameBytes.length + data.length;
  }

  const centralSize = centralParts.reduce((s, p) => s + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);

  const totalLen = offset + centralSize + eocd.length;
  const out = new Uint8Array(totalLen);
  let pos = 0;
  for (const p of localParts) {
    out.set(p, pos);
    pos += p.length;
  }
  for (const p of centralParts) {
    out.set(p, pos);
    pos += p.length;
  }
  out.set(eocd, pos);
  return out;
}

/**
 * Exportación nativa OOXML (.xlsx) multi-hoja en navegador sin dependencias externas.
 */
export function exportarXlsxMultiHoja(nombreArchivo: string, hojasInput: HojaXlsx[]): void {
  const hojas = hojasInput.length > 0 ? hojasInput : [{ nombre: 'Datos', encabezados: ['Sin datos'], filas: [] }];
  const usadas = new Set<string>();
  const nombres = hojas.map((h, i) => limpiarHojaNombre(h.nombre, usadas, i));
  const enc = new TextEncoder();

  const sheetXml = (hoja: HojaXlsx): string => {
    const numCols = Math.max(hoja.encabezados.length, ...hoja.filas.map((f) => f.length), 1);
    const anchos = new Array<number>(numCols).fill(12);
    hoja.encabezados.forEach((h, i) => {
      anchos[i] = Math.min(48, Math.max(anchos[i], String(h ?? '').length + 4));
    });
    hoja.filas.forEach((f) => {
      f.forEach((v, i) => {
        const len = String(v ?? '').length + 3;
        if (len > anchos[i]) anchos[i] = Math.min(48, len);
      });
    });

    const colsXml = anchos
      .map((w, idx) => `<col min="${idx + 1}" max="${idx + 1}" width="${w}" customWidth="1"/>`)
      .join('');
    const rows: string[] = [];

    if (hoja.encabezados.length > 0) {
      const cells = hoja.encabezados
        .map(
          (h, cIdx) =>
            `<c r="${colExcel(cIdx)}1" t="inlineStr" s="1"><is><t>${escaparXmlXlsx(String(h ?? ''))}</t></is></c>`,
        )
        .join('');
      rows.push(`<row r="1">${cells}</row>`);
    }

    const rowOffset = hoja.encabezados.length > 0 ? 2 : 1;
    hoja.filas.forEach((f, rIdx) => {
      const rNum = rowOffset + rIdx;
      const cells = f
        .map((val, cIdx) => {
          if (val === null || val === undefined || val === '') return '';
          const ref = `${colExcel(cIdx)}${rNum}`;
          if (typeof val === 'number' && Number.isFinite(val)) {
            return `<c r="${ref}"><v>${val}</v></c>`;
          }
          if (typeof val === 'boolean') {
            return `<c r="${ref}" t="b"><v>${val ? 1 : 0}</v></c>`;
          }
          return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${escaparXmlXlsx(String(val))}</t></is></c>`;
        })
        .filter(Boolean)
        .join('');
      rows.push(`<row r="${rNum}">${cells}</row>`);
    });

    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <cols>${colsXml}</cols>
  <sheetData>${rows.join('')}</sheetData>
</worksheet>`;
  };

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  ${nombres.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}
</Types>`;

  const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>${nombres.map((n, i) => `<sheet name="${escaparXmlXlsx(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets>
</workbook>`;

  const wbRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${nombres.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}
  <Relationship Id="rId${nombres.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="2">
    <font><sz val="11"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
  </fonts>
  <fills count="3">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF1E293B"/></patternFill></fill>
  </fills>
  <borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="2">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>
  </cellXfs>
</styleSheet>`;

  const files: Array<{ name: string; bytes: Uint8Array }> = [
    { name: '[Content_Types].xml', bytes: enc.encode(contentTypesXml) },
    { name: '_rels/.rels', bytes: enc.encode(rootRels) },
    { name: 'xl/workbook.xml', bytes: enc.encode(workbookXml) },
    { name: 'xl/_rels/workbook.xml.rels', bytes: enc.encode(wbRelsXml) },
    { name: 'xl/styles.xml', bytes: enc.encode(stylesXml) },
    ...hojas.map((h, i) => ({
      name: `xl/worksheets/sheet${i + 1}.xml`,
      bytes: enc.encode(sheetXml(h)),
    })),
  ];

  const zip = zipStoreBytes(files);
  const blob = new Blob([zip as unknown as BlobPart], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = nombreArchivo.endsWith('.xlsx') ? nombreArchivo : `${nombreArchivo}.xlsx`;
  link.click();
  URL.revokeObjectURL(url);
}
