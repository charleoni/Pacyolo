import { describe, it, expect, vi, beforeEach } from 'vitest';
import { DiferenciaCambioService } from './diferencia-cambio.service.js';
import { NaturalezaCuenta } from '../puc/entities/puc.entity.js';
import { TipoComprobante } from '../asientos/entities/asiento.entity.js';

describe('DiferenciaCambioService — Reexpresión NIC 21 (Sprint 11.3)', () => {
  let service: DiferenciaCambioService;
  let mockLineaRepo: any;
  let mockPucRepo: any;
  let mockAsientosService: any;
  let mockAuditoriaService: any;

  beforeEach(() => {
    const mockQb = {
      innerJoin: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      andWhere: vi.fn().mockReturnThis(),
      select: vi.fn().mockReturnThis(),
      addSelect: vi.fn().mockReturnThis(),
      getRawOne: vi.fn().mockResolvedValue({ total_debito: '4000000', total_credito: '0' }),
    };

    mockLineaRepo = {
      createQueryBuilder: vi.fn().mockReturnValue(mockQb),
    };

    mockPucRepo = {
      findOne: vi.fn(async ({ where }: any) => {
        if (where.codigo === '421020') {
          return { id: 'puc-4210', codigo: '421020', nombre: 'Diferencia en Cambio Ingreso', naturaleza: NaturalezaCuenta.CREDITO };
        }
        if (where.codigo === '530525') {
          return { id: 'puc-5305', codigo: '530525', nombre: 'Diferencia en Cambio Gasto', naturaleza: NaturalezaCuenta.DEBITO };
        }
        if (where.id === 'cta-usd') {
          return { id: 'cta-usd', codigo: '111010', nombre: 'Banco USD', naturaleza: NaturalezaCuenta.DEBITO };
        }
        return null;
      }),
    };

    mockAsientosService = {
      create: vi.fn(async (dto: any) => ({
        id: 'aju-dxc-1',
        numero_comprobante: 'AJU-000010',
        ...dto,
      })),
    };

    mockAuditoriaService = {
      registrarLog: vi.fn().mockResolvedValue(null),
    };

    service = new DiferenciaCambioService(
      mockLineaRepo,
      mockPucRepo,
      mockAsientosService,
      mockAuditoriaService,
    );
  });

  it('debe calcular ingreso por diferencia en cambio cuando sube la TRM en cuenta activa USD', async () => {
    const preview = await service.previsualizar({
      empresa_id: 'emp-1',
      anio: 2026,
      mes: 10,
      fecha_ajuste: '2026-10-31',
      moneda: 'USD',
      trm_cierre: 4300,
      partidas: [
        { cuenta_id: 'cta-usd', saldo_moneda_extranjera: 1000, descripcion: 'Saldo banco USD' },
      ],
    });

    expect(preview.cuentas_requeridas_ok).toBe(true);
    expect(preview.detalle_partidas[0].saldo_libros_cop).toBe(4000000);
    expect(preview.detalle_partidas[0].saldo_reexpresado_cop).toBe(4300000);
    expect(preview.detalle_partidas[0].diferencia_cop).toBe(300000);
    expect(preview.detalle_partidas[0].tipo_ajuste).toBe('INGRESO_DXC');
    expect(preview.lineas_propuestas).toHaveLength(2);
    expect(preview.lineas_propuestas[0].debito).toBe(300000);
    expect(preview.lineas_propuestas[1].credito).toBe(300000);
  });

  it('debe contabilizar el comprobante AJU NIC 21 y registrar auditoría', async () => {
    const res = await service.ejecutar(
      {
        empresa_id: 'emp-1',
        anio: 2026,
        mes: 10,
        fecha_ajuste: '2026-10-31',
        moneda: 'USD',
        trm_cierre: 4300,
        partidas: [{ cuenta_id: 'cta-usd', saldo_moneda_extranjera: 1000 }],
      },
      { id: 'usr-1', email: 'contador@pacyolo.com' },
    );

    expect(mockAsientosService.create).toHaveBeenCalledWith(
      expect.objectContaining({
        tipo_comprobante: TipoComprobante.AJU,
        origen_sistema: 'DIFERENCIA_CAMBIO_NIC21',
      }),
    );
    expect(res.asiento.numero_comprobante).toBe('AJU-000010');
    expect(mockAuditoriaService.registrarLog).toHaveBeenCalled();
  });
});
