import { describe, it, expect, vi, beforeEach } from 'vitest';
import { BadRequestException } from '@nestjs/common';
import { CierreAnualService } from './cierre-anual.service.js';
import { EstadoAsiento, TipoComprobante } from '../asientos/entities/asiento.entity.js';
import { EstadoCierreEjercicio, TipoResultadoEjercicio } from './entities/cierre-ejercicio.entity.js';

describe('CierreAnualService — Motor de Cierre Anual NIIF (Sprint 11.2)', () => {
  let service: CierreAnualService;
  let mockCierreRepo: any;
  let mockPeriodoRepo: any;
  let mockAsientoRepo: any;
  let mockPucRepo: any;
  let mockAsientosService: any;
  let mockPeriodosService: any;
  let mockAuditoriaService: any;

  beforeEach(() => {
    mockCierreRepo = {
      find: vi.fn().mockResolvedValue([]),
      findOne: vi.fn().mockResolvedValue(null),
      create: vi.fn((data: any) => ({ id: 'cie-1', ...data })),
      save: vi.fn(async (data: any) => data),
    };
    mockPeriodoRepo = {
      findOne: vi.fn().mockResolvedValue(null),
    };
    mockAsientoRepo = {
      find: vi.fn().mockResolvedValue([]),
    };
    mockPucRepo = {
      findOne: vi.fn(async ({ where }: any) => {
        if (where.codigo === '590505') return { id: 'puc-5905', codigo: '590505', nombre: 'Ganancias y Pérdidas' };
        if (where.codigo === '360505') return { id: 'puc-3605', codigo: '360505', nombre: 'Utilidad del Ejercicio' };
        if (where.codigo === '361005') return { id: 'puc-3610', codigo: '361005', nombre: 'Pérdida del Ejercicio' };
        return null;
      }),
    };
    mockAsientosService = {
      create: vi.fn(async (dto: any) => ({
        id: 'asiento-cie-1',
        numero_comprobante: 'CIE-000001',
        ...dto,
      })),
    };
    mockPeriodosService = {
      cambiarEstadoPeriodo: vi.fn().mockResolvedValue({}),
    };
    mockAuditoriaService = {
      registrarLog: vi.fn().mockResolvedValue(null),
    };

    service = new CierreAnualService(
      mockCierreRepo,
      mockPeriodoRepo,
      mockAsientoRepo,
      mockPucRepo,
      mockAsientosService,
      mockPeriodosService,
      mockAuditoriaService,
    );
  });

  it('debe previsualizar cierre anual con UTILIDAD balanceada (Débitos == Créditos)', async () => {
    mockAsientoRepo.find.mockResolvedValue([
      {
        tipo_comprobante: TipoComprobante.DIA,
        estado: EstadoAsiento.CONTABILIZADO,
        lineas: [
          {
            cuenta: { id: 'c-41', codigo: '413505', nombre: 'Comercio al por mayor', exige_tercero: false },
            debito: 0,
            credito: 2000000,
          },
          {
            cuenta: { id: 'c-51', codigo: '510506', nombre: 'Sueldos', exige_tercero: false },
            debito: 800000,
            credito: 0,
          },
        ],
      },
    ]);

    const preview = await service.previsualizarCierreAnual('emp-1', 2026);
    expect(preview.total_ingresos).toBe(2000000);
    expect(preview.total_gastos_costos).toBe(800000);
    expect(preview.resultado_ejercicio).toBe(1200000);
    expect(preview.tipo_resultado).toBe(TipoResultadoEjercicio.UTILIDAD);
    expect(preview.cuentas_requeridas_ok).toBe(true);

    const sumDeb = preview.lineas_propuestas.reduce((a, l) => a + l.debito, 0);
    const sumCred = preview.lineas_propuestas.reduce((a, l) => a + l.credito, 0);
    expect(sumDeb).toBe(sumCred);
  });

  it('debe ejecutar el cierre anual CIE, sellar los 12 meses y registrar auditoría', async () => {
    mockAsientoRepo.find.mockResolvedValue([
      {
        tipo_comprobante: TipoComprobante.DIA,
        estado: EstadoAsiento.CONTABILIZADO,
        lineas: [
          {
            cuenta: { id: 'c-41', codigo: '413505', nombre: 'Ingresos', exige_tercero: false },
            debito: 0,
            credito: 1000000,
          },
          {
            cuenta: { id: 'c-51', codigo: '510506', nombre: 'Gastos', exige_tercero: false },
            debito: 1300000,
            credito: 0,
          },
        ],
      },
    ]);

    const res = await service.ejecutarCierreAnual(
      { empresa_id: 'emp-1', anio: 2026 },
      { id: 'usr-1', email: 'contador@pacyolo.com' },
    );

    expect(res.cierre.tipo_resultado).toBe(TipoResultadoEjercicio.PERDIDA);
    expect(res.cierre.resultado_ejercicio).toBe(-300000);
    expect(mockAsientosService.create).toHaveBeenCalledWith(
      expect.objectContaining({
        tipo_comprobante: TipoComprobante.CIE,
        fecha_contable: '2026-12-31',
        origen_sistema: 'CIERRE_ANUAL',
      }),
    );
    expect(mockPeriodosService.cambiarEstadoPeriodo).toHaveBeenCalledTimes(12);
    expect(mockAuditoriaService.registrarLog).toHaveBeenCalled();
  });

  it('debe impedir ejecutar un cierre anual duplicado si el año ya fue cerrado', async () => {
    mockCierreRepo.findOne.mockResolvedValue({
      id: 'cie-prev',
      anio: 2026,
      estado: EstadoCierreEjercicio.EJECUTADO,
    });

    await expect(
      service.ejecutarCierreAnual({ empresa_id: 'emp-1', anio: 2026 }),
    ).rejects.toThrow(BadRequestException);
  });
});
