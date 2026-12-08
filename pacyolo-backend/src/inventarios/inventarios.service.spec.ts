import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { InventariosService } from './inventarios.service.js';
import { Articulo } from './entities/articulo.entity.js';
import { SaldoBodega } from './entities/saldo-bodega.entity.js';
import { KardexMovimiento } from './entities/kardex-movimiento.entity.js';
import { EntradaAlmacen } from './entities/entrada-almacen.entity.js';
import { EntradaAlmacenLinea } from './entities/entrada-almacen-linea.entity.js';
import { NotaAjuste } from './entities/nota-ajuste.entity.js';
import { NotaAjusteLinea } from './entities/nota-ajuste-linea.entity.js';
import { LoteArticulo } from './entities/lote-articulo.entity.js';
import { PresentacionArticulo } from './entities/presentacion-articulo.entity.js';
import { ComboComponente } from './entities/combo-componente.entity.js';
import { ListaPrecio, ListaPrecioItem } from './entities/lista-precio.entity.js';
import { Bodega } from '../parametros/entities/bodega.entity.js';
import { TipoMovimiento } from '../parametros/entities/tipo-movimiento.entity.js';
import { CxpService } from '../cxp/cxp.service.js';
import { PucCuenta } from '../puc/entities/puc.entity.js';
import { AsientosService } from '../asientos/asientos.service.js';
import { AuditoriaService } from '../auditoria/auditoria.service.js';

describe('InventariosService', () => {
  let service: InventariosService;

  const mockRepo = () => ({
    find: vi.fn().mockResolvedValue([]),
    findOne: vi.fn().mockResolvedValue(null),
    create: vi.fn().mockImplementation((dto) => dto),
    save: vi.fn().mockImplementation((dto) => Promise.resolve({ id: 'test-id', ...dto })),
    count: vi.fn().mockResolvedValue(0),
    createQueryBuilder: vi.fn().mockReturnValue({
      leftJoinAndSelect: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      andWhere: vi.fn().mockReturnThis(),
      orderBy: vi.fn().mockReturnThis(),
      getMany: vi.fn().mockResolvedValue([]),
    }),
  });

  const mockDataSource = {
    query: vi.fn().mockResolvedValue([{ total: 0 }]),
    createQueryRunner: vi.fn().mockReturnValue({
      connect: vi.fn(),
      startTransaction: vi.fn(),
      commitTransaction: vi.fn(),
      rollbackTransaction: vi.fn(),
      release: vi.fn(),
      manager: {
        findOne: vi.fn(),
        create: vi.fn().mockImplementation((_, dto) => dto),
        save: vi.fn().mockImplementation((dto) => Promise.resolve({ id: 'test-saved-id', ...dto })),
      },
    }),
  };

  let loteRepoMock: any;
  let articuloRepoMock: any;
  let saldoBodegaRepoMock: any;
  let bodegaRepoMock: any;
  let presentacionRepoMock: any;
  let comboRepoMock: any;
  let listaPrecioRepoMock: any;

  beforeEach(async () => {
    loteRepoMock = mockRepo();
    articuloRepoMock = mockRepo();
    saldoBodegaRepoMock = mockRepo();
    bodegaRepoMock = mockRepo();
    presentacionRepoMock = mockRepo();
    comboRepoMock = mockRepo();
    listaPrecioRepoMock = mockRepo();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        InventariosService,
        { provide: getRepositoryToken(Articulo), useValue: articuloRepoMock },
        { provide: getRepositoryToken(SaldoBodega), useValue: saldoBodegaRepoMock },
        { provide: getRepositoryToken(KardexMovimiento), useFactory: mockRepo },
        { provide: getRepositoryToken(EntradaAlmacen), useFactory: mockRepo },
        { provide: getRepositoryToken(EntradaAlmacenLinea), useFactory: mockRepo },
        { provide: getRepositoryToken(NotaAjuste), useFactory: mockRepo },
        { provide: getRepositoryToken(NotaAjusteLinea), useFactory: mockRepo },
        { provide: getRepositoryToken(LoteArticulo), useValue: loteRepoMock },
        { provide: getRepositoryToken(PresentacionArticulo), useValue: presentacionRepoMock },
        { provide: getRepositoryToken(ComboComponente), useValue: comboRepoMock },
        { provide: getRepositoryToken(ListaPrecio), useValue: listaPrecioRepoMock },
        { provide: getRepositoryToken(ListaPrecioItem), useFactory: mockRepo },
        { provide: getRepositoryToken(Bodega), useValue: bodegaRepoMock },
        { provide: getRepositoryToken(TipoMovimiento), useFactory: mockRepo },
        { provide: getRepositoryToken(PucCuenta), useFactory: mockRepo },
        { provide: CxpService, useValue: { causarFactura: vi.fn() } },
        { provide: AsientosService, useValue: { create: vi.fn(), anularAsiento: vi.fn() } },
        { provide: AuditoriaService, useValue: { registrarLog: vi.fn().mockResolvedValue(true) } },
        { provide: DataSource, useValue: mockDataSource },
      ],
    }).compile();

    service = module.get<InventariosService>(InventariosService);
  });

  it('debe estar definido', () => {
    expect(service).toBeDefined();
  });

  it('debe listar artículos usando el query builder', async () => {
    const articulos = await service.listarArticulos('empresa-1');
    expect(articulos).toEqual([]);
  });

  it('debe crear un nuevo artículo formateando el código a mayúsculas', async () => {
    const creado = await service.crearArticulo({
      codigo: 'art-001',
      nombre: 'Artículo de Prueba',
      tipo_articulo: 'INVENTARIABLE',
    });
    expect(creado.codigo).toBe('ART-001');
  });

  it('debe bloquear creación de lote FEFO si excede el stock sin asignar de la bodega', async () => {
    articuloRepoMock.findOne.mockResolvedValue({ id: 'art-1', codigo: 'PAN-1', maneja_lotes: false, costo_promedio: 1000 });
    bodegaRepoMock.findOne.mockResolvedValue({ id: 'bod-1', nombre: 'Bodega Principal' });
    saldoBodegaRepoMock.findOne.mockResolvedValue({ stock_actual: 5 });
    loteRepoMock.find.mockResolvedValue([{ numero_lote: 'L1', cantidad_disponible: 3 }]);

    await expect(
      service.crearLote('emp-1', {
        articulo_id: 'art-1',
        bodega_id: 'bod-1',
        numero_lote: 'L2',
        fecha_ingreso: '2026-12-08',
        cantidad_inicial: 4,
      }),
    ).rejects.toThrow(/sin asignar a lote/i);
  });

  it('debe bloquear eliminación de presentación en_uso en ventas registradas', async () => {
    presentacionRepoMock.findOne.mockResolvedValue({ id: 'pres-1', nombre: 'Caja x12', articulo_id: 'art-1' });
    mockDataSource.query.mockResolvedValueOnce([{ total: 2 }]);

    await expect(service.eliminarPresentacion('emp-1', 'pres-1')).rejects.toThrow(/utilizada en 2 venta/i);
  });

  it('debe cotizar precio por escala de volumen o ajuste global de Lista de Precios', async () => {
    articuloRepoMock.findOne.mockResolvedValue({ id: 'art-1', precio_venta_sugerido: 10000 });
    listaPrecioRepoMock.findOne.mockResolvedValue({
      id: 'lp-mayor',
      nombre: 'Mayorista',
      activa: true,
      porcentaje_ajuste_global: -10,
      items: [
        { articulo_id: 'art-1', cantidad_minima: 1, precio_unitario: 9500 },
        { articulo_id: 'art-1', cantidad_minima: 12, precio_unitario: 8000 },
      ],
    });

    const q1 = await service.cotizarPrecioLista('emp-1', 'lp-mayor', 'art-1', 5);
    expect(q1.precio_unitario).toBe(9500);
    expect(q1.origen).toBe('ESCALA_LISTA');

    const q12 = await service.cotizarPrecioLista('emp-1', 'lp-mayor', 'art-1', 15);
    expect(q12.precio_unitario).toBe(8000);
  });
});
