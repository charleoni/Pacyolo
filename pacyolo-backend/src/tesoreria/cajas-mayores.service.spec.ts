import { describe, it, expect, beforeEach, vi } from 'vitest';
import { BadRequestException } from '@nestjs/common';
import { CajasMayoresService } from './cajas-mayores.service.js';

describe('CajasMayoresService — Turnos POS, Cuadre Z y Traslados (Sprint 19.2)', () => {
  let service: CajasMayoresService;
  let mockCajaRepo: any;
  let mockTurnoRepo: any;
  let mockTrasladoRepo: any;
  let mockPucRepo: any;
  let mockAsientosService: any;
  let mockAuditoriaService: any;
  let mockDataSource: any;

  beforeEach(() => {
    mockCajaRepo = {
      find: vi.fn().mockResolvedValue([]),
      findOne: vi.fn(),
      create: vi.fn((d) => ({ ...d })),
      save: vi.fn((d) => Promise.resolve({ id: d.id || 'cm-1', ...d })),
      remove: vi.fn(),
    };
    mockTurnoRepo = {
      find: vi.fn().mockResolvedValue([]),
      findOne: vi.fn(),
      count: vi.fn().mockResolvedValue(0),
      create: vi.fn((d) => ({ ...d })),
      save: vi.fn((d) => Promise.resolve({ id: d.id || 'tur-1', ...d })),
      createQueryBuilder: vi.fn().mockReturnValue({
        where: vi.fn().mockReturnThis(),
        select: vi.fn().mockReturnThis(),
        addSelect: vi.fn().mockReturnThis(),
        groupBy: vi.fn().mockReturnThis(),
        getRawMany: vi.fn().mockResolvedValue([{ caja_id: 'cm-1', conteo: 2 }]),
      }),
    };
    mockTrasladoRepo = {
      find: vi.fn().mockResolvedValue([]),
      findOne: vi.fn(),
      count: vi.fn().mockResolvedValue(0),
      create: vi.fn((d) => ({ ...d })),
      save: vi.fn((d) => Promise.resolve({ id: d.id || 'trs-1', ...d })),
    };
    mockPucRepo = {
      findOne: vi.fn(),
    };
    mockAsientosService = {
      create: vi.fn().mockResolvedValue({ id: 'asiento-1' }),
      anular: vi.fn().mockResolvedValue({}),
    };
    mockAuditoriaService = {
      registrarLog: vi.fn().mockResolvedValue({}),
    };
    mockDataSource = {
      query: vi.fn().mockResolvedValue([]),
    };

    service = new CajasMayoresService(
      mockCajaRepo,
      mockTurnoRepo,
      mockTrasladoRepo,
      mockPucRepo,
      mockAsientosService,
      mockAuditoriaService,
      mockDataSource,
    );
  });

  it('debe impedir eliminar Caja Mayor con turnos históricos (en_uso)', async () => {
    mockCajaRepo.findOne.mockResolvedValue({ id: 'cm-1', nombre: 'Caja Principal' });
    mockTurnoRepo.count.mockResolvedValue(3);

    await expect(service.eliminarCaja('emp-1', 'cm-1')).rejects.toThrow(BadRequestException);
  });

  it('debe contabilizar Traslado entre Caja y Banco en partida doble y auditoría', async () => {
    mockPucRepo.findOne
      .mockResolvedValueOnce({ id: 'cta-caja', codigo: '11050501', permite_movimiento: true })
      .mockResolvedValueOnce({ id: 'cta-banco', codigo: '11100501', permite_movimiento: true });

    const trs = await service.crearTraslado('emp-1', {
      fecha_traslado: '2026-12-08',
      cuenta_origen_id: 'cta-caja',
      cuenta_destino_id: 'cta-banco',
      monto: 1200000,
      concepto: 'Consignación ventas del día',
    });

    expect(mockAsientosService.create).toHaveBeenCalledTimes(1);
    expect(trs.codigo_traslado).toBe('TRS-0001');
  });
});
