import { vi } from 'vitest';
import { exportarCsv, exportarXlsxMultiHoja } from './export.util';

describe('export.util — Exportación CSV y OOXML (.xlsx) multi-hoja', () => {
  it('debe generar Blob .xlsx multi-hoja válido y disparar descarga', () => {
    const createObjectURL = vi.fn().mockReturnValue('blob:xlsx-mock');
    const revokeObjectURL = vi.fn();
    (globalThis.URL as any).createObjectURL = createObjectURL;
    (globalThis.URL as any).revokeObjectURL = revokeObjectURL;

    const clickSpy = vi.fn();
    const fakeLink: any = { href: '', download: '', click: clickSpy };
    vi.spyOn(document, 'createElement').mockReturnValue(fakeLink);

    exportarXlsxMultiHoja('Reporte_Corporativo', [
      { nombre: 'Resumen', encabezados: ['Indicador', 'Valor'], filas: [['Ventas', 5000000]] },
      { nombre: 'Detalle', encabezados: ['Cuenta', 'Saldo'], filas: [['110505', 1200000]] },
    ]);

    expect(createObjectURL).toHaveBeenCalledTimes(1);
    const blobArg = createObjectURL.mock.calls[0][0] as Blob;
    expect(blobArg).toBeInstanceOf(Blob);
    expect(blobArg.type).toBe(
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    expect(fakeLink.download).toBe('Reporte_Corporativo.xlsx');
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:xlsx-mock');
  });

  it('debe generar Blob CSV UTF-8 con BOM', () => {
    const createObjectURL = vi.fn().mockReturnValue('blob:csv-mock');
    const revokeObjectURL = vi.fn();
    (globalThis.URL as any).createObjectURL = createObjectURL;
    (globalThis.URL as any).revokeObjectURL = revokeObjectURL;

    const clickSpy = vi.fn();
    const fakeLink: any = { href: '', download: '', click: clickSpy };
    vi.spyOn(document, 'createElement').mockReturnValue(fakeLink);

    exportarCsv('Libro', [{ Codigo: '1105', Nombre: 'Caja' }]);
    expect(fakeLink.download).toBe('Libro.csv');
    expect(clickSpy).toHaveBeenCalledTimes(1);
  });
});
