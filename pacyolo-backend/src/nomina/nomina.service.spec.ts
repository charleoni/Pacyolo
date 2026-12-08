import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NominaService } from './nomina.service.js';
import {
  liquidarDetalleEmpleado,
  generarXmlYCuneNominaDian,
} from './nomina-calculo.helper.js';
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
});
