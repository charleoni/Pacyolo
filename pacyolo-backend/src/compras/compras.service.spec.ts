import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { ComprasService } from './compras.service.js';
import { OrdenCompra } from './entities/orden-compra.entity.js';
import { OrdenCompraLinea } from './entities/orden-compra-linea.entity.js';
import { Tercero } from '../terceros/entities/tercero.entity.js';
import { Articulo } from '../inventarios/entities/articulo.entity.js';
import { CxpService } from '../cxp/cxp.service.js';

describe('ComprasService', () => {
  let service: ComprasService;

  const mockRepo = () => ({
    find: vi.fn().mockResolvedValue([]),
    findOne: vi.fn().mockResolvedValue({ id: 'mock-id', activo: true }),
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

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ComprasService,
        { provide: getRepositoryToken(OrdenCompra), useFactory: mockRepo },
        { provide: getRepositoryToken(OrdenCompraLinea), useFactory: mockRepo },
        { provide: getRepositoryToken(Tercero), useFactory: mockRepo },
        { provide: getRepositoryToken(Articulo), useFactory: mockRepo },
        { provide: CxpService, useValue: { causarFactura: vi.fn() } },
        { provide: DataSource, useValue: {} },
      ],
    }).compile();

    service = module.get<ComprasService>(ComprasService);
  });

  it('debe estar definido', () => {
    expect(service).toBeDefined();
  });

  it('debe listar órdenes de compra', async () => {
    const res = await service.listarOrdenes('empresa-1');
    expect(res).toEqual([]);
  });

  it('debe crear una orden de compra calculando subtotales e impuestos', async () => {
    const oc = await service.crearOrden({
      empresa_id: 'empresa-1',
      proveedor_id: 'prov-1',
      fecha_emision: '2026-10-19',
      lineas: [
        {
          articulo_id: 'art-1',
          cantidad_solicitada: 10,
          costo_unitario: 1000,
          porcentaje_iva: 19,
        },
      ],
    });

    expect(oc.numero_orden).toBe('OC-0001');
    expect(oc.subtotal).toBe(10000);
    expect(oc.total_impuestos).toBe(1900);
    expect(oc.total).toBe(11900);
    expect(oc.estado).toBe('BORRADOR');
  });

  it('debe bloquear cancelación LIFO de OC con CxP o entradas y validar aprobación por reglas/SoD + 3-Way Match (18.1 + 18.2)', async () => {
    const reglaMockRepo: any = {
      createQueryBuilder: vi.fn().mockReturnValue({
        where: vi.fn().mockReturnThis(),
        andWhere: vi.fn().mockReturnThis(),
        orderBy: vi.fn().mockReturnThis(),
        getMany: vi.fn().mockResolvedValue([
          {
            id: 'r-gerencia',
            nombre: 'Compras Gerencia > 10M',
            monto_desde: 10000000,
            monto_hasta: null,
            rol_aprobador_requerido: 'ADMIN_EMPRESA',
            requiere_doble_aprobacion: true,
          },
        ]),
      }),
    };

    const ocData: any = {
      id: 'oc-1',
      empresa_id: 'emp-1',
      numero_orden: 'OC-0001',
      estado: 'BORRADOR',
      subtotal: 12000000,
      total: 14280000,
      creado_por_id: 'user-creador',
      cxp_id: null,
      entradas: [],
      lineas: [
        { articulo_id: 'art-1', cantidad_solicitada: 10, costo_unitario: 1200000, subtotal: 12000000, articulo: { codigo: 'A1', nombre: 'Eq' } },
      ],
    };

    const repoOrden: any = {
      findOne: vi.fn().mockResolvedValue(ocData),
      save: vi.fn(async (d: any) => d),
    };
    const srv = new ComprasService(
      repoOrden,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      reglaMockRepo,
      { registrarLog: vi.fn().mockResolvedValue(null) } as any,
    );

    // Rol inferior rechazado
    await expect(srv.aprobarOrden('oc-1', { id: 'otro', rol: 'CONTADOR_LIDER' })).rejects.toThrow(/ADMIN_EMPRESA/);
    // SoD: el mismo creador no puede aprobar
    await expect(srv.aprobarOrden('oc-1', { id: 'user-creador', rol: 'ADMIN_EMPRESA' })).rejects.toThrow(/Segregación/);
    // Aprobación válida
    const aprobada = await srv.aprobarOrden('oc-1', { id: 'user-gerente', rol: 'ADMIN_EMPRESA' });
    expect(aprobada.estado).toBe('APROBADA');
    expect(aprobada.regla_aprobacion_id).toBe('r-gerencia');

    // Three-Way Match
    ocData.entradas = [
      {
        estado: 'CONFIRMADA',
        total_valorado: 12000000,
        lineas: [{ articulo_id: 'art-1', cantidad: 10, costo_total: 12000000 }],
      },
    ];
    ocData.cxp = { estado: 'PENDIENTE', subtotal: 12000000 };
    ocData.cxp_id = 'cxp-1';

    const match = await srv.obtenerThreeWayMatch('oc-1');
    expect(match.cuadra_three_way).toBe(true);
    expect(match.diferencia_oc_vs_almacen).toBe(0);

    // Bloqueo cancelación LIFO con CxP activa
    await expect(srv.cambiarEstado('oc-1', 'CANCELADA')).rejects.toThrow(/Pilar 5 LIFO/);
  });
});
