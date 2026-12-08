import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { VentasService } from './ventas.service.js';
import { FacturaVenta, EstadoFacturaVenta } from './entities/factura-venta.entity.js';
import { FacturaVentaLinea } from './entities/factura-venta-linea.entity.js';
import { NotaCreditoVenta, MotivoNotaCredito, TipoReembolsoNotaCredito } from './entities/nota-credito-venta.entity.js';
import { NotaCreditoVentaLinea } from './entities/nota-credito-venta.entity.js';
import { PosCuentaEspera } from './entities/pos-cuenta-espera.entity.js';
import { ResolucionDian } from './entities/resolucion-dian.entity.js';
import { DocumentoComercialB2B, DocumentoComercialB2BLinea } from './entities/documento-b2b.entity.js';
import { Empresa } from '../empresas/entities/empresa.entity.js';
import { Articulo } from '../inventarios/entities/articulo.entity.js';
import { SaldoBodega } from '../inventarios/entities/saldo-bodega.entity.js';
import { KardexMovimiento } from '../inventarios/entities/kardex-movimiento.entity.js';
import { LoteArticulo } from '../inventarios/entities/lote-articulo.entity.js';
import { PresentacionArticulo } from '../inventarios/entities/presentacion-articulo.entity.js';
import { ComboComponente } from '../inventarios/entities/combo-componente.entity.js';
import { Bodega } from '../parametros/entities/bodega.entity.js';
import { Tercero } from '../terceros/entities/tercero.entity.js';
import { PucCuenta } from '../puc/entities/puc.entity.js';
import { CuentaPorCobrar } from '../cxc/entities/cuenta-por-cobrar.entity.js';
import { RecaudoCxc } from '../cxc/entities/recaudo-cxc.entity.js';
import { AsientosService } from '../asientos/asientos.service.js';
import { AuditoriaService } from '../auditoria/auditoria.service.js';

describe('VentasService', () => {
  let service: VentasService;

  const mockRepo = () => ({
    find: vi.fn().mockResolvedValue([]),
    findOne: vi.fn().mockResolvedValue({ id: 'mock-id', activo: true }),
    create: vi.fn().mockImplementation((dto) => dto),
    save: vi.fn().mockImplementation((dto) => Promise.resolve({ id: 'test-id', ...dto })),
    update: vi.fn().mockResolvedValue({ affected: 1 }),
    count: vi.fn().mockResolvedValue(0),
    createQueryBuilder: vi.fn().mockReturnValue({
      leftJoinAndSelect: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      andWhere: vi.fn().mockReturnThis(),
      orderBy: vi.fn().mockReturnThis(),
      select: vi.fn().mockReturnThis(),
      getMany: vi.fn().mockResolvedValue([]),
      getOne: vi.fn().mockResolvedValue(null),
      getRawOne: vi.fn().mockResolvedValue({ suma: 0 }),
    }),
  });

  const mockAsientosService = {
    create: vi.fn().mockResolvedValue({ id: 'asiento-id', consecutivo: 101 }),
    anular: vi.fn().mockResolvedValue(true),
  };

  const mockAuditoriaService = {
    registrarLog: vi.fn().mockResolvedValue(true),
  };

  let terceroRepoMock: any;
  let articuloRepoMock: any;
  let saldoBodegaRepoMock: any;
  let cxcRepoMock: any;
  let presentacionRepoMock: any;
  let esperaRepoMock: any;
  let resolucionRepoMock: any;
  let facturaRepoMock: any;
  let b2bRepoMock: any;

  beforeEach(async () => {
    terceroRepoMock = mockRepo();
    articuloRepoMock = mockRepo();
    saldoBodegaRepoMock = mockRepo();
    cxcRepoMock = mockRepo();
    presentacionRepoMock = mockRepo();
    esperaRepoMock = mockRepo();
    resolucionRepoMock = mockRepo();
    resolucionRepoMock.findOne.mockResolvedValue(null);
    facturaRepoMock = mockRepo();
    b2bRepoMock = mockRepo();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        VentasService,
        { provide: getRepositoryToken(FacturaVenta), useValue: facturaRepoMock },
        { provide: getRepositoryToken(FacturaVentaLinea), useFactory: mockRepo },
        { provide: getRepositoryToken(NotaCreditoVenta), useFactory: mockRepo },
        { provide: getRepositoryToken(NotaCreditoVentaLinea), useFactory: mockRepo },
        { provide: getRepositoryToken(PosCuentaEspera), useValue: esperaRepoMock },
        { provide: getRepositoryToken(ResolucionDian), useValue: resolucionRepoMock },
        { provide: getRepositoryToken(DocumentoComercialB2B), useValue: b2bRepoMock },
        { provide: getRepositoryToken(DocumentoComercialB2BLinea), useFactory: mockRepo },
        { provide: getRepositoryToken(Empresa), useFactory: mockRepo },
        { provide: getRepositoryToken(Articulo), useValue: articuloRepoMock },
        { provide: getRepositoryToken(SaldoBodega), useValue: saldoBodegaRepoMock },
        { provide: getRepositoryToken(KardexMovimiento), useFactory: mockRepo },
        { provide: getRepositoryToken(LoteArticulo), useFactory: mockRepo },
        { provide: getRepositoryToken(PresentacionArticulo), useValue: presentacionRepoMock },
        { provide: getRepositoryToken(ComboComponente), useFactory: mockRepo },
        { provide: getRepositoryToken(Bodega), useFactory: mockRepo },
        { provide: getRepositoryToken(Tercero), useValue: terceroRepoMock },
        { provide: getRepositoryToken(PucCuenta), useFactory: mockRepo },
        { provide: getRepositoryToken(CuentaPorCobrar), useValue: cxcRepoMock },
        { provide: getRepositoryToken(RecaudoCxc), useFactory: mockRepo },
        { provide: AsientosService, useValue: mockAsientosService },
        { provide: AuditoriaService, useValue: mockAuditoriaService },
        {
          provide: DataSource,
          useValue: {
            createQueryRunner: vi.fn().mockReturnValue({
              connect: vi.fn(),
              startTransaction: vi.fn(),
              commitTransaction: vi.fn(),
              rollbackTransaction: vi.fn(),
              release: vi.fn(),
              manager: {
                create: vi.fn().mockImplementation((entity, dto) => ({ id: 'mock-saved-id', ...dto })),
                save: vi.fn().mockImplementation((entity, dto) => Promise.resolve({ id: 'mock-saved-id', ...dto })),
                findOne: vi.fn().mockResolvedValue({ id: 'mock-id', stock_actual: 100 }),
              },
            }),
          },
        },
      ],
    }).compile();

    service = module.get<VentasService>(VentasService);
  });

  it('debe estar definido', () => {
    expect(service).toBeDefined();
  });

  it('debe listar facturas de venta', async () => {
    const resultado = await service.listarFacturas('empresa-id');
    expect(Array.isArray(resultado)).toBe(true);
  });

  it('debe listar notas crédito de venta', async () => {
    const resultado = await service.listarNotasCredito('empresa-id');
    expect(Array.isArray(resultado)).toBe(true);
  });

  it('debe bloquear venta fiada cuando supera el cupo_credito del cliente', async () => {
    terceroRepoMock.findOne.mockResolvedValue({
      id: 'cli-1',
      nombre_completo: 'Panadería Vecina',
      aplica_cupo_credito: true,
      cupo_credito: 100000,
    });
    articuloRepoMock.findOne.mockResolvedValue({
      id: 'art-1',
      codigo: 'HAR-1',
      nombre: 'Harina',
      tipo_articulo: 'INVENTARIABLE',
      tarifa_iva: 0,
      tarifa_inc: 0,
      costo_promedio: 2000,
    });
    saldoBodegaRepoMock.findOne.mockResolvedValue({ stock_actual: 50 });
    cxcRepoMock.createQueryBuilder.mockReturnValue({
      where: vi.fn().mockReturnThis(),
      andWhere: vi.fn().mockReturnThis(),
      select: vi.fn().mockReturnThis(),
      getRawOne: vi.fn().mockResolvedValue({ suma: 80000 }),
    });

    await expect(
      service.emitirFactura('emp-1', {
        cliente_id: 'cli-1',
        fecha_emision: '2026-12-08',
        fecha_vencimiento: '2026-12-20',
        condicion_pago: 'CREDITO' as any,
        lineas: [{ articulo_id: 'art-1', cantidad: 1, precio_unitario: 35000 }],
      }),
    ).rejects.toThrow(/excede su cupo de fiado/i);
  });

  it('debe validar stock multiplicado por factor_conversion al vender una presentación', async () => {
    terceroRepoMock.findOne.mockResolvedValue({ id: 'cli-1', aplica_cupo_credito: false });
    articuloRepoMock.findOne.mockResolvedValue({
      id: 'art-1',
      codigo: 'CER-1',
      nombre: 'Gaseosa',
      tipo_articulo: 'INVENTARIABLE',
      tarifa_iva: 19,
      tarifa_inc: 0,
      costo_promedio: 1800,
    });
    presentacionRepoMock.findOne.mockResolvedValue({
      id: 'pres-six',
      nombre: 'Six-Pack x6',
      factor_conversion: 6,
      precio_venta: 15000,
    });
    saldoBodegaRepoMock.findOne.mockResolvedValue({ stock_actual: 10 });

    await expect(
      service.emitirFactura('emp-1', {
        cliente_id: 'cli-1',
        fecha_emision: '2026-12-08',
        fecha_vencimiento: '2026-12-08',
        lineas: [{ articulo_id: 'art-1', presentacion_id: 'pres-six', cantidad: 2, precio_unitario: 15000 }],
      }),
    ).rejects.toThrow(/Requerido: 12/i);
  });

  it('debe guardar cuenta en espera / mesa en POS', async () => {
    esperaRepoMock.findOne.mockResolvedValue({ id: 'esp-1', etiqueta: 'Mesa 4', total_estimado: 45000 });
    const guardada = await service.guardarCuentaEspera('emp-1', {
      etiqueta: 'Mesa 4',
      canal: 'MESA',
      lineas: [{ articulo_id: 'art-1', cantidad: 2 }],
      total_estimado: 45000,
    });
    expect(guardada.etiqueta).toBe('Mesa 4');
    expect(esperaRepoMock.save).toHaveBeenCalled();
  });

  it('debe generar XML UBL 2.1 y CUFE SHA-384 válido en modo SIN_AUTORIZACION (sin credenciales previas DIAN)', async () => {
    facturaRepoMock.createQueryBuilder.mockReturnValue({
      leftJoinAndSelect: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      getOne: vi.fn().mockResolvedValue({
        id: 'fac-ubl-1',
        empresa_id: 'emp-1',
        consecutivo: 'FAC-0010',
        fecha_emision: '2026-12-08',
        fecha_vencimiento: '2026-12-08',
        condicion_pago: 'CONTADO',
        medio_pago: 'EFECTIVO',
        subtotal: 100000,
        total_descuentos: 0,
        total_iva: 19000,
        total_inc: 0,
        total_factura: 119000,
        estado_dian: 'SIN_AUTORIZACION',
        cliente: { numero_identificacion: '900111222', razon_social: 'Cliente Demo', tipo_identificacion: 'NIT', tipo_persona: 'JURIDICA' },
        lineas: [
          { cantidad: 1, precio_unitario: 100000, subtotal: 100000, tarifa_iva: 19, monto_iva: 19000, monto_inc: 0, articulo: { codigo: 'A1', nombre: 'Producto A' } },
        ],
      }),
    });

    const ubl = await service.obtenerXmlUblFactura('emp-1', 'fac-ubl-1');
    expect(ubl.ambiente).toBe('SIN_AUTORIZACION');
    expect(ubl.autorizado_dian).toBe(false);
    expect(ubl.cufe).toHaveLength(96);
    expect(ubl.xml_ubl).toContain('<Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2"');
    expect(ubl.xml_ubl).toContain('schemeName="CUFE-SHA384"');
  });

  it('debe rechazar emisión cuando resolución DIAN superó fecha de vigencia', async () => {
    terceroRepoMock.findOne.mockResolvedValue({ id: 'cli-1', numero_identificacion: '123', aplica_cupo_credito: false });
    resolucionRepoMock.findOne.mockResolvedValue({
      id: 'res-1',
      prefijo: 'FAC',
      activa: true,
      fecha_vigencia_desde: '2025-01-01',
      fecha_vigencia_hasta: '2025-12-31',
      rango_desde: 1,
      rango_hasta: 1000,
      consecutivo_actual: 10,
    });

    await expect(
      service.emitirFactura('emp-1', {
        cliente_id: 'cli-1',
        resolucion_dian_id: 'res-1',
        fecha_emision: '2026-12-08',
        fecha_vencimiento: '2026-12-08',
        lineas: [{ articulo_id: 'art-1', cantidad: 1, precio_unitario: 1000 }],
      }),
    ).rejects.toThrow(/fuera de la vigencia/i);
  });
});
