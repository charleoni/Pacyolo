import { describe, it, expect, vi, beforeEach } from 'vitest';
import { EstadosFinancierosService } from './estados-financieros.service.js';
import { NaturalezaCuenta } from '../puc/entities/puc.entity.js';

describe('EstadosFinancierosService — Los 5 Estados Financieros NIIF (Sprint 11.7)', () => {
  let service: EstadosFinancierosService;
  let mockConsultasService: any;

  beforeEach(() => {
    const nodosBase = [
      { id: '1', codigo: '1', nombre: 'ACTIVO', nivel_profundidad: 1, clase: 'ACTIVO', naturaleza: NaturalezaCuenta.DEBITO, permite_movimiento: false, saldo_inicial: 1000000, debitos_periodo: 600000, creditos_periodo: 200000, saldo_final: 1400000 },
      { id: '11', codigo: '11', nombre: 'DISPONIBLE', nivel_profundidad: 2, clase: 'ACTIVO', naturaleza: NaturalezaCuenta.DEBITO, permite_movimiento: false, saldo_inicial: 1000000, debitos_periodo: 600000, creditos_periodo: 200000, saldo_final: 1400000 },
      { id: '1110', codigo: '1110', nombre: 'BANCOS', nivel_profundidad: 3, clase: 'ACTIVO', naturaleza: NaturalezaCuenta.DEBITO, permite_movimiento: false, saldo_inicial: 1000000, debitos_periodo: 600000, creditos_periodo: 200000, saldo_final: 1400000 },
      { id: '2', codigo: '2', nombre: 'PASIVO', nivel_profundidad: 1, clase: 'PASIVO', naturaleza: NaturalezaCuenta.CREDITO, permite_movimiento: false, saldo_inicial: 0, debitos_periodo: 0, creditos_periodo: 0, saldo_final: 0 },
      { id: '3', codigo: '3', nombre: 'PATRIMONIO', nivel_profundidad: 1, clase: 'PATRIMONIO', naturaleza: NaturalezaCuenta.CREDITO, permite_movimiento: false, saldo_inicial: 1000000, debitos_periodo: 0, creditos_periodo: 0, saldo_final: 1000000 },
      { id: '31', codigo: '31', nombre: 'CAPITAL SOCIAL', nivel_profundidad: 2, clase: 'PATRIMONIO', naturaleza: NaturalezaCuenta.CREDITO, permite_movimiento: false, saldo_inicial: 1000000, debitos_periodo: 0, creditos_periodo: 0, saldo_final: 1000000 },
      { id: '4', codigo: '4', nombre: 'INGRESOS', nivel_profundidad: 1, clase: 'INGRESO', naturaleza: NaturalezaCuenta.CREDITO, permite_movimiento: false, saldo_inicial: 0, debitos_periodo: 0, creditos_periodo: 600000, saldo_final: 600000 },
      { id: '41', codigo: '41', nombre: 'OPERACIONALES', nivel_profundidad: 2, clase: 'INGRESO', naturaleza: NaturalezaCuenta.CREDITO, permite_movimiento: false, saldo_inicial: 0, debitos_periodo: 0, creditos_periodo: 600000, saldo_final: 600000 },
      { id: '5', codigo: '5', nombre: 'GASTOS', nivel_profundidad: 1, clase: 'GASTO', naturaleza: NaturalezaCuenta.DEBITO, permite_movimiento: false, saldo_inicial: 0, debitos_periodo: 200000, creditos_periodo: 0, saldo_final: 200000 },
      { id: '51', codigo: '51', nombre: 'OPERACIONALES ADMON', nivel_profundidad: 2, clase: 'GASTO', naturaleza: NaturalezaCuenta.DEBITO, permite_movimiento: false, saldo_inicial: 0, debitos_periodo: 200000, creditos_periodo: 0, saldo_final: 200000 },
    ];

    mockConsultasService = {
      consultarPucJerarquico: vi.fn().mockResolvedValue(nodosBase),
    };

    service = new EstadosFinancierosService(mockConsultasService);
  });

  it('1. debe generar Estado de Situación Financiera con ecuación patrimonial exacta', async () => {
    const esf = await service.estadoSituacionFinanciera('emp-1', '2026-01-01', '2026-10-31');
    expect(esf.activo.total_activo).toBe(1400000);
    expect(esf.patrimonio.resultado_periodo_actual).toBe(400000);
    expect(esf.patrimonio.total_patrimonio).toBe(1400000);
    expect(esf.ecuacion_patrimonial.diferencia).toBe(0);
  });

  it('2. debe generar Estado de Resultado Integral con utilidad bruta, operacional y neta', async () => {
    const eri = await service.estadoResultadoIntegral('emp-1', '2026-01-01', '2026-10-31');
    expect(eri.secciones.ingresos_operacionales).toBe(600000);
    expect(eri.secciones.gastos_administracion).toBe(200000);
    expect(eri.secciones.utilidad_neta_periodo).toBe(400000);
  });

  it('3. debe generar Estado de Cambios en el Patrimonio', async () => {
    const ecp = await service.estadoCambiosPatrimonio('emp-1', '2026-01-01', '2026-10-31');
    expect(ecp.totales.patrimonio_inicial).toBe(1000000);
    expect(ecp.totales.patrimonio_final_con_resultado).toBe(1400000);
  });

  it('4. debe generar Estado de Flujos de Efectivo NIC 7 conciliado con la variación del disponible', async () => {
    const efe = await service.estadoFlujosEfectivo('emp-1', '2026-01-01', '2026-10-31');
    expect(efe.resumen_efectivo.efectivo_inicial).toBe(1000000);
    expect(efe.resumen_efectivo.efectivo_final).toBe(1400000);
    expect(efe.resumen_efectivo.variacion_neta_efectivo).toBe(400000);
    expect(efe.metodo_indirecto.flujo_neto_calculado).toBe(400000);
  });

  it('5. debe generar Notas y Revelaciones NIIF con políticas y desglose analítico', async () => {
    const notas = await service.notasRevelaciones('emp-1', '2026-01-01', '2026-10-31');
    expect(notas.politicas_contables_principales.length).toBeGreaterThanOrEqual(4);
    expect(notas.revelaciones_analiticas.nota_efectivo_disponible_11).toHaveLength(1);
  });
});
