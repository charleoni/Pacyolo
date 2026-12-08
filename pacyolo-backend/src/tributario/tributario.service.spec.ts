import { describe, it, expect, vi, beforeEach } from 'vitest';
import { DeclaracionesService } from './declaraciones.service.js';
import { ExogenaCertificadosService } from './exogena-certificados.service.js';
import { PreAuditoriaTributariaService } from './pre-auditoria-tributaria.service.js';
import {
  EstadoDeclaracionTributaria,
  TipoDeclaracionTributaria,
} from './entities/tributario.entity.js';
import {
  desglosarNombresTerceroDian,
  mapearTipoDocumentoDian,
  normalizarPaisDian,
} from './exogena-dian.helper.js';

describe('TributarioModule — Declaraciones, Renta TTD, Exógena DIAN & Certificados (Sprint 14)', () => {
  let declaracionesService: DeclaracionesService;
  let exogenaService: ExogenaCertificadosService;
  let spyQb: any;

  beforeEach(() => {
    const mockDeclRepo: any = {
      create: vi.fn((d: any) => ({ id: 'dec-1', ...d })),
      save: vi.fn(async (d: any) => d),
      find: vi.fn().mockResolvedValue([]),
      findOne: vi.fn().mockResolvedValue(null),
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

  it('debe generar Exógena 1001 agrupando cuantías menores bajo NIT 222222222 y XML Res. 000162 DIAN', async () => {
    const res = await exogenaService.generarExogena('emp-1', 2026, '1001', 100000);

    expect(res.filas).toHaveLength(2);
    expect(res.filas.some((f) => f.numero_documento === '222222222' && f.valor_principal === 40000)).toBe(true);
    expect(res.xml).toContain('<Formato>1001</Formato>');
    expect(res.xml).toContain('<Version>10</Version>');
    expect(res.xml).toContain('<pagos ');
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

  it('debe convertir tipos de documento DIAN, país 169 y desglosar nombres según Res. 000162 (17.2)', () => {
    expect(mapearTipoDocumentoDian('NIT')).toBe('31');
    expect(mapearTipoDocumentoDian('CC')).toBe('13');
    expect(mapearTipoDocumentoDian('CE')).toBe('22');
    expect(mapearTipoDocumentoDian('TI')).toBe('12');
    expect(mapearTipoDocumentoDian('PASAPORTE')).toBe('41');
    expect(normalizarPaisDian('CO')).toBe('169');

    const personaNatural = desglosarNombresTerceroDian({
      tipo_identificacion: 'CC',
      tipo_persona: 'NATURAL',
      nombre_completo: 'Carlos Arturo Gomez Perez',
    });
    expect(personaNatural.tipo_documento_dian).toBe('13');
    expect(personaNatural.primer_nombre).toBe('Carlos');
    expect(personaNatural.otros_nombres).toBe('Arturo');
    expect(personaNatural.primer_apellido).toBe('Gomez');
    expect(personaNatural.segundo_apellido).toBe('Perez');
    expect(personaNatural.razon_social).toBe('');
  });

  it('debe soportar mapeo multi-concepto en Formato 1001 y cruzar retenciones 2365/2367 reales (17.2 + 17.4)', async () => {
    const mapeosMulti = [
      { cuenta_id: 'cta-hon', formato_dian: '1001', concepto_dian: '5002', tipo_valor: 'DEBITO_NETO' },
      { cuenta_id: 'cta-ser', formato_dian: '1001', concepto_dian: '5004', tipo_valor: 'DEBITO_NETO' },
    ];
    const mockQbMulti: any = {
      innerJoin: vi.fn().mockReturnThis(),
      innerJoinAndSelect: vi.fn().mockReturnThis(),
      leftJoin: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      andWhere: vi.fn().mockReturnThis(),
      select: vi.fn().mockReturnThis(),
      addSelect: vi.fn().mockReturnThis(),
      groupBy: vi.fn().mockReturnThis(),
      addGroupBy: vi.fn().mockReturnThis(),
      getRawMany: vi
        .fn()
        .mockResolvedValueOnce([
          { cuenta_id: 'cta-hon', puc_codigo: '511005', tipo_doc: 'CC', tipo_persona: 'NATURAL', num_doc: '79123456', nombre: 'Juan Perez', municipio: '11001', deb: '1000000', cred: '0', base: '0' },
          { cuenta_id: 'cta-ser', puc_codigo: '513505', tipo_doc: 'NIT', tipo_persona: 'JURIDICA', num_doc: '900888777', dv: '1', nombre: 'Servicios SAS', municipio: '11001', deb: '2000000', cred: '0', base: '0' },
        ])
        .mockResolvedValueOnce([
          { cuenta_id: 'cta-ret', puc_codigo: '236525', num_doc: '900888777', deb: '0', cred: '80000' },
        ]),
    };

    const srv = new ExogenaCertificadosService(
      { find: vi.fn().mockResolvedValue(mapeosMulti) } as any,
      { createQueryBuilder: vi.fn().mockReturnValue(mockQbMulti) } as any,
      { findOne: vi.fn() } as any,
      { createQueryBuilder: vi.fn().mockReturnValue(mockQbMulti) } as any,
      { findOne: vi.fn() } as any,
    );

    const res = await srv.generarExogena('emp-1', 2026, '1001', 0);
    expect(res.filas).toHaveLength(2);
    const fHon = res.filas.find((f) => f.concepto === '5002');
    const fSer = res.filas.find((f) => f.concepto === '5004');
    expect(fHon?.valor_principal).toBe(1000000);
    expect(fSer?.valor_principal).toBe(2000000);
    expect(fSer?.valor_retencion_o_iva).toBe(80000);
  });

  it('debe exigir anular primero el pago EGR antes de anular la declaración (Pilar 5 LIFO) y validar PeriodosService (17.3)', async () => {
    const declPagada: any = {
      id: 'dec-pag-1',
      empresa_id: 'emp-1',
      tipo: TipoDeclaracionTributaria.FORMULARIO_350_RETEFUENTE,
      anio: 2026,
      periodo: 10,
      valor_a_pagar: 500000,
      estado: EstadoDeclaracionTributaria.CONTABILIZADA,
      asiento_causacion_id: 'aju-1',
      asiento_pago_id: null,
    };

    const mockDeclRepoLifo: any = {
      findOne: vi.fn().mockResolvedValue(declPagada),
      save: vi.fn(async (d: any) => d),
    };
    const mockAsientosLifo: any = {
      create: vi.fn(async () => ({ id: 'egr-1', numero_comprobante: 'EGR-000010' })),
      anular: vi.fn(async () => ({ id: 'rev-1' })),
    };
    const mockPeriodos: any = {
      validarPeriodoAbierto: vi.fn().mockResolvedValue(true),
    };

    const srv = new DeclaracionesService(
      mockDeclRepoLifo,
      { createQueryBuilder: vi.fn() } as any,
      { findOne: vi.fn(async ({ where }: any) => ({ id: where.id || 'cta-1', codigo: '111005', permite_movimiento: true })) } as any,
      mockAsientosLifo,
      { registrarLog: vi.fn().mockResolvedValue(null) } as any,
      mockPeriodos,
    );

    const pagada = await srv.pagarDeclaracion('dec-pag-1', {
      empresa_id: 'emp-1',
      fecha_pago: '2026-11-10',
      cuenta_banco_id: 'cta-banco',
      referencia_pago: 'PSE-1',
    });
    expect(pagada.estado).toBe(EstadoDeclaracionTributaria.PAGADA);
    expect(pagada.asiento_pago_id).toBe('egr-1');
    expect(mockPeriodos.validarPeriodoAbierto).toHaveBeenCalledWith('emp-1', '2026-11-10');

    // Bloqueo LIFO: no deja anular declaración si tiene EGR vigente
    await expect(srv.anularDeclaracion('dec-pag-1', 'emp-1', 'Error')).rejects.toThrow(/LIFO/);

    // Paso 1 LIFO: anula primero el pago EGR
    const sinPago = await srv.anularPagoDeclaracion('dec-pag-1', 'emp-1', 'Reverso pago');
    expect(sinPago.estado).toBe(EstadoDeclaracionTributaria.CONTABILIZADA);
    expect(sinPago.asiento_pago_id).toBeNull();

    // Paso 2 LIFO: ahora sí permite anular declaración y su AJU
    const anulada = await srv.anularDeclaracion('dec-pag-1', 'emp-1', 'Reverso declaración');
    expect(anulada.estado).toBe(EstadoDeclaracionTributaria.ANULADA);
    expect(mockAsientosLifo.anular).toHaveBeenCalledTimes(2);
  });

  it('debe ejecutar Pre-Auditoría Tributaria marcando semáforo ROJO ante líneas sin tercero o sin base (17.2)', async () => {
    const mockQbAud: any = {
      innerJoin: vi.fn().mockReturnThis(),
      leftJoin: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      andWhere: vi.fn().mockReturnThis(),
      select: vi.fn().mockReturnThis(),
      addSelect: vi.fn().mockReturnThis(),
      groupBy: vi.fn().mockReturnThis(),
      addGroupBy: vi.fn().mockReturnThis(),
      orderBy: vi.fn().mockReturnThis(),
      limit: vi.fn().mockReturnThis(),
      getRawMany: vi
        .fn()
        .mockResolvedValueOnce([
          { linea_id: 'l-1', asiento_id: 'a-1', numero_comprobante: 'CAU-1', fecha_contable: '2026-10-01', cuenta_codigo: '236540', cuenta_nombre: 'Compras', debito: 0, credito: 50000, base_impuesto: 0 },
        ])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([]),
    };

    const preSrv = new PreAuditoriaTributariaService(
      { createQueryBuilder: vi.fn().mockReturnValue(mockQbAud) } as any,
      { find: vi.fn().mockResolvedValue([]) } as any,
    );
    const diag = await preSrv.ejecutarPreAuditoria('emp-1', 2026);
    expect(diag.semaforo).toBe('ROJO');
    expect(diag.resumen.lineas_sin_tercero).toBe(1);
  });
});
