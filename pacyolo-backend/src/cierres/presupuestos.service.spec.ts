import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ConflictException } from '@nestjs/common';
import { PresupuestosService } from './presupuestos.service.js';
import { EstadoPresupuesto } from './entities/presupuesto-contable.entity.js';

describe('PresupuestosService — Presupuestos vs Ejecución por Centro de Costos (Sprint 23)', () => {
  let service: PresupuestosService;
  let mockPresupuestoRepo: any;
  let mockLineaPresupRepo: any;
  let mockPucRepo: any;
  let mockAsientoLineaRepo: any;
  let mockAudit: any;

  const empresaId = 'emp-1';

  beforeEach(() => {
    mockPresupuestoRepo = {
      find: vi.fn().mockResolvedValue([]),
      findOne: vi.fn(),
      create: vi.fn((d: any) => ({ id: 'ppto-1', ...d })),
      save: vi.fn(async (d: any) => d),
      remove: vi.fn(),
    };
    mockLineaPresupRepo = {
      create: vi.fn((d: any) => d),
      delete: vi.fn(),
    };
    mockPucRepo = {
      find: vi.fn().mockResolvedValue([
        { id: 'cta-5105', empresa_id: empresaId, codigo: '510506', nombre: 'Sueldos Administración' },
        { id: 'cta-4135', empresa_id: empresaId, codigo: '413505', nombre: 'Comercio al por menor' },
      ]),
    };
    const mockQb: any = {
      innerJoin: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      andWhere: vi.fn().mockReturnThis(),
      select: vi.fn().mockReturnThis(),
      addSelect: vi.fn().mockReturnThis(),
      groupBy: vi.fn().mockReturnThis(),
      addGroupBy: vi.fn().mockReturnThis(),
      getRawMany: vi.fn().mockResolvedValue([
        { cuenta_id: 'cta-5105', centro_costo_id: 'cc-1', deb: '1200000', cred: '0' },
        { cuenta_id: 'cta-4135', centro_costo_id: 'cc-1', deb: '0', cred: '5500000' },
      ]),
    };
    mockAsientoLineaRepo = {
      createQueryBuilder: vi.fn(() => mockQb),
    };
    mockAudit = { registrarLog: vi.fn() };

    service = new PresupuestosService(
      mockPresupuestoRepo,
      mockLineaPresupRepo,
      mockPucRepo,
      mockAsientoLineaRepo,
      mockAudit,
    );
  });

  it('debe comparar ejecución real por centro de costos y exportar .xlsx multi-hoja', async () => {
    mockPresupuestoRepo.findOne.mockResolvedValue({
      id: 'ppto-1',
      empresa_id: empresaId,
      codigo: 'PPTO-2026-ADM',
      nombre: 'Administración 2026',
      anio: 2026,
      estado: EstadoPresupuesto.APROBADO,
      centro_costo_id: 'cc-1',
      centro_costo: { nombre: 'Administración' },
      total_anual: 12000000,
      lineas: [
        {
          cuenta_id: 'cta-5105',
          puc_codigo: '510506',
          puc_nombre: 'Sueldos Administración',
          mes_01: 1000000,
          mes_02: 1000000,
          total_anual: 12000000,
        },
        {
          cuenta_id: 'cta-4135',
          puc_codigo: '413505',
          puc_nombre: 'Comercio al por menor',
          mes_01: 2500000,
          mes_02: 2500000,
          total_anual: 60000000,
        },
      ],
    });

    const reporte = await service.obtenerEjecucionVsReal(empresaId, 'ppto-1', 1, 2);
    expect(reporte.lineas).toHaveLength(2);
    const gasto = reporte.lineas[0];
    expect(gasto.presupuestado_periodo).toBe(2000000);
    expect(gasto.ejecutado_real).toBe(1200000);
    expect(gasto.variacion).toBe(800000);
    expect(gasto.semaforo).toBe('OPTIMO');

    const ingreso = reporte.lineas[1];
    expect(ingreso.ejecutado_real).toBe(5500000);
    expect(ingreso.semaforo).toBe('CUMPLIDO');

    const xlsx = await service.exportarEjecucionXlsx(empresaId, 'ppto-1', 1, 2);
    expect(xlsx.filename).toContain('PPTO-2026-ADM');
    expect(xlsx.buffer[0]).toBe(0x50);
  });

  it('debe bloquear eliminación de presupuesto aprobado o en uso', async () => {
    mockPresupuestoRepo.findOne.mockResolvedValue({
      id: 'ppto-1',
      empresa_id: empresaId,
      codigo: 'PPTO-2026-ADM',
      estado: EstadoPresupuesto.APROBADO,
      en_uso: true,
    });

    await expect(service.eliminar(empresaId, 'ppto-1')).rejects.toThrow(ConflictException);
  });
});
