import { describe, it, expect, vi, beforeEach } from 'vitest';
import { BadRequestException } from '@nestjs/common';
import { PeriodosService } from './periodos.service.js';
import { EstadoPeriodo } from './entities/periodo-contable.entity.js';
import { EstadoAsiento } from '../asientos/entities/asiento.entity.js';
import { AuditoriaService } from '../auditoria/auditoria.service.js';
import { EstadoCierreEjercicio } from './entities/cierre-ejercicio.entity.js';
import { EstadoActivoFijo } from '../activos-fijos/entities/activo-fijo.entity.js';
import { EstadoConciliacion } from '../tesoreria/entities/conciliacion-bancaria.entity.js';

describe('PeriodosService — Control de Períodos Contables, Pre-Cierre Mensual & Candado (Sprint 11)', () => {
  let service: PeriodosService;
  let mockPeriodoRepo: any;
  let mockAsientoRepo: any;
  let mockBorradorRepo: any;
  let mockAuditoriaService: any;
  let mockCierreRepo: any;
  let mockActivoRepo: any;
  let mockDepreciacionRepo: any;
  let mockCuentaBancariaRepo: any;
  let mockConciliacionRepo: any;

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
    mockCierreRepo = {
      findOne: vi.fn().mockResolvedValue(null),
    };
    mockActivoRepo = {
      find: vi.fn().mockResolvedValue([]),
    };
    mockDepreciacionRepo = {
      find: vi.fn().mockResolvedValue([]),
    };
    mockCuentaBancariaRepo = {
      find: vi.fn().mockResolvedValue([]),
    };
    mockConciliacionRepo = {
      find: vi.fn().mockResolvedValue([]),
    };

    service = new PeriodosService(
      mockPeriodoRepo,
      mockAsientoRepo,
      mockBorradorRepo,
      mockAuditoriaService as unknown as AuditoriaService,
      mockCierreRepo,
      mockActivoRepo,
      mockDepreciacionRepo,
      mockCuentaBancariaRepo,
      mockConciliacionRepo,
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

  it('debe bloquear cierre mensual si existen activos fijos pendientes de depreciación NIC 16 en el período', async () => {
    mockActivoRepo.find.mockResolvedValue([
      {
        id: 'af-1',
        estado: EstadoActivoFijo.ACTIVO,
        fecha_inicio_depreciacion: '2026-09-01',
        valor_en_libros: 5000000,
        valor_salvamento: 0,
      },
    ]);
    mockDepreciacionRepo.find.mockResolvedValue([]);

    const pre = await service.preCierreMensual('emp-1', 2026, 10);
    expect(pre.puede_cerrar).toBe(false);
    expect(pre.checklist.activos_elegibles_depreciacion).toBe(1);
    expect(pre.checklist.activos_pendientes_depreciacion).toBe(1);
    expect(pre.checklist.depreciacion_nic16_al_dia).toBe(false);
    await expect(service.cerrarMensual('emp-1', 2026, 10)).rejects.toThrow(BadRequestException);
  });

  it('debe bloquear cierre mensual si un mes previo del mismo año tiene movimientos y sigue ABIERTO', async () => {
    mockAsientoRepo.find
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        {
          id: 'a-prev',
          estado: EstadoAsiento.CONTABILIZADO,
          fecha_contable: '2026-09-15',
          origen_documento_tipo: 'MANUAL',
        },
      ]);

    const pre = await service.preCierreMensual('emp-1', 2026, 10);
    expect(pre.puede_cerrar).toBe(false);
    expect(pre.checklist.orden_secuencial_ok).toBe(false);
    expect(pre.checklist.meses_anteriores_abiertos).toEqual([9]);
  });

  it('debe generar advertencia no bloqueante si hay bancos activos sin conciliación APROBADA', async () => {
    mockCuentaBancariaRepo.find.mockResolvedValue([
      { id: 'ban-1', activa: true, moneda: 'COP' },
    ]);
    mockConciliacionRepo.find.mockResolvedValue([]);

    const pre = await service.preCierreMensual('emp-1', 2026, 10);
    expect(pre.puede_cerrar).toBe(true);
    expect(pre.checklist.conciliacion_bancaria_al_dia).toBe(false);
    expect(pre.advertencias.length).toBeGreaterThan(0);
  });

  it('debe aprobar conciliación bancaria al día cuando las cuentas activas tienen estado APROBADA', async () => {
    mockCuentaBancariaRepo.find.mockResolvedValue([
      { id: 'ban-1', activa: true, moneda: 'COP' },
    ]);
    mockConciliacionRepo.find.mockResolvedValue([
      { id: 'con-1', cuenta_bancaria_id: 'ban-1', estado: EstadoConciliacion.APROBADA },
    ]);

    const pre = await service.preCierreMensual('emp-1', 2026, 10);
    expect(pre.checklist.conciliacion_bancaria_al_dia).toBe(true);
    expect(pre.advertencias).toHaveLength(0);
  });

  it('debe exigir justificación detallada al reabrir un período cerrado y bloquear si existe cierre anual', async () => {
    mockPeriodoRepo.findOne.mockResolvedValue({
      id: 'per-10',
      empresa_id: 'emp-1',
      anio: 2026,
      mes: 10,
      estado: EstadoPeriodo.CERRADO_MENSUAL,
    });

    await expect(
      service.cambiarEstadoPeriodo({
        empresa_id: 'emp-1',
        anio: 2026,
        mes: 10,
        estado: EstadoPeriodo.ABIERTO,
        motivo: 'corto',
      }),
    ).rejects.toThrow(BadRequestException);

    mockCierreRepo.findOne.mockResolvedValue({
      id: 'cie-2026',
      estado: EstadoCierreEjercicio.EJECUTADO,
    });

    await expect(
      service.cambiarEstadoPeriodo({
        empresa_id: 'emp-1',
        anio: 2026,
        mes: 10,
        estado: EstadoPeriodo.ABIERTO,
        motivo: 'Reapertura formal por ajuste contable',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('debe permitir el asiento CIE de cierre anual sobre diciembre en CERRADO_MENSUAL pero bloquear otros asientos', async () => {
    mockPeriodoRepo.findOne.mockResolvedValue({
      empresa_id: 'emp-1',
      anio: 2026,
      mes: 12,
      estado: EstadoPeriodo.CERRADO_MENSUAL,
    });

    await expect(service.validarPeriodoAbierto('emp-1', '2026-12-31', false)).rejects.toThrow(
      BadRequestException,
    );
    await expect(service.validarPeriodoAbierto('emp-1', '2026-12-31', true)).resolves.toBeUndefined();
  });
});
