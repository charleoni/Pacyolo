import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ConsultasJerarquicasService } from './consultas-jerarquicas.service.js';
import { NaturalezaCuenta, ClaseCuenta } from '../puc/entities/puc.entity.js';

describe('ConsultasJerarquicasService — Agregación PUC Niveles 1 a 5 (Sprint 11.4)', () => {
  let service: ConsultasJerarquicasService;
  let mockPucRepo: any;
  let mockLineaRepo: any;

  beforeEach(() => {
    mockPucRepo = {
      find: vi.fn().mockResolvedValue([
        { id: '1', codigo: '1', nombre: 'ACTIVO', clase: ClaseCuenta.ACTIVO, naturaleza: NaturalezaCuenta.DEBITO, permite_movimiento: false },
        { id: '11', codigo: '11', nombre: 'DISPONIBLE', clase: ClaseCuenta.ACTIVO, naturaleza: NaturalezaCuenta.DEBITO, permite_movimiento: false },
        { id: '1110', codigo: '1110', nombre: 'BANCOS', clase: ClaseCuenta.ACTIVO, naturaleza: NaturalezaCuenta.DEBITO, permite_movimiento: false },
        { id: '111005', codigo: '111005', nombre: 'MONEDA NACIONAL', clase: ClaseCuenta.ACTIVO, naturaleza: NaturalezaCuenta.DEBITO, permite_movimiento: false },
        { id: '11100501', codigo: '11100501', nombre: 'BANCOLOMBIA CTE', clase: ClaseCuenta.ACTIVO, naturaleza: NaturalezaCuenta.DEBITO, permite_movimiento: true },
      ]),
    };

    let callCount = 0;
    mockLineaRepo = {
      createQueryBuilder: vi.fn(() => {
        callCount += 1;
        const rows =
          callCount === 1
            ? [{ cuenta_id: '11100501', deb: '500000', cred: '0' }]
            : [{ cuenta_id: '11100501', deb: '300000', cred: '100000' }];

        return {
          innerJoin: vi.fn().mockReturnThis(),
          where: vi.fn().mockReturnThis(),
          andWhere: vi.fn().mockReturnThis(),
          select: vi.fn().mockReturnThis(),
          addSelect: vi.fn().mockReturnThis(),
          groupBy: vi.fn().mockReturnThis(),
          getRawMany: vi.fn().mockResolvedValue(rows),
        };
      }),
    };

    service = new ConsultasJerarquicasService(mockPucRepo, mockLineaRepo);
  });

  it('debe consolidar saldos hacia arriba desde Auxiliar (nivel 5) hasta Clase (nivel 1)', async () => {
    const nodos = await service.consultarPucJerarquico('emp-1', '2026-10-01', '2026-10-31', 5, false);

    expect(nodos).toHaveLength(5);
    expect(nodos[0].codigo).toBe('1');
    expect(nodos[0].nivel_profundidad).toBe(1);
    expect(nodos[0].saldo_inicial).toBe(500000);
    expect(nodos[0].debitos_periodo).toBe(300000);
    expect(nodos[0].creditos_periodo).toBe(100000);
    expect(nodos[0].saldo_final).toBe(700000);

    expect(nodos[4].codigo).toBe('11100501');
    expect(nodos[4].nivel_profundidad).toBe(5);
    expect(nodos[4].saldo_final).toBe(700000);
  });

  it('debe respetar nivel_max cuando se solicita agregación hasta nivel 3 (Cuenta)', async () => {
    const nodos = await service.consultarPucJerarquico('emp-1', '2026-10-01', '2026-10-31', 3, false);

    expect(nodos).toHaveLength(3);
    expect(nodos.map((n) => n.codigo)).toEqual(['1', '11', '1110']);
    expect(nodos[2].saldo_final).toBe(700000);
  });
});
