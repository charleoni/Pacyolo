import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ConflictException } from '@nestjs/common';
import { DiferidosService } from './diferidos.service.js';
import { EstadoDiferido } from './entities/diferido-amortizable.entity.js';

describe('DiferidosService — Amortización Automática Grupo 17 & LIFO (Sprint 23)', () => {
  let service: DiferidosService;
  let mockDifRepo: any;
  let mockAmortRepo: any;
  let mockPucRepo: any;
  let mockAsientos: any;
  let mockAudit: any;

  const empresaId = 'emp-1';

  beforeEach(() => {
    mockDifRepo = {
      find: vi.fn().mockResolvedValue([]),
      findOne: vi.fn(),
      create: vi.fn((d: any) => ({ id: 'dif-1', ...d })),
      save: vi.fn(async (d: any) => d),
    };
    mockAmortRepo = {
      find: vi.fn().mockResolvedValue([]),
      findOne: vi.fn().mockResolvedValue(null),
      create: vi.fn((d: any) => ({ id: 'mov-1', ...d })),
      save: vi.fn(async (d: any) => d),
      createQueryBuilder: vi.fn(() => ({
        where: vi.fn().mockReturnThis(),
        andWhere: vi.fn().mockReturnThis(),
        getCount: vi.fn().mockResolvedValue(0),
      })),
    };
    mockPucRepo = { findOne: vi.fn() };
    mockAsientos = {
      create: vi.fn(async () => ({ id: 'as-cau-1', tipo_comprobante: 'CAU', consecutivo: 44 })),
      anular: vi.fn(async () => ({ id: 'as-cau-1', estado: 'ANULADO' })),
    };
    mockAudit = { registrarLog: vi.fn() };

    service = new DiferidosService(mockDifRepo, mockAmortRepo, mockPucRepo, mockAsientos, mockAudit);
  });

  it('debe ejecutar amortización mensual CAU y reducir saldo pendiente', async () => {
    const dif: any = {
      id: 'dif-1',
      empresa_id: empresaId,
      codigo: 'DIF-SEG-01',
      nombre: 'Seguro Todo Riesgo',
      fecha_inicio_amortizacion: '2026-01-01',
      valor_total: 1200000,
      plazo_meses: 12,
      cuotas_amortizadas: 0,
      amortizacion_acumulada: 0,
      saldo_por_amortizar: 1200000,
      cuenta_diferido_id: 'cta-1705',
      cuenta_gasto_id: 'cta-5130',
      estado: EstadoDiferido.ACTIVO,
      en_uso: false,
    };
    mockDifRepo.find.mockResolvedValue([dif]);

    const res = await service.ejecutarAmortizacionMensual(empresaId, { anio: 2026, mes: 1 });
    expect(res.total_amortizados).toBe(1);
    expect(res.valor_total_amortizado).toBe(100000);
    expect(mockAsientos.create).toHaveBeenCalledTimes(1);
    expect(dif.cuotas_amortizadas).toBe(1);
    expect(dif.saldo_por_amortizar).toBe(1100000);
    expect(dif.en_uso).toBe(true);
  });

  it('debe bloquear reversión cuando existen períodos posteriores amortizados (Regla LIFO)', async () => {
    mockAmortRepo.find.mockResolvedValue([
      { id: 'mov-1', diferido_id: 'dif-1', anio: 2026, mes: 1, valor_amortizado: 100000 },
    ]);
    mockAmortRepo.createQueryBuilder.mockReturnValue({
      where: vi.fn().mockReturnThis(),
      andWhere: vi.fn().mockReturnThis(),
      getCount: vi.fn().mockResolvedValue(1),
    });

    await expect(
      service.reversarAmortizacionMes(empresaId, { anio: 2026, mes: 1, motivo: 'Prueba' }),
    ).rejects.toThrow(ConflictException);
  });
});
