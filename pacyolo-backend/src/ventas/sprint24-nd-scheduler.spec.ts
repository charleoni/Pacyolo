import { describe, it, expect, vi } from 'vitest';
import { BadRequestException } from '@nestjs/common';
import { VentasService } from './ventas.service.js';
import { ConceptoNotaDebitoVenta, EstadoNotaDebitoVenta } from './entities/nota-debito-venta.entity.js';
import { EstadoCuentaPorCobrar } from '../cxc/entities/cuenta-por-cobrar.entity.js';
import { AutoSchedulerService } from '../asientos/auto-scheduler.service.js';

describe('Sprint 24 — Nota Débito Ventas (ND-XXXX / LIFO) y AutoScheduler', () => {
  it('debe emitir Nota Débito ND-0001, incrementar CuentaPorCobrar y bloquear anulación LIFO si ya fue recaudada', async () => {
    const empresaId = 'emp-1';
    const cxcMock: any = {
      id: 'cxc-1',
      empresa_id: empresaId,
      tercero_id: 'cli-1',
      numero_factura: 'FAC-0001',
      total_factura: 100000,
      saldo_pendiente: 100000,
      estado: EstadoCuentaPorCobrar.PENDIENTE,
    };

    const ndMockRepo: any = {
      count: vi.fn().mockResolvedValue(0),
      create: vi.fn((d: any) => ({ id: 'nd-1', ...d })),
      save: vi.fn(async (d: any) => d),
      findOne: vi.fn(),
    };

    const ventasService = new VentasService(
      { findOne: vi.fn().mockResolvedValue({ id: 'fac-1', consecutivo: 'FAC-0001', estado: 'EMITIDA' }) } as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      { findOne: vi.fn().mockResolvedValue({ id: 'cli-1', numero_identificacion: '900111', razon_social: 'Cliente Demo' }) } as any,
      {
        findOne: vi
          .fn()
          .mockResolvedValueOnce({ id: 'cta-4210', codigo: '421005', exige_tercero: false, permite_movimiento: true })
          .mockResolvedValueOnce({ id: 'cta-1305', codigo: '130505', permite_movimiento: true }),
      } as any,
      { findOne: vi.fn().mockResolvedValue(cxcMock), save: vi.fn(async (c: any) => c) } as any,
      {} as any,
      {
        create: vi.fn(async () => ({ id: 'as-nd-1', tipo_comprobante: 'CAU', consecutivo: 99 })),
        anular: vi.fn(async () => ({ id: 'as-nd-1', estado: 'ANULADO' })),
      } as any,
      { registrarLog: vi.fn().mockResolvedValue(null) } as any,
      {} as any,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      ndMockRepo,
    );

    const nd = await ventasService.emitirNotaDebito(empresaId, {
      factura_id: 'fac-1',
      cliente_id: 'cli-1',
      fecha_emision: '2026-12-08',
      concepto: ConceptoNotaDebitoVenta.INTERES_MORA,
      observaciones: 'Interés mora 15 días',
      subtotal: 50000,
      porcentaje_iva: 0,
      cuenta_ingreso_id: 'cta-4210',
    });

    expect(nd.consecutivo).toBe('ND-0001');
    expect(nd.total_nd).toBe(50000);
    expect(nd.cude).toBeTruthy();
    expect(cxcMock.total_factura).toBe(150000);
    expect(cxcMock.saldo_pendiente).toBe(150000);

    // Simular recaudo parcial posterior sobre la cartera -> debe bloquear anulación LIFO
    cxcMock.saldo_pendiente = 20000;
    ndMockRepo.findOne.mockResolvedValue({
      id: 'nd-1',
      empresa_id: empresaId,
      consecutivo: 'ND-0001',
      total_nd: 50000,
      cxc_id: 'cxc-1',
      asiento_id: 'as-nd-1',
      estado: EstadoNotaDebitoVenta.EMITIDA,
      observaciones: 'Interés mora 15 días',
    });

    await expect(ventasService.anularNotaDebito(empresaId, 'nd-1', 'Error')).rejects.toThrow(
      BadRequestException,
    );
  });

  it('debe ejecutar ciclo global de asientos recurrentes por cada empresa activa en AutoSchedulerService', async () => {
    const recService = {
      ejecutarVencidos: vi.fn().mockResolvedValue({ total_ejecutadas: 2, omitidas: [] }),
    };
    const scheduler = new AutoSchedulerService(
      {
        find: vi.fn().mockResolvedValue([
          { id: 'r1', empresa_id: 'emp-a', activo: true },
          { id: 'r2', empresa_id: 'emp-a', activo: true },
          { id: 'r3', empresa_id: 'emp-b', activo: true },
        ]),
      } as any,
      recService as any,
    );

    const res = await scheduler.ejecutarCicloTodasEmpresas('2026-12-08');
    expect(res.empresas_evaluadas).toBe(2);
    expect(recService.ejecutarVencidos).toHaveBeenCalledTimes(2);
  });
});
