import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AuditoriaSustantivaService } from './auditoria-sustantiva.service.js';
import { XbrlService } from './xbrl.service.js';
import { GrupoNiifXbrl } from './entities/xbrl-mapeo.entity.js';
import { AuditoriaService } from '../auditoria/auditoria.service.js';

describe('Sprint 15 - AuditoriaSustantivaService & XbrlService', () => {
  let sustantivaService: AuditoriaSustantivaService;
  let xbrlService: XbrlService;
  let auditoriaService: AuditoriaService;

  const asientoRepoMock = { find: vi.fn() };
  const auditRepoMock = { find: vi.fn() };
  const empresaRepoMock = { findOne: vi.fn() };
  const estadosFinancierosMock = {
    estadoSituacionFinanciera: vi.fn(),
    estadoResultadoIntegral: vi.fn(),
    estadoFlujosEfectivo: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    auditoriaService = new AuditoriaService({} as any);
    vi.spyOn(auditoriaService, 'registrarLog').mockResolvedValue(null);

    sustantivaService = new AuditoriaSustantivaService(
      asientoRepoMock as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      auditRepoMock as any,
      empresaRepoMock as any,
      {} as any,
      auditoriaService,
    );

    xbrlService = new XbrlService(
      {} as any,
      empresaRepoMock as any,
      {} as any,
      estadosFinancierosMock as any,
      auditoriaService,
    );
  });

  it('debe detectar asientos descuadrados en la prueba de partida doble', async () => {
    asientoRepoMock.find.mockResolvedValue([
      {
        id: 'a-1',
        tipo_comprobante_codigo: 'CD',
        numero_comprobante: '0001',
        lineas: [{ debito: 100000, credito: 0 }, { debito: 0, credito: 100000 }],
      },
      {
        id: 'a-2',
        tipo_comprobante_codigo: 'CD',
        numero_comprobante: '0002',
        lineas: [{ debito: 50000, credito: 0 }, { debito: 0, credito: 40000 }],
      },
    ]);

    const res = await sustantivaService.verificarPartidaDoble('emp-1');
    expect(res.cumple).toBe(false);
    expect(res.asientos_descuadrados).toBe(1);
    expect(res.diferencia_global).toBe(10000);
  });

  it('debe detectar saltos y duplicados en consecutivos', async () => {
    asientoRepoMock.find.mockResolvedValue([
      { id: '1', tipo_comprobante_codigo: 'FAC', numero_comprobante: 'FAC-1', fecha_asiento: '2026-01-01' },
      { id: '2', tipo_comprobante_codigo: 'FAC', numero_comprobante: 'FAC-3', fecha_asiento: '2026-01-02' },
    ]);

    const res = await sustantivaService.verificarContinuidadConsecutivos('emp-1');
    expect(res.cumple).toBe(false);
    expect(res.total_hallazgos).toBe(1);
    expect(res.hallazgos[0].titulo).toContain('Salto de consecutivo');
  });

  it('debe detectar manipulación en la cadena SHA-256 de pistas de auditoría', async () => {
    const hashValido = auditoriaService.calcularHashPista({
      empresa_id: 'emp-1',
      usuario_id: 'usr-1',
      accion: 'CREATE',
      modulo: 'ASIENTOS',
      entidad_id: 'a-1',
      ruta: '/asientos',
      secuencia_cadena: '1',
      hash_anterior: 'GENESIS_PACYOLO_AUDIT_V1',
    });

    auditRepoMock.find.mockResolvedValue([
      {
        id: 'log-1',
        empresa_id: 'emp-1',
        usuario_id: 'usr-1',
        accion: 'CREATE',
        modulo: 'ASIENTOS',
        entidad_id: 'a-1',
        ruta: '/asientos',
        secuencia_cadena: '1',
        hash_anterior: 'GENESIS_PACYOLO_AUDIT_V1',
        hash_registro: hashValido,
      },
      {
        id: 'log-2',
        empresa_id: 'emp-1',
        usuario_id: 'usr-1',
        accion: 'DELETE',
        modulo: 'ASIENTOS',
        entidad_id: 'a-2',
        ruta: '/asientos',
        secuencia_cadena: '2',
        hash_anterior: hashValido,
        hash_registro: 'hash_manipulado_en_bd_directamente',
      },
    ]);

    const res = await sustantivaService.verificarInmutabilidadAuditorias('emp-1');
    expect(res.integridad_verificada).toBe(false);
    expect(res.registros_sellados_sha256).toBe(2);
    expect(res.hallazgos[0].severidad).toBe('CRITICA');
  });

  it('debe generar instancia XML XBRL Supersociedades válida', async () => {
    empresaRepoMock.findOne.mockResolvedValue({
      id: 'emp-1',
      razon_social: 'Pacyolo Demo SAS',
      nit: '900123456',
      dv: '7',
    });
    estadosFinancierosMock.estadoSituacionFinanciera.mockResolvedValue({
      activo: { total_corriente: 5000000, total_no_corriente: 10000000, total_activo: 15000000 },
      pasivo: { total_corriente: 2000000, total_no_corriente: 1000000, total_pasivo: 3000000 },
      patrimonio: { total_patrimonio: 12000000 },
    });
    estadosFinancierosMock.estadoResultadoIntegral.mockResolvedValue({
      secciones: {
        ingresos_operacionales: 8000000,
        costos_ventas_y_produccion: 3000000,
        utilidad_bruta: 5000000,
        utilidad_operacional: 2500000,
        utilidad_neta_periodo: 1800000,
      },
    });
    estadosFinancierosMock.estadoFlujosEfectivo.mockResolvedValue({
      metodo_indirecto: {
        flujo_neto_operacion: 2100000,
        flujo_neto_inversion: -500000,
        flujo_neto_financiacion: 0,
      },
    });

    const res = await xbrlService.generarExportacionXbrl(
      'emp-1',
      {
        fecha_inicio: '2026-01-01',
        fecha_corte: '2026-12-31',
        grupo_niif: GrupoNiifXbrl.GRUPO_2_PYMES,
      },
      'usr-1',
    );

    expect(res.xml).toContain('<xbrli:xbrl');
    expect(res.xml).toContain('ifrs-smes:Assets');
    expect(res.xml).toContain('15000000.00');
    expect(res.xml).toContain('iso4217:COP');
  });
});
