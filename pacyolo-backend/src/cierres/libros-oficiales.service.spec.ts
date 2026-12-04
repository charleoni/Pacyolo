import { describe, it, expect, vi, beforeEach } from 'vitest';
import { LibrosOficialesService } from './libros-oficiales.service.js';
import { NaturalezaCuenta } from '../puc/entities/puc.entity.js';
import { TipoComprobante } from '../asientos/entities/asiento.entity.js';

describe('LibrosOficialesService — Libros Oficiales de Comercio (Sprint 11.5 & 11.6)', () => {
  let service: LibrosOficialesService;
  let mockAsientoRepo: any;
  let mockLineaRepo: any;
  let mockPucRepo: any;
  let mockConsultasService: any;

  beforeEach(() => {
    mockAsientoRepo = {
      find: vi.fn().mockResolvedValue([
        {
          tipo_comprobante: TipoComprobante.DIA,
          total_debito: 500000,
          total_credito: 500000,
          lineas: [
            { cuenta: { codigo: '11100501', nombre: 'Bancos' }, debito: 500000, credito: 0 },
            { cuenta: { codigo: '41350501', nombre: 'Ventas' }, debito: 0, credito: 500000 },
          ],
        },
      ]),
    };

    const mockQbIni = {
      innerJoin: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      andWhere: vi.fn().mockReturnThis(),
      select: vi.fn().mockReturnThis(),
      addSelect: vi.fn().mockReturnThis(),
      getRawOne: vi.fn().mockResolvedValue({ deb: '100000', cred: '0' }),
    };

    const mockQbMovs = {
      innerJoinAndSelect: vi.fn().mockReturnThis(),
      leftJoinAndSelect: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      andWhere: vi.fn().mockReturnThis(),
      orderBy: vi.fn().mockReturnThis(),
      addOrderBy: vi.fn().mockReturnThis(),
      getMany: vi.fn().mockResolvedValue([
        {
          id: 'lin-1',
          debito: 300000,
          credito: 0,
          glosa_detalle: 'Consignación cliente',
          documento_referencia: 'ING-0001',
          asiento: { fecha_contable: '2026-10-05', numero_comprobante: 'ING-000001', tipo_comprobante: 'ING' },
          cuenta: { codigo: '11100501', nombre: 'Bancos' },
          tercero: { numero_identificacion: '900123456', razon_social: 'Cliente SAS' },
        },
      ]),
    };

    let qbCount = 0;
    mockLineaRepo = {
      createQueryBuilder: vi.fn(() => {
        qbCount += 1;
        return qbCount % 2 === 1 ? mockQbIni : mockQbMovs;
      }),
    };

    mockPucRepo = {
      findOne: vi.fn().mockResolvedValue({
        id: 'cta-1',
        codigo: '11100501',
        nombre: 'Bancos',
        naturaleza: NaturalezaCuenta.DEBITO,
      }),
    };

    mockConsultasService = {
      consultarPucJerarquico: vi.fn().mockResolvedValue([
        {
          id: '1',
          codigo: '1',
          nombre: 'ACTIVO',
          nivel_profundidad: 1,
          clase: 'ACTIVO',
          naturaleza: NaturalezaCuenta.DEBITO,
          permite_movimiento: false,
          saldo_inicial: 100000,
          debitos_periodo: 300000,
          creditos_periodo: 0,
          saldo_final: 400000,
        },
        {
          id: '2',
          codigo: '2',
          nombre: 'PASIVO',
          nivel_profundidad: 1,
          clase: 'PASIVO',
          naturaleza: NaturalezaCuenta.CREDITO,
          permite_movimiento: false,
          saldo_inicial: 100000,
          debitos_periodo: 0,
          creditos_periodo: 300000,
          saldo_final: 400000,
        },
      ]),
    };

    service = new LibrosOficialesService(
      mockAsientoRepo,
      mockLineaRepo,
      mockPucRepo,
      mockConsultasService,
    );
  });

  it('debe generar Libro Mayor y Balances con sumas iguales cuadradas', async () => {
    const res = await service.libroMayorYBalances('emp-1', 2026, 10, 3);
    expect(res.libro).toBe('LIBRO_MAYOR_Y_BALANCES');
    expect(res.totales.saldo_inicial_debito).toBe(res.totales.saldo_inicial_credito);
    expect(res.totales.saldo_final_debito).toBe(res.totales.saldo_final_credito);
  });

  it('debe generar Libro Diario Columnario clasificado por tipo de comprobante', async () => {
    const res = await service.libroDiarioColumnario('emp-1', 2026, 10);
    expect(res.libro).toBe('LIBRO_DIARIO_COLUMNARIO');
    expect(res.resumen_por_tipo).toHaveLength(1);
    expect(res.totales.total_debito).toBe(500000);
    expect(res.totales.total_credito).toBe(500000);
  });

  it('debe generar Libro Auxiliar Integral con saldo progresivo continuo', async () => {
    const res = await service.libroAuxiliarIntegral('emp-1', 'cta-1', '2026-10-01', '2026-10-31');
    expect(res.libro).toBe('LIBRO_AUXILIAR_INTEGRAL');
    expect(res.saldo_inicial).toBe(100000);
    expect(res.movimientos[0].saldo_progresivo).toBe(400000);
    expect(res.saldo_final).toBe(400000);
  });

  it('debe generar Libro de Inventarios y Balances con ecuación patrimonial', async () => {
    const res = await service.libroInventariosYBalances('emp-1', 2026);
    expect(res.libro).toBe('LIBRO_INVENTARIOS_Y_BALANCES');
    expect(res.resumen_ecuacion_patrimonial.total_activo).toBe(400000);
    expect(res.resumen_ecuacion_patrimonial.diferencia_ecuacion).toBe(0);
  });
});
