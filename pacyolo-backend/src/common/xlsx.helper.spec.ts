import { describe, it, expect } from 'vitest';
import { generarBufferXlsxMultiHoja } from './xlsx.helper.js';

describe('XlsxHelper — Generador nativo OOXML (.xlsx) multi-hoja (Sprint 23)', () => {
  it('debe generar un buffer ZIP/OOXML válido con múltiples hojas y cabecera PK', () => {
    const buffer = generarBufferXlsxMultiHoja([
      {
        nombre: 'Resumen/Gerencial*1',
        encabezados: ['Concepto', 'Valor'],
        filas: [
          ['Ingresos Totales', 15000000],
          ['Gastos Operativos', 4500000],
          ['Activo', true],
        ],
      },
      {
        nombre: 'Detalle',
        encabezados: ['Código', 'Nombre & Descripción', 'Saldo'],
        filas: [['110505', 'Caja General <Principal>', 2500000]],
      },
    ]);

    expect(Buffer.isBuffer(buffer)).toBe(true);
    expect(buffer.length).toBeGreaterThan(300);
    // Firma ZIP local file header PK\x03\x04
    expect(buffer[0]).toBe(0x50);
    expect(buffer[1]).toBe(0x4b);
    expect(buffer[2]).toBe(0x03);
    expect(buffer[3]).toBe(0x04);
    // Directorio central incluye las hojas XML
    const str = buffer.toString('latin1');
    expect(str).toContain('xl/workbook.xml');
    expect(str).toContain('xl/worksheets/sheet1.xml');
    expect(str).toContain('xl/worksheets/sheet2.xml');
    expect(str).toContain('[Content_Types].xml');
  });
});
