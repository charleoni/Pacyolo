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
