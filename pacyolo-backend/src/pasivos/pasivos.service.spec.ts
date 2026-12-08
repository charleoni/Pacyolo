import { describe, it, expect, vi } from 'vitest';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { PasivosService } from './pasivos.service.js';
import { ProgramadorPagosService } from '../tesoreria/programador-pagos.service.js';
import { TipoComprobante } from '../asientos/entities/asiento.entity.js';
import { EstadoCuentaPorPagar } from '../cxp/entities/cuenta-por-pagar.entity.js';

describe('Sprint 18.3 & 18.4 — Programador de Pagos, Recurrentes, Anticipos, Pronto Pago & Obligaciones Financieras', () => {
  it('debe crear Obligación Financiera con tabla de amortización, pagar cuota con EGR y bloquear anulación LIFO si hay cuotas pagadas', async () => {
    const mockObRepo: any = {
      count: vi.fn().mockResolvedValue(0),
      create: vi.fn((d: any) => ({ id: 'ob-1', ...d })),
      save: vi.fn(async (d: any) => d),
      findOne: vi.fn(),
    };
    const mockCuotaRepo: any = {
      create: vi.fn((d: any) => ({ id: `cuo-${d.numero_cuota}`, ...d })),
      save: vi.fn(async (d: any) => d),
    };
    const mockAsientos: any = {
      create: vi.fn(async () => ({ id: 'as-egr-1', numero_comprobante: 'EGR-000050' })),
      anular: vi.fn(),
    };

    const srv = new PasivosService(
      mockObRepo,
      mockCuotaRepo,
      { findOne: vi.fn().mockResolvedValue({ id: 'ter-banco', nombre_completo: 'Banco XYZ' }) } as any,
      { findOne: vi.fn().mockResolvedValue({ id: 'cta-1', codigo: '210510', permite_movimiento: true }) } as any,
      mockAsientos,
      { registrarLog: vi.fn().mockResolvedValue(null) } as any,
      {} as any,
    );

    const ob = await srv.crearObligacion('emp-1', {
      nombre_credito: 'Crédito Capital Trabajo',
      tercero_id: 'ter-banco',
      monto_capital_inicial: 1200000,
      tasa_interes_mensual: 0,
      plazo_meses: 12,
      fecha_desembolso: '2026-12-01',
    });

    expect(ob.numero_obligacion).toBe('OBL-0001');
    expect(ob.cuotas).toHaveLength(12);
    expect(ob.cuotas[0].valor_capital).toBe(100000);

    mockObRepo.findOne.mockResolvedValue(ob);
    const actualizada = await srv.pagarCuota('emp-1', 'ob-1', 'cuo-1', {
      fecha_pago: '2026-12-15',
      cuenta_banco_id: 'cta-banco',
    });
    expect(mockAsientos.create).toHaveBeenCalledWith(
      expect.objectContaining({ tipo_comprobante: TipoComprobante.EGR }),
    );
    expect(Number(actualizada?.saldo_capital)).toBe(1100000);

    // Bloqueo LIFO: no permite anular obligación con cuota pagada
    await expect(srv.anularObligacion('emp-1', 'ob-1', 'Error')).rejects.toThrow(BadRequestException);
  });

  it('debe validar regla parametrizada al aprobar lote, ejecutar pronto pago 421040, generar ACH y proteger recurrente en uso', async () => {
    const mockRecRepo: any = {
      findOne: vi.fn().mockResolvedValue({ id: 'rec-1', nombre: 'Arriendo Bodega' }),
      remove: vi.fn(),
    };
    const mockProgDetRepo: any = {
      count: vi.fn().mockResolvedValue(2),
      create: vi.fn((d: any) => ({ id: 'det-1', ...d })),
      save: vi.fn(async (d: any) => d),
    };
    const mockProgRepo: any = {
      findOne: vi.fn(),
      count: vi.fn().mockResolvedValue(0),
      create: vi.fn((d: any) => ({ id: 'pp-1', ...d })),
      save: vi.fn(async (d: any) => d),
    };
    const mockCxp = {
      id: 'cxp-1',
      empresa_id: 'emp-1',
      tercero_id: 'ter-1',
      cuenta_pasivo_id: 'cta-2205',
      numero_factura_proveedor: 'FAC-100',
      saldo_pendiente: 1000000,
      estado: EstadoCuentaPorPagar.PENDIENTE,
      tercero: { tipo_identificacion: 'NIT', numero_identificacion: '900111222', nombre_completo: 'Prov ABC' },
    };
    const mockCxpRepo: any = {
      findOne: vi.fn().mockResolvedValue(mockCxp),
      save: vi.fn(async (d: any) => d),
    };
    const mockPagoRepo: any = {
      create: vi.fn((d: any) => ({ id: 'pago-pp-1', ...d })),
      save: vi.fn(async (d: any) => d),
    };
    const mockAsientos: any = {
      create: vi.fn(async () => ({ id: 'egr-pp-1', numero_comprobante: 'EGR-000099' })),
    };
    const mockReglaRepo: any = {
      createQueryBuilder: vi.fn().mockReturnValue({
        where: vi.fn().mockReturnThis(),
        andWhere: vi.fn().mockReturnThis(),
        orderBy: vi.fn().mockReturnThis(),
        getMany: vi.fn().mockResolvedValue([
          {
            id: 'regla-pago-1',
            nombre: 'Solo Admin',
            monto_desde: 0,
            monto_hasta: null,
            rol_aprobador_requerido: 'ADMIN_EMPRESA',
            requiere_doble_aprobacion: true,
          },
        ]),
      }),
    };

    const srv = new ProgramadorPagosService(
      mockRecRepo,
      mockProgRepo,
      mockProgDetRepo,
      {} as any,
      { findOne: vi.fn() } as any,
      {
        findOne: vi.fn(async ({ where }: any) => ({
          id: where.id || `cta-${where.codigo}`,
          codigo: where.codigo || '111005',
          permite_movimiento: true,
        })),
      } as any,
      mockAsientos,
      { registrarLog: vi.fn().mockResolvedValue(null) } as any,
      {} as any,
      undefined,
      mockCxpRepo,
      mockPagoRepo,
      mockReglaRepo,
    );

    // Protección referencial recurrente en uso
    await expect(srv.eliminarRecurrente('emp-1', 'rec-1')).rejects.toThrow(BadRequestException);

    // Crear programación con pronto pago
    const lote = await srv.crearProgramacion(
      'emp-1',
      {
        fecha_programada: '2026-12-10',
        cuenta_banco_id: 'cta-banco',
        enviar_a_aprobacion: true,
        lineas: [
          {
            tipo_origen: 'CXP',
            referencia_id: 'cxp-1',
            tercero_id: 'ter-1',
            descripcion: 'Fac FAC-100',
            monto_programado: 1000000,
            descuento_pronto_pago: 50000,
          },
        ],
      },
      { id: 'user-creador', rol: 'AUXILIAR_CONTABLE' },
    );
    expect(lote.total_neto).toBe(950000);
    expect(lote.estado).toBe('PENDIENTE_APROBACION');

    mockProgRepo.findOne.mockResolvedValue(lote);

    // Rol insuficiente bloqueado
    await expect(
      srv.aprobarProgramacion('emp-1', 'pp-1', { id: 'user-aux', rol: 'AUXILIAR_CONTABLE' }),
    ).rejects.toThrow(ForbiddenException);

    // Doble aprobación SoD: el mismo creador no puede aprobar
    await expect(
      srv.aprobarProgramacion('emp-1', 'pp-1', { id: 'user-creador', rol: 'ADMIN_EMPRESA' }),
    ).rejects.toThrow(ForbiddenException);

    // Otro ADMIN_EMPRESA aprueba y ejecuta contabilizando 421040
    const aprobada = await srv.aprobarProgramacion('emp-1', 'pp-1', {
      id: 'user-gerente',
      rol: 'ADMIN_EMPRESA',
    });
    expect(aprobada.estado).toBe('APROBADA');

    const ejecutada = await srv.ejecutarProgramacion('emp-1', 'pp-1', { id: 'user-gerente' });
    expect(ejecutada.estado).toBe('EJECUTADA');
    expect(mockCxp.saldo_pendiente).toBe(0);
    expect(mockCxp.estado).toBe(EstadoCuentaPorPagar.PAGADA_TOTAL);
    expect(mockAsientos.create).toHaveBeenCalledWith(
      expect.objectContaining({
        lineas: expect.arrayContaining([
          expect.objectContaining({ debito: 1000000, credito: 0 }),
          expect.objectContaining({ debito: 0, credito: 50000 }),
          expect.objectContaining({ debito: 0, credito: 950000 }),
        ]),
      }),
    );

    const ach = await srv.generarArchivoAch('emp-1', 'pp-1');
    expect(ach.contenido_csv).toContain('PP-0001');
    expect(ach.contenido_csv).toContain('950000.00');
  });
});
