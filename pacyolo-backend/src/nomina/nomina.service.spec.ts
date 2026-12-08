import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NominaService } from './nomina.service.js';
import {
  liquidarDetalleEmpleado,
  generarXmlYCuneNominaDian,
} from './nomina-calculo.helper.js';
import {
  calcularDiasComerciales360,
  calcularIndemnizacionArt64Cst,
  calcularLiquidacionDefinitivaExacta,
} from './nomina-liquidacion-contratos.helper.js';
import {
  generarArchivoPilaRes2388,
  generarArchivoDispersionAch,
} from './nomina-export.helper.js';
import {
  consolidarDetallesMensualesDian,
  generarXmlNominaIndividual102,
  generarXmlNominaAjuste103,
  construirZipArchivosDian,
  construirSobreSoapDian,
} from './nomina-dian.helper.js';
import { EstadoLibranzaPrestamo } from './entities/nomina-novedades-contratos.entity.js';
import {
  NivelRiesgoArl,
  TipoContratoLaboral,
} from './entities/nomina-maestros.entity.js';
import { EstadoNominaPeriodo } from './entities/nomina-liquidacion.entity.js';
import { TipoComprobante } from '../asientos/entities/asiento.entity.js';

describe('NominaService & Motor de Cálculo UGPP/DIAN (Sprint 13)', () => {
  const param2026 = {
    smmlv: 1423500,
    auxilio_transporte: 200000,
    uvt: 49799,
    aplica_exoneracion_art_114_1: true,
  };

  it('debe liquidar empleado <= 2 SMMLV con auxilio de transporte, salud 4%, pensión 4%, exoneración Art 114-1 y provisiones', () => {
    const contrato: any = {
      salario_basico: 2000000,
      es_salario_integral: false,
      aplica_auxilio_transporte: true,
      tipo_contrato: TipoContratoLaboral.TERMINO_INDEFINIDO,
      nivel_riesgo_arl: NivelRiesgoArl.I,
    };

    const res = liquidarDetalleEmpleado(contrato, param2026);
    expect(res.auxilio_transporte_periodo).toBe(200000);
    expect(res.total_devengado).toBe(2200000);
    expect(res.ibc_seguridad_social).toBe(2000000);
    expect(res.deduccion_salud).toBe(80000);
    expect(res.deduccion_pension).toBe(80000);
    expect(res.deduccion_fsp).toBe(0);
    expect(res.aporte_salud_patronal).toBe(0); // Exonerado Art. 114-1
    expect(res.aporte_pension_patronal).toBe(240000);
    expect(res.prov_cesantias).toBeGreaterThan(0);
  });

  it('debe aplicar Fondo de Solidaridad Pensional (1%) cuando IBC >= 4 SMMLV', () => {
    const contrato: any = {
      salario_basico: 7000000,
      es_salario_integral: false,
      aplica_auxilio_transporte: true,
      tipo_contrato: TipoContratoLaboral.TERMINO_INDEFINIDO,
      nivel_riesgo_arl: NivelRiesgoArl.II,
    };

    const res = liquidarDetalleEmpleado(contrato, param2026);
    expect(res.auxilio_transporte_periodo).toBe(0);
    expect(res.deduccion_fsp).toBe(70000);
  });

  it('debe generar XML DIAN NominaIndividual y CUNE SHA-384 válido (96 chars hex)', () => {
    const { cune, xml } = generarXmlYCuneNominaDian({
      empresaNit: '900123456',
      empresaRazonSocial: 'Acme SAS',
      numeroDocumento: 'NOM-202610-1-CTR-001',
      fechaGen: '2026-10-30',
      empleadoDocumento: '10203040',
      empleadoNombre: 'Juan Perez',
      devengadoTotal: 2200000,
      deducidoTotal: 160000,
      comprobanteTotal: 2040000,
    });

    expect(cune).toHaveLength(96);
    expect(xml).toContain('<NominaIndividual');
    expect(xml).toContain(`CUNE="${cune}"`);
  });

  it('debe causar nómina generando asiento CAU cuadrado al centavo (Débitos === Créditos)', async () => {
    const mockParamRepo: any = {
      findOne: vi.fn().mockResolvedValue({ ...param2026 }),
      create: vi.fn((d: any) => d),
    };
    const mockPeriodoRepo: any = {
      findOne: vi.fn().mockResolvedValue({
        id: 'per-1',
        empresa_id: 'emp-1',
        anio: 2026,
        mes: 10,
        numero_periodo: 1,
        fecha_fin: new Date('2026-10-30'),
        estado: EstadoNominaPeriodo.BORRADOR,
        total_devengado: 2200000,
        total_deducido: 160000,
        total_neto_pagar: 2040000,
        total_aportes_patronales: 330440,
        total_provisiones: 472920,
        detalles: [
          {
            id: 'det-1',
            auxilio_transporte_periodo: 200000,
            deduccion_retefuente: 0,
            total_devengado: 2200000,
            total_deducido: 160000,
            neto_pagar: 2040000,
            contrato: {
              codigo_contrato: 'CTR-01',
              empleado: { numero_identificacion: '12345', nombre_completo: 'Juan' },
            },
          },
        ],
      }),
      save: vi.fn(async (d: any) => d),
    };
    const mockDetalleRepo: any = { save: vi.fn(async (d: any) => d) };
    const mockPucRepo: any = {
      findOne: vi.fn(async ({ where }: any) => ({ id: `puc-${where.codigo}`, codigo: where.codigo })),
    };
    const mockEmpresaRepo: any = {
      findOne: vi.fn().mockResolvedValue({ id: 'emp-1', nit: '900123456', razon_social: 'Acme' }),
    };
    const mockAsientosService: any = {
      create: vi.fn(async (dto: any) => ({ id: 'cau-nom-1', numero_comprobante: 'CAU-000050', ...dto })),
    };
    const mockAuditoriaService: any = { registrarLog: vi.fn().mockResolvedValue(null) };

    const service = new NominaService(
      mockParamRepo,
      {} as any,
      mockPeriodoRepo,
      mockDetalleRepo,
      mockPucRepo,
      mockEmpresaRepo,
      mockAsientosService,
      mockAuditoriaService,
    );

    const res = await service.causarPeriodo('emp-1', 'per-1', { id: 'usr-1' });
    expect(res.periodo.estado).toBe(EstadoNominaPeriodo.CAUSADA);
    expect(mockAsientosService.create).toHaveBeenCalledWith(
      expect.objectContaining({
        tipo_comprobante: TipoComprobante.CAU,
        origen_sistema: 'NOMINA',
      }),
    );

    const lineas = mockAsientosService.create.mock.calls[0][0].lineas;
    const sumDeb = Number(lineas.reduce((a: number, l: any) => a + l.debito, 0).toFixed(2));
    const sumCred = Number(lineas.reduce((a: number, l: any) => a + l.credito, 0).toFixed(2));
    expect(sumDeb).toBe(sumCred);
  });

  it('debe ejecutar liquidación definitiva de contrato cerrándolo como RETIRADO con asiento CAU cuadrado', async () => {
    const mockParamRepo: any = {
      findOne: vi.fn().mockResolvedValue({ ...param2026 }),
      create: vi.fn((d: any) => d),
    };
    const mockContratoRepo: any = {
      findOne: vi.fn().mockResolvedValue({
        id: 'ctr-1',
        empresa_id: 'emp-1',
        tercero_id: 'ter-1',
        codigo_contrato: 'CTR-01',
        salario_basico: 3600000,
        es_salario_integral: false,
        fecha_ingreso: new Date('2026-01-01'),
        estado: 'ACTIVO',
        empleado: { nombre_completo: 'Carlos' },
      }),
      save: vi.fn(async (d: any) => d),
    };
    const mockPucRepo: any = {
      findOne: vi.fn(async ({ where }: any) => ({ id: `puc-${where.codigo}`, codigo: where.codigo })),
    };
    const mockAsientosService: any = {
      create: vi.fn(async (dto: any) => ({ id: 'cau-liq-1', numero_comprobante: 'CAU-000051', ...dto })),
    };
    const mockAuditoriaService: any = { registrarLog: vi.fn().mockResolvedValue(null) };

    const service = new NominaService(
      mockParamRepo,
      mockContratoRepo,
      {} as any,
      {} as any,
      mockPucRepo,
      {} as any,
      mockAsientosService,
      mockAuditoriaService,
    );

    const res = await service.liquidarDefinitivaContrato('ctr-1', {
      empresa_id: 'emp-1',
      fecha_retiro: '2026-06-30',
      indemnizacion: 500000,
    });

    expect(res.contrato.estado).toBe('RETIRADO');
    expect(res.resumen.total_liquidacion).toBeGreaterThan(500000);
    const lineas = mockAsientosService.create.mock.calls[0][0].lineas;
    const sumDeb = Number(lineas.reduce((a: number, l: any) => a + l.debito, 0).toFixed(2));
    const sumCred = Number(lineas.reduce((a: number, l: any) => a + l.credito, 0).toFixed(2));
    expect(sumDeb).toBe(sumCred);
  });

  it('debe liquidar conceptos parametrizados (horas Ley 2101 + regla 40% Ley 1393 + tope 25 SMMLV) y respetar tipos de contrato configurables', () => {
    const contrato: any = {
      salario_basico: 2200000,
      es_salario_integral: false,
      aplica_auxilio_transporte: false,
      tipo_contrato: 'TERMINO_INDEFINIDO',
      nivel_riesgo_arl: NivelRiesgoArl.I,
    };
    const paramExtendido = {
      ...param2026,
      horas_mensuales_jornada: 220,
      porcentaje_limite_no_salarial: 40,
      tope_ibc_smmlv: 25,
    };
    const conceptosCatalogo: any[] = [
      {
        id: 'c-hed',
        codigo: 'HED',
        nombre: 'Hora Extra Diurna',
        naturaleza: 'DEVENGO',
        categoria_dian: 'HORA_EXTRA',
        modo_calculo: 'HORAS_FACTOR',
        factor_porcentaje: 1.25,
        es_constitutivo_salario: true,
        afecta_ibc: true,
        afecta_prestaciones: true,
      },
      {
        id: 'c-bono-ns',
        codigo: 'BONO_NO_SALARIAL',
        nombre: 'Bono No Salarial Art 128',
        naturaleza: 'DEVENGO',
        categoria_dian: 'BONIFICACION',
        modo_calculo: 'VALOR_FIJO',
        factor_porcentaje: 1,
        es_constitutivo_salario: false,
        afecta_ibc: false,
        afecta_prestaciones: false,
      },
    ];

    const res = liquidarDetalleEmpleado(
      contrato,
      paramExtendido,
      {
        dias_trabajados: 30,
        novedades_conceptos: [
          { codigo_concepto: 'HED', cantidad: 4 },
          { codigo_concepto: 'BONO_NO_SALARIAL', valor: 2000000 },
        ],
      },
      { conceptosCatalogo },
    );

    // Hora ordinaria = 2.200.000 / 220 = 10.000; 4 HED * 1.25 = 50.000
    expect(res.horas_extras_diurnas_valor).toBe(50000);
    expect(res.otros_devengos_no_salariales).toBe(2000000);
    // Total remuneracion = 2.250.000 + 2.000.000 = 4.250.000; 40% = 1.700.000 -> exceso = 300.000
    expect(res.exceso_40_ley_1393).toBe(300000);
    expect(res.ibc_seguridad_social).toBe(2550000);
    expect(res.conceptos_calculados.some((x) => x.codigo_concepto === 'BONO_NO_SALARIAL')).toBe(true);
  });

  it('debe validar piso 13 SMMLV al crear o actualizar contrato Salario Integral', async () => {
    const mockParamRepo: any = {
      findOne: vi.fn().mockResolvedValue({ ...param2026 }),
      create: vi.fn((d: any) => d),
    };
    const mockContratoRepo: any = {
      findOne: vi.fn().mockResolvedValue(null),
      create: vi.fn((d: any) => d),
      save: vi.fn(async (d: any) => d),
    };
    const mockTipoContratoRepo: any = {
      findOne: vi.fn().mockResolvedValue({
        id: 'tc-int',
        codigo: 'SALARIO_INTEGRAL',
        salario_minimo_smmlv: 13,
        es_salario_integral_defecto: true,
        aplica_auxilio_transporte: false,
      }),
    };

    const service = new NominaService(
      mockParamRepo,
      mockContratoRepo,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      { registrarLog: vi.fn() } as any,
      undefined,
      undefined,
      mockTipoContratoRepo,
    );

    await expect(
      service.crearContrato({
        empresa_id: 'emp-1',
        tercero_id: 'ter-1',
        codigo_contrato: 'CTR-INT',
        tipo_contrato: 'SALARIO_INTEGRAL',
        cargo: 'Gerente',
        salario_basico: 5000000,
        fecha_ingreso: '2026-01-01',
      }),
    ).rejects.toThrow('13 SMMLV');
  });

  it('debe calcular liquidación definitiva comercial 360 días (cortes, auxilio, vacaciones disfrutadas e indemnización Art 64 CST) y excluir Aprendizaje SENA', () => {
    expect(calcularDiasComerciales360('2026-01-01', '2026-06-30')).toBe(180);
    expect(calcularDiasComerciales360('2026-07-01', '2026-12-31')).toBe(180);

    const calc = calcularLiquidacionDefinitivaExacta({
      contrato: {
        tipo_contrato: 'TERMINO_INDEFINIDO',
        salario_basico: 2000000,
        es_salario_integral: false,
        aplica_auxilio_transporte: true,
        fecha_ingreso: new Date('2025-01-01'),
        fecha_fin_contrato: null,
        dias_vacaciones_disfrutados: 15,
        ultimo_corte_cesantias: null,
        ultimo_corte_prima: null,
      },
      smmlv: 1423500,
      auxilioTransporte: 200000,
      fechaRetiro: '2026-06-30',
      causalRetiro: 'SIN_JUSTA_CAUSA',
      diasSalarioPendiente: 5,
    });

    // Base prestaciones = 2.000.000 + 200.000 = 2.200.000; 180 dias desde 2026-01-01 => Cesantias = 1.100.000, Prima = 1.100.000
    expect(calc.dias_cesantias).toBe(180);
    expect(calc.dias_prima).toBe(180);
    expect(calc.cesantias).toBe(1100000);
    expect(calc.prima).toBe(1100000);
    // 540 dias totales = 22.5 dias vacaciones causados - 15 disfrutados = 7.5 pendientes sobre salario 2M => 500.000
    expect(calc.dias_vacaciones_pendientes).toBe(7.5);
    expect(calc.vacaciones).toBe(500000);
    // Indemnizacion Art 64 CST: 1.5 anios => 30 + (0.5 * 20) = 40 dias sobre 2.000.000/30
    expect(calc.dias_indemnizacion_sugeridos).toBe(40);
    expect(calc.indemnizacion).toBeCloseTo((2000000 / 30) * 40, 1);

    const sena = calcularLiquidacionDefinitivaExacta({
      contrato: {
        tipo_contrato: 'APRENDIZAJE_SENA',
        salario_basico: 1423500,
        es_salario_integral: false,
        aplica_auxilio_transporte: false,
        fecha_ingreso: new Date('2026-01-01'),
        fecha_fin_contrato: new Date('2026-12-30'),
        dias_vacaciones_disfrutados: 0,
        ultimo_corte_cesantias: null,
        ultimo_corte_prima: null,
      },
      smmlv: 1423500,
      auxilioTransporte: 200000,
      fechaRetiro: '2026-06-30',
    });
    expect(sena.cesantias).toBe(0);
    expect(sena.prima).toBe(0);
    expect(sena.vacaciones).toBe(0);

    const indemAlto = calcularIndemnizacionArt64Cst({
      causal: 'SIN_JUSTA_CAUSA',
      tipoContrato: 'TERMINO_INDEFINIDO',
      salarioBasico: 16000000,
      smmlv: 1423500,
      fechaIngreso: '2026-01-01',
      fechaRetiro: '2026-06-30',
    });
    expect(indemAlto.dias_indemnizacion).toBe(20); // >= 10 SMMLV: 20 dias primer anio
  });

  it('debe aplicar Retefuente Procedimiento 2 y deducibles (dependientes + AFC) con tope Ley 2277', () => {
    const res = liquidarDetalleEmpleado(
      {
        salario_basico: 10000000,
        es_salario_integral: false,
        aplica_auxilio_transporte: false,
        tipo_contrato: TipoContratoLaboral.TERMINO_INDEFINIDO,
        nivel_riesgo_arl: NivelRiesgoArl.I,
        procedimiento_retefuente: 2,
        porcentaje_retefuente_proc2: 10,
        dependientes_economicos: true,
        deduccion_medicina_prepagada: 500000,
        aporte_voluntario_afc: 500000,
      } as any,
      param2026,
      { dias_trabajados: 30 },
    );

    expect(res.deduccion_retefuente).toBeGreaterThan(0);
    // Verifica que aplicó 10% sobre base gravable > 0 (y mucho menor a 10% de 10M gracias a exentas/deducibles)
    expect(res.deduccion_retefuente).toBeLessThan(800000);
  });

  it('debe inyectar automáticamente cuota de libranza activa en liquidarPeriodo y descontar saldo al causarPeriodo', async () => {
    const periodoBorrador: any = {
      id: 'per-lib-1',
      empresa_id: 'emp-1',
      anio: 2026,
      mes: 6,
      numero_periodo: 1,
      frecuencia: 'MENSUAL',
      fecha_inicio: new Date('2026-06-01'),
      fecha_fin: new Date('2026-06-30'),
      fecha_pago: new Date('2026-06-30'),
      estado: EstadoNominaPeriodo.BORRADOR,
      detalles: [],
    };
    const libranzaRow: any = {
      id: 'lib-1',
      empresa_id: 'emp-1',
      contrato_id: 'ctr-1',
      codigo_concepto: 'LIBRANZA',
      descripcion: 'Crédito Libranza',
      valor_total: 600000,
      valor_cuota: 200000,
      saldo_pendiente: 600000,
      cuotas_totales: 3,
      cuotas_pagadas: 0,
      fecha_inicio: new Date('2026-01-01'),
      estado: EstadoLibranzaPrestamo.ACTIVO,
    };
    const contratoMock: any = {
      id: 'ctr-1',
      empresa_id: 'emp-1',
      codigo_contrato: 'CTR-LIB',
      tipo_contrato: 'TERMINO_INDEFINIDO',
      area_contable: 'VENTAS',
      salario_basico: 2000000,
      es_salario_integral: false,
      aplica_auxilio_transporte: true,
      nivel_riesgo_arl: NivelRiesgoArl.I,
      estado: 'ACTIVO',
      empleado: { nombre_completo: 'Laura', numero_identificacion: '1234' },
    };

    const mockLibranzaRepo: any = {
      find: vi.fn().mockResolvedValue([libranzaRow]),
      save: vi.fn(async (d: any) => d),
    };
    const mockPeriodoRepo: any = {
      findOne: vi.fn().mockResolvedValue(null),
      create: vi.fn(() => ({ ...periodoBorrador })),
      save: vi.fn(async (d: any) => ({ ...periodoBorrador, ...d })),
    };
    const mockDetalleRepo: any = {
      create: vi.fn((d: any) => ({ id: 'det-lib-1', ...d, contrato: contratoMock })),
      save: vi.fn(async (d: any) => d),
      delete: vi.fn(),
    };
    const mockAsientosService: any = {
      create: vi.fn(async (dto: any) => ({ id: 'as-lib-1', numero_comprobante: 'CAU-99', ...dto })),
    };

    const service = new NominaService(
      { findOne: vi.fn().mockResolvedValue({ ...param2026 }), create: vi.fn((d: any) => d) } as any,
      { find: vi.fn().mockResolvedValue([contratoMock]) } as any,
      mockPeriodoRepo,
      mockDetalleRepo,
      { findOne: vi.fn(async ({ where }: any) => ({ id: `puc-${where.codigo}`, codigo: where.codigo })) } as any,
      { findOne: vi.fn().mockResolvedValue({ nit: '9001', razon_social: 'ACME' }) } as any,
      mockAsientosService,
      { registrarLog: vi.fn().mockResolvedValue(null) } as any,
      undefined,
      undefined,
      undefined,
      undefined,
      mockLibranzaRepo,
    );

    const liq = await service.liquidarPeriodo({
      empresa_id: 'emp-1',
      anio: 2026,
      mes: 6,
      numero_periodo: 1,
      frecuencia: 'MENSUAL' as any,
      fecha_inicio: '2026-06-01',
      fecha_fin: '2026-06-30',
      fecha_pago: '2026-06-30',
    });

    expect(liq.detalles[0].otras_deducciones).toBe(200000);
    expect(libranzaRow.saldo_pendiente).toBe(600000); // No se descuenta sino hasta causar

    mockPeriodoRepo.findOne.mockResolvedValueOnce({ ...liq, estado: EstadoNominaPeriodo.BORRADOR });
    await service.causarPeriodo('emp-1', liq.id);

    expect(libranzaRow.saldo_pendiente).toBe(400000);
    expect(libranzaRow.cuotas_pagadas).toBe(1);
    const lineas = mockAsientosService.create.mock.calls[0][0].lineas;
    // Verifica que contabilizó gasto de sueldos del empleado en 5205 por area_contable = VENTAS
    expect(lineas.some((l: any) => l.cuenta_id === 'puc-520506' && l.debito > 0)).toBe(true);
  });

  it('debe liquidar incapacidades EPS (con piso SMMLV), licencias no remuneradas y vacaciones diferenciando días PILA y ARL', () => {
    const contrato: any = {
      salario_basico: 3000000, // $100.000 / día
      es_salario_integral: false,
      aplica_auxilio_transporte: false,
      tipo_contrato: TipoContratoLaboral.TERMINO_INDEFINIDO,
      nivel_riesgo_arl: NivelRiesgoArl.I,
    };

    const res = liquidarDetalleEmpleado(contrato, param2026, {
      dias_trabajados: 15,
      dias_incapacidad_eps: 5,
      dias_licencia_no_remunerada: 5,
      dias_vacaciones_disfrutados: 5,
    });

    // 15 trabajados + 5 incap + 5 lic NR + 5 vac disf = 30 días cotizados PILA
    expect(res.dias_cotizados_pila).toBe(30);
    expect(res.dias_incapacidad_eps).toBe(5);
    expect(res.dias_licencia_no_remunerada).toBe(5);
    expect(res.dias_vacaciones).toBe(5);
    // Sueldo básico 15d = 1.500.000; Incap EPS 5d al 66.67% = 333.350 (> SMMLV/30*5 = 237.250)
    expect(res.sueldo_basico_periodo).toBe(1500000);
    expect(res.valor_incapacidades_licencias).toBeCloseTo(333350, 0);
    // Vacaciones disfrutadas 5d = 500.000
    expect(res.valor_vacaciones).toBe(500000);
    // ARL solo aplica sobre los 15 días efectivamente trabajados, no sobre incapacidad/vacaciones/licencia NR
    const ibcActivoEsperado = Number(((res.ibc_seguridad_social - 500000) * (15 / 30)).toFixed(2));
    expect(res.aporte_arl).toBeCloseTo(ibcActivoEsperado * 0.00522, 1);
  });

  it('debe exigir orden LIFO al anular período (Pilar 5), contabilizar por tercero_id/centro_costo_id y reversar libranzas', async () => {
    const contratoMock: any = {
      id: 'ctr-1',
      empresa_id: 'emp-1',
      tercero_id: 'ter-emp-1',
      centro_costo_id: 'cc-adm-1',
      codigo_contrato: 'CTR-01',
      tipo_contrato: 'TERMINO_INDEFINIDO',
      area_contable: 'ADMIN',
      salario_basico: 3000000,
      es_salario_integral: false,
      aplica_auxilio_transporte: false,
      dias_vacaciones_disfrutados: 0,
      nivel_riesgo_arl: NivelRiesgoArl.I,
      empleado: { nombre_completo: 'Andrés', numero_identificacion: '9010' },
    };
    const libranzaRow: any = {
      id: 'lib-2',
      empresa_id: 'emp-1',
      contrato_id: 'ctr-1',
      valor_total: 400000,
      valor_cuota: 100000,
      saldo_pendiente: 300000,
      cuotas_totales: 4,
      cuotas_pagadas: 1,
      fecha_inicio: new Date('2026-01-01'),
      estado: EstadoLibranzaPrestamo.ACTIVO,
    };
    const periodoState: any = {
      id: 'per-lifo-1',
      empresa_id: 'emp-1',
      anio: 2026,
      mes: 8,
      numero_periodo: 1,
      fecha_fin: new Date('2026-08-30'),
      estado: EstadoNominaPeriodo.CAUSADA,
      asiento_causacion_id: 'as-cau-1',
      asiento_pago_id: null,
      total_devengado: 3000000,
      total_deducido: 240000,
      total_neto_pagar: 2760000,
      total_aportes_patronales: 500000,
      total_provisiones: 650000,
      detalles: [
        {
          id: 'det-1',
          contrato_id: 'ctr-1',
          contrato: contratoMock,
          dias_vacaciones: 5,
          auxilio_transporte_periodo: 0,
          total_devengado: 3000000,
          deduccion_retefuente: 0,
          total_deducido: 240000,
          neto_pagar: 2760000,
          total_aportes_patronales: 500000,
          total_provisiones: 650000,
          estado_dian: 'GENERADO',
        },
      ],
    };

    const mockPeriodoRepo: any = {
      findOne: vi.fn(async () => ({ ...periodoState })),
      save: vi.fn(async (d: any) => Object.assign(periodoState, d)),
    };
    const mockAsientosService: any = {
      create: vi.fn(async (d: any) => ({ id: 'as-new', numero_comprobante: 'CAU-10', ...d })),
      anular: vi.fn(async () => ({ estado: 'ANULADO' })),
    };

    const service = new NominaService(
      { findOne: vi.fn().mockResolvedValue({ ...param2026 }), create: vi.fn((d: any) => d) } as any,
      { save: vi.fn(async (d: any) => d) } as any,
      mockPeriodoRepo,
      { save: vi.fn(async (d: any) => d) } as any,
      { findOne: vi.fn(async ({ where }: any) => ({ id: `puc-${where.codigo}`, codigo: where.codigo })) } as any,
      { findOne: vi.fn().mockResolvedValue({ nit: '9001', razon_social: 'ACME' }) } as any,
      mockAsientosService,
      { registrarLog: vi.fn().mockResolvedValue(null) } as any,
      undefined,
      undefined,
      undefined,
      undefined,
      { find: vi.fn().mockResolvedValue([libranzaRow]), save: vi.fn(async (d: any) => d) } as any,
    );

    // Causar un borrador debe etiquetar líneas con tercero_id y centro_costo_id por empleado
    periodoState.estado = EstadoNominaPeriodo.BORRADOR;
    await service.causarPeriodo('emp-1', 'per-lifo-1');
    const cauLineas = mockAsientosService.create.mock.calls[0][0].lineas;
    expect(cauLineas.every((l: any) => l.tercero_id === 'ter-emp-1' && l.centro_costo_id === 'cc-adm-1')).toBe(true);
    expect(contratoMock.dias_vacaciones_disfrutados).toBe(5);
    expect(libranzaRow.saldo_pendiente).toBe(200000);
    expect(libranzaRow.cuotas_pagadas).toBe(2);

    // Si está PAGADA, anularPeriodo directo debe fallar por Pilar 5 (orden LIFO)
    periodoState.estado = EstadoNominaPeriodo.PAGADA;
    periodoState.asiento_pago_id = 'as-egr-1';
    await expect(service.anularPeriodo('emp-1', 'per-lifo-1', 'Error')).rejects.toThrow('LIFO');

    // Reversar pago -> vuelve a CAUSADA; luego anularPeriodo -> revierte CAU, vacaciones y libranza
    await service.anularPagoPeriodo('emp-1', 'per-lifo-1', 'Reverso cheque');
    expect(periodoState.estado).toBe(EstadoNominaPeriodo.CAUSADA);
    expect(periodoState.asiento_pago_id).toBeNull();

    await service.anularPeriodo('emp-1', 'per-lifo-1', 'Corregir novedades');
    expect(periodoState.estado).toBe(EstadoNominaPeriodo.ANULADA);
    expect(contratoMock.dias_vacaciones_disfrutados).toBe(0);
    expect(libranzaRow.saldo_pendiente).toBe(300000);
    expect(libranzaRow.cuotas_pagadas).toBe(1);
  });

  it('debe generar archivo plano PILA (Res. 2388) y archivos de Dispersión Bancaria ACH/PAB detectando cuentas faltantes', () => {
    const empresa: any = { nit: '900123456', digito_verificacion: 7, razon_social: 'MEGA EMPRESA SAS' };
    const periodo: any = {
      anio: 2026,
      mes: 11,
      numero_periodo: 1,
      fecha_fin: new Date('2026-11-30'),
      fecha_pago: new Date('2026-11-30'),
    };
    const detalles: any[] = [
      {
        dias_trabajados: 25,
        dias_cotizados_pila: 30,
        dias_incapacidad_eps: 5,
        ibc_seguridad_social: 3000000,
        deduccion_salud: 120000,
        deduccion_pension: 120000,
        deduccion_fsp: 0,
        aporte_salud_patronal: 0,
        aporte_pension_patronal: 360000,
        aporte_arl: 13050,
        aporte_caja: 100000,
        aporte_sena: 0,
        aporte_icbf: 0,
        neto_pagar: 2760000,
        contrato: {
          codigo_contrato: 'CTR-01',
          tipo_contrato: 'TERMINO_INDEFINIDO',
          salario_basico: 3000000,
          eps_nombre: 'SURA',
          afp_nombre: 'PORVENIR',
          banco_pago_nombre: 'BANCOLOMBIA',
          tipo_cuenta_pago: 'AHORROS',
          numero_cuenta_pago: '12345678901',
          codigo_banco_ach: '1007',
          empleado: {
            tipo_identificacion: 'CC',
            numero_identificacion: '10203040',
            nombre_completo: 'María Pérez',
          },
        },
      },
      {
        dias_trabajados: 30,
        dias_cotizados_pila: 30,
        ibc_seguridad_social: 1500000,
        deduccion_salud: 60000,
        deduccion_pension: 60000,
        deduccion_fsp: 0,
        aporte_salud_patronal: 0,
        aporte_pension_patronal: 180000,
        aporte_arl: 7830,
        aporte_caja: 60000,
        aporte_sena: 0,
        aporte_icbf: 0,
        neto_pagar: 1380000,
        contrato: {
          codigo_contrato: 'CTR-02',
          tipo_contrato: 'TERMINO_FIJO',
          salario_basico: 1500000,
          empleado: {
            tipo_identificacion: 'CC',
            numero_identificacion: '50607080',
            nombre_completo: 'Pedro Gómez',
          },
        },
      },
    ];

    const pila = generarArchivoPilaRes2388({ empresa, periodo, detalles });
    expect(pila.filename).toBe('PILA_2388_202611_P1.txt');
    const lineasPila = pila.contenido.split('\r\n');
    expect(lineasPila.length).toBe(3); // 01 encabezado + 2 registros tipo 02
    expect(lineasPila[0].startsWith('01')).toBe(true);
    expect(lineasPila[1].startsWith('0200001')).toBe(true);
    expect(pila.resumen_pila.total_cotizantes).toBe(2);
    expect(pila.resumen_pila.total_general_pila).toBeGreaterThan(1000000);

    const pab = generarArchivoDispersionAch({
      empresa,
      periodo,
      detalles,
      formato: 'BANCOLOMBIA_PAB',
      cuentaOrigen: '555666777',
    });
    expect(pab.filename).toContain('BANCOLOMBIA_PAB');
    expect(pab.total_registros).toBe(2);
    expect(pab.total_dispersion).toBe(4140000);
    expect(pab.sin_cuenta_bancaria.length).toBe(1);
    expect(pab.sin_cuenta_bancaria[0].codigo_contrato).toBe('CTR-02');
  });

  it('debe importar masivamente novedades emparejando por NIT y código de contrato', async () => {
    const c1: any = {
      id: 'ctr-1',
      codigo_contrato: 'CTR-10',
      tipo_contrato: 'TERMINO_INDEFINIDO',
      salario_basico: 2200000,
      aplica_auxilio_transporte: false,
      nivel_riesgo_arl: NivelRiesgoArl.I,
      empleado: { numero_identificacion: '1010', nombre_completo: 'Sofía' },
    };
    const periodoSave = {
      id: 'per-mas-1',
      empresa_id: 'emp-1',
      anio: 2026,
      mes: 11,
      numero_periodo: 1,
      estado: EstadoNominaPeriodo.BORRADOR,
      detalles: [],
    };

    const service = new NominaService(
      { findOne: vi.fn().mockResolvedValue({ ...param2026 }), create: vi.fn((d: any) => d) } as any,
      { find: vi.fn().mockResolvedValue([c1]) } as any,
      {
        findOne: vi.fn().mockResolvedValue(null),
        create: vi.fn(() => ({ ...periodoSave })),
        save: vi.fn(async (d: any) => ({ ...periodoSave, ...d })),
      } as any,
      { create: vi.fn((d: any) => ({ id: 'det-m', ...d })), save: vi.fn(async (d: any) => d), delete: vi.fn() } as any,
      {} as any,
      {} as any,
      {} as any,
      { registrarLog: vi.fn() } as any,
    );

    const res = await service.importarNovedadesMasivo({
      empresa_id: 'emp-1',
      anio: 2026,
      mes: 11,
      numero_periodo: 1,
      frecuencia: 'MENSUAL' as any,
      fecha_inicio: '2026-11-01',
      fecha_fin: '2026-11-30',
      fecha_pago: '2026-11-30',
      filas: [
        { numero_identificacion: '1010', dias_trabajados: 30, comisiones: 350000 },
        { numero_identificacion: '9999', dias_trabajados: 30 },
      ],
    });

    expect(res.contratos_emparejados).toBe(1);
    expect(res.advertencias_no_encontrados).toEqual([{ fila: 2, referencia: '9999' }]);
    expect(res.periodo.detalles[0].comisiones_bonificaciones).toBe(350000);
  });

  it('debe consolidar Q1+Q2 mensual, generar XML DIAN Tipo 102/103 completos con CUNE oficial, ZIP PKZIP y SOAP', async () => {
    const empresa: any = { nit: '900555111', dv: '3', razon_social: 'TECNOLOGIA SAS', codigo_municipio: '11001' };
    const contratoMock: any = {
      id: 'ctr-q',
      codigo_contrato: 'CTR-Q1',
      tipo_contrato: 'TERMINO_INDEFINIDO',
      salario_basico: 3000000,
      fecha_ingreso: new Date('2025-01-01'),
      empleado: { numero_identificacion: '80901020', nombre_completo: 'Camila Torres Duarte' },
    };
    const q1: any = {
      contrato_id: 'ctr-q',
      contrato: contratoMock,
      dias_trabajados: 15,
      sueldo_basico_periodo: 1500000,
      auxilio_transporte_periodo: 0,
      total_devengado: 1500000,
      deduccion_salud: 60000,
      deduccion_pension: 60000,
      total_deducido: 120000,
      neto_pagar: 1380000,
    };
    const q2: any = { ...q1, comisiones_bonificaciones: 200000, total_devengado: 1700000, neto_pagar: 1580000 };

    const consolidados = consolidarDetallesMensualesDian([q1, q2]);
    expect(consolidados.length).toBe(1);
    expect(consolidados[0].dias_trabajados).toBe(30);
    expect(consolidados[0].total_devengado).toBe(3200000);

    const xml102 = generarXmlNominaIndividual102({
      empresa,
      periodo: {
        anio: 2026,
        mes: 12,
        fecha_inicio: new Date('2026-12-01'),
        fecha_fin: new Date('2026-12-30'),
        fecha_pago: new Date('2026-12-30'),
        frecuencia: 'MENSUAL' as any,
      },
      detalle: consolidados[0],
      consecutivo: '2026120001',
      config: { ambiente: '2', prefijoNe: 'NE', softwareId: 'soft-1', softwarePin: '99887' },
    });

    expect(xml102.cune).toHaveLength(96);
    expect(xml102.xml).toContain('<NominaIndividual ');
    expect(xml102.xml).toContain('TipoXML="102"');
    expect(xml102.xml).toContain('<ProveedorXML ');
    expect(xml102.xml).toContain('<CodigoQR>');
    expect(xml102.xml).toContain('<ds:Signature ');

    const zip = construirZipArchivosDian([{ nombre: `${xml102.numeroDocumento}.xml`, contenido: xml102.xml }]);
    expect(zip.subarray(0, 2).toString('utf8')).toBe('PK');

    const soap = construirSobreSoapDian({
      zipBase64: zip.toString('base64'),
      nombreZip: 'NOMINA.zip',
      ambiente: '2',
      testsetId: 'test-set-123',
    });
    expect(soap.accion).toBe('SendTestSetAsync');
    expect(soap.soapEnvelope).toContain('test-set-123');

    const xml103 = generarXmlNominaAjuste103({
      empresa,
      periodo: {
        anio: 2026,
        mes: 12,
        fecha_inicio: new Date('2026-12-01'),
        fecha_fin: new Date('2026-12-30'),
        fecha_pago: new Date('2026-12-30'),
        frecuencia: 'MENSUAL' as any,
      },
      detalle: consolidados[0],
      tipoNota: 2,
      numeroPred: xml102.numeroDocumento,
      cunePred: xml102.cune,
      fechaGenPred: '2026-12-30',
      consecutivo: '2026120001',
    });
    expect(xml103.cune).toHaveLength(96);
    expect(xml103.xml).toContain('<NominaIndividualDeAjuste ');
    expect(xml103.xml).toContain('<TipoNota>2</TipoNota>');
    expect(xml103.xml).toContain(`CUNEPred="${xml102.cune}"`);
  });
});
