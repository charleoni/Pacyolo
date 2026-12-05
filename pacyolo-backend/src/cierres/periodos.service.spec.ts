import { describe, it, expect, vi, beforeEach } from 'vitest';
import { BadRequestException } from '@nestjs/common';
import { PeriodosService } from './periodos.service.js';
import { EstadoPeriodo } from './entities/periodo-contable.entity.js';
import { EstadoAsiento } from '../asientos/entities/asiento.entity.js';
import { AuditoriaService } from '../auditoria/auditoria.service.js';

describe('PeriodosService — Control de Períodos Contables, Pre-Cierre Mensual & Candado (Sprint 11)', () => {
  let service: PeriodosService;
  let mockPeriodoRepo: any;
  let mockAsientoRepo: any;
  let mockBorradorRepo: any;
  let mockAuditoriaService: any;

  beforeEach(() => {
    mockPeriodoRepo = {
      find: vi.fn().mockResolvedValue([]),
      findOne: vi.fn().mockResolvedValue(null),
      create: vi.fn((data: any) => ({ id: 'per-1', ...data })),
      save: vi.fn(async (data: any) => data),
    };
    mockAsientoRepo = {
      find: vi.fn().mockResolvedValue([]),
    };
    mockBorradorRepo = {
      count: vi.fn().mockResolvedValue(0),
    };
    mockAuditoriaService = {
      registrarLog: vi.fn().mockResolvedValue(null),
    };

    service = new PeriodosService(
      mockPeriodoRepo,
      mockAsientoRepo,
      mockBorradorRepo,
      mockAuditoriaService as unknown as AuditoriaService,
    );
  });

  it('debe listar los 12 meses del año asumiendo ABIERTO por defecto', async () => {
    mockPeriodoRepo.find.mockResolvedValue([
      { id: 'per-10', empresa_id: 'emp-1', anio: 2026, mes: 10, estado: EstadoPeriodo.CERRADO_MENSUAL },
    ]);

    const res = await service.listarPeriodos('emp-1', 2026);
    expect(res).toHaveLength(12);
    expect(res[0].mes).toBe(1);
    expect(res[0].estado).toBe(EstadoPeriodo.ABIERTO);
    expect(res[9].mes).toBe(10);
    expect(res[9].estado).toBe(EstadoPeriodo.CERRADO_MENSUAL);
  });

  it('debe cerrar un período registrando auditoría y usuario ejecutor', async () => {
    const res = await service.cambiarEstadoPeriodo(
      {
        empresa_id: 'emp-1',
        anio: 2026,
        mes: 10,
        estado: EstadoPeriodo.CERRADO_MENSUAL,
        motivo: 'Cierre mensual aprobado',
      },
      { id: 'usr-1', email: 'contador@pacyolo.com' },
    );

    expect(res.estado).toBe(EstadoPeriodo.CERRADO_MENSUAL);
    expect(res.cerrado_por).toBe('usr-1');
    expect(res.cerrado_at).toBeInstanceOf(Date);
    expect(mockAuditoriaService.registrarLog).toHaveBeenCalledWith(
      expect.objectContaining({ accion: 'CAMBIO_ESTADO_PERIODO', modulo: 'CIERRES' }),
    );
  });

  it('debe permitir contabilizar cuando el período está ABIERTO o sin registro', async () => {
    mockPeriodoRepo.findOne.mockResolvedValue(null);
    await expect(service.validarPeriodoAbierto('emp-1', '2026-10-15')).resolves.toBeUndefined();
  });

  it('debe bloquear inserción/anulación cuando el período está CERRADO_MENSUAL o BLOQUEADO_AUDITORIA', async () => {
    mockPeriodoRepo.findOne.mockResolvedValue({
      empresa_id: 'emp-1',
      anio: 2026,
      mes: 10,
      estado: EstadoPeriodo.BLOQUEADO_AUDITORIA,
    });

    await expect(service.validarPeriodoAbierto('emp-1', '2026-10-20')).rejects.toThrow(
      BadRequestException,
    );
  });

  it('debe aprobar pre-cierre mensual cuando no hay descuadres ni borradores y calcular resultado', async () => {
    mockAsientoRepo.find.mockResolvedValue([
      {
        estado: EstadoAsiento.CONTABILIZADO,
        total_debito: 1000000,
        total_credito: 1000000,
        lineas: [
          { cuenta: { codigo: '413505' }, debito: 0, credito: 1000000 },
          { cuenta: { codigo: '510506' }, debito: 400000, credito: 0 },
        ],
      },
    ]);

    const res = await service.preCierreMensual('emp-1', 2026, 10);
    expect(res.puede_cerrar).toBe(true);
    expect(res.alertas).toHaveLength(0);
    expect(res.resumen_resultados_mes.ingresos).toBe(1000000);
    expect(res.resumen_resultados_mes.gastos_costos).toBe(400000);
    expect(res.resumen_resultados_mes.resultado_neto).toBe(600000);
  });

  it('debe bloquear cierre mensual si existen asientos en estado BORRADOR en el mes', async () => {
    mockAsientoRepo.find.mockResolvedValue([
      {
        estado: EstadoAsiento.BORRADOR,
        total_debito: 100000,
        total_credito: 100000,
        lineas: [],
      },
    ]);

    await expect(service.cerrarMensual('emp-1', 2026, 10)).rejects.toThrow(BadRequestException);
  });
});
