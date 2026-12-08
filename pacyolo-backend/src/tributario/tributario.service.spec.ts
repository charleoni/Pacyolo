import { describe, it, expect, vi, beforeEach } from 'vitest';
import { DeclaracionesService } from './declaraciones.service.js';
import { ExogenaCertificadosService } from './exogena-certificados.service.js';
import { TipoDeclaracionTributaria } from './entities/tributario.entity.js';

describe('TributarioModule — Declaraciones, Renta TTD, Exógena DIAN & Certificados (Sprint 14)', () => {
  let declaracionesService: DeclaracionesService;
  let exogenaService: ExogenaCertificadosService;
  let spyQb: any;

  beforeEach(() => {
    const mockDeclRepo: any = {
      create: vi.fn((d: any) => ({ id: 'dec-1', ...d })),
      save: vi.fn(async (d: any) => d),
      find: vi.fn().mockResolvedValue([]),
    };

    const mockQb: any = {
      innerJoin: vi.fn().mockReturnThis(),
      innerJoinAndSelect: vi.fn().mockReturnThis(),
      leftJoin: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      andWhere: vi.fn().mockReturnThis(),
      select: vi.fn().mockReturnThis(),
      addSelect: vi.fn().mockReturnThis(),
      groupBy: vi.fn().mockReturnThis(),
      addGroupBy: vi.fn().mockReturnThis(),
      getRawOne: vi.fn().mockResolvedValue({ deb: '1000000', cred: '1900000', base: '10000000' }),
      getRawMany: vi.fn().mockResolvedValue([
        {
          tercero_id: 'ter-1',
          tipo_doc: '31',
          num_doc: '900111222',
          dv: '3',
          nombre: 'Proveedor Mayor SAS',
          municipio: '11001',
          deb: '500000',
          cred: '0',
          base: '20000',
        },
        {
          tercero_id: 'ter-2',
          tipo_doc: '13',
          num_doc: '102030',
          dv: '',
          nombre: 'Gasto Menor',
          municipio: '11001',
          deb: '40000',
          cred: '0',
          base: '0',
        },
      ]),
      getMany: vi.fn().mockResolvedValue([]),
    };

    const mockLineaRepo: any = {
      createQueryBuilder: vi.fn().mockReturnValue(mockQb),
    };

    const mockPucRepo: any = {
      findOne: vi.fn(async ({ where }: any) => ({ id: `puc-${where.codigo}`, codigo: where.codigo })),
    };
    const mockAsientosService: any = {
      create: vi.fn(async (dto: any) => ({ id: 'aju-trib-1', numero_comprobante: 'AJU-000090', ...dto })),
    };
    const mockAuditoriaService: any = { registrarLog: vi.fn().mockResolvedValue(null) };
    spyQb = mockQb;

    declaracionesService = new DeclaracionesService(
      mockDeclRepo,
      mockLineaRepo,
      mockPucRepo,
      mockAsientosService,
      mockAuditoriaService,
    );

    exogenaService = new ExogenaCertificadosService(
      { find: vi.fn().mockResolvedValue([]) } as any,
      mockLineaRepo,
      { find: vi.fn().mockResolvedValue([]), findOne: vi.fn().mockResolvedValue({ id: 'ter-1', numero_identificacion: '900111222', razon_social: 'Proveedor SAS' }) } as any,
      { createQueryBuilder: vi.fn().mockReturnValue(mockQb) } as any,
      { findOne: vi.fn().mockResolvedValue({ id: 'emp-1', nit: '900123456', razon_social: 'Acme' }) } as any,
    );
  });

  it('debe liquidar Formulario 300 IVA y generar asiento de cruce 2408', async () => {
    const res = await declaracionesService.liquidarIva300({
      empresa_id: 'emp-1',
      anio: 2026,
      periodo: 5,
      periodicidad: 'BIMESTRAL',
      contabilizar_cruce: true,
    });

    expect(res.tipo).toBe(TipoDeclaracionTributaria.FORMULARIO_300_IVA);
    expect(res.asiento_causacion_id).toBe('aju-trib-1');
  });

  it('debe liquidar Formulario 350 con Autorretención Especial Decreto 2201', async () => {
    const res = await declaracionesService.liquidarRetefuente350({
      empresa_id: 'emp-1',
      anio: 2026,
      mes: 10,
      tarifa_autorretencion_especial: 0.4,
    });

    expect(res.tipo).toBe(TipoDeclaracionTributaria.FORMULARIO_350_RETEFUENTE);
    expect(res.datos_liquidacion.autorretencion_especial_decreto_2201.valor_calculado).toBeGreaterThan(0);
  });

  it('debe generar Exógena 1001 agrupando cuantías menores bajo NIT 222222222 y XML DIAN', async () => {
    const res = await exogenaService.generarExogena('emp-1', 2026, '1001', 100000);

    expect(res.filas).toHaveLength(2);
    expect(res.filas.some((f) => f.numero_documento === '222222222' && f.valor_principal === 40000)).toBe(true);
    expect(res.xml).toContain('<mas');
    expect(res.csv).toContain('222222222');
  });

  it('debe generar Certificado de Retención en la Fuente para tercero', async () => {
    const cert = await exogenaService.generarCertificadoRetencion('emp-1', 'ter-1', 2026, 'RETEFUENTE');
    expect(cert.certificado).toBe('CERTIFICADO_RETEFUENTE');
    expect(cert.sujeto_retenido.numero_identificacion).toBe('900111222');
  });

  it('debe excluir nóminas en estado ANULADA al generar Formato 2276 y Formulario 220', async () => {
    await exogenaService.generarExogena('emp-1', 2026, '2276', 0);
    await exogenaService.generarFormulario220('emp-1', 'ter-1', 2026);
    const andWhereCalls = spyQb.andWhere.mock.calls.map((c: any[]) => c[0]);
    expect(andWhereCalls.filter((sql: string) => sql === "per.estado <> 'ANULADA'").length).toBe(2);
  });
});
