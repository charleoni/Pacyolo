import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { CxcService } from './cxc.service.js';
import { CuentaPorCobrar, EstadoCuentaPorCobrar } from './entities/cuenta-por-cobrar.entity.js';
import { RecaudoCxc } from './entities/recaudo-cxc.entity.js';
import { AnticipoCliente } from './entities/anticipo-cliente.entity.js';
import { Tercero } from '../terceros/entities/tercero.entity.js';
import { PucCuenta } from '../puc/entities/puc.entity.js';
import { AsientosService } from '../asientos/asientos.service.js';
import { AuditoriaService } from '../auditoria/auditoria.service.js';

describe('CxcService (Sprint 22 Multi-Factura RC)', () => {
  let service: CxcService;
  let cxcRepoMock: any;
  let recaudoRepoMock: any;
  let terceroRepoMock: any;
  let pucRepoMock: any;
  let asientosMock: any;

  const mockRepo = () => ({
    find: vi.fn().mockResolvedValue([]),
    findOne: vi.fn().mockResolvedValue(null),
    create: vi.fn().mockImplementation((dto) => dto),
    save: vi.fn().mockImplementation((dto) => Promise.resolve({ id: 'saved-id', ...dto })),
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
    cxcRepoMock = mockRepo();
    recaudoRepoMock = mockRepo();
    terceroRepoMock = mockRepo();
    pucRepoMock = mockRepo();
    asientosMock = {
      create: vi.fn().mockResolvedValue({ id: 'ing-1', numero_comprobante: '0009' }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CxcService,
        { provide: getRepositoryToken(CuentaPorCobrar), useValue: cxcRepoMock },
        { provide: getRepositoryToken(RecaudoCxc), useValue: recaudoRepoMock },
        { provide: getRepositoryToken(AnticipoCliente), useFactory: mockRepo },
        { provide: getRepositoryToken(Tercero), useValue: terceroRepoMock },
        { provide: getRepositoryToken(PucCuenta), useValue: pucRepoMock },
        { provide: AsientosService, useValue: asientosMock },
        { provide: AuditoriaService, useValue: { registrarLog: vi.fn().mockResolvedValue(true) } },
        { provide: DataSource, useValue: {} },
      ],
    }).compile();

    service = module.get<CxcService>(CxcService);
  });

  it('debe consolidar múltiples facturas en 1 solo RC-XXXX y 1 solo asiento ING', async () => {
    terceroRepoMock.findOne.mockResolvedValue({
      id: 'cli-1',
      numero_identificacion: '900123',
      nombre_completo: 'Ferretería Norte',
      razon_social: 'Ferretería Norte S.A.S.',
    });
    pucRepoMock.findOne.mockResolvedValue({ id: 'cta-banco', codigo: '111005', nombre: 'Bancolombia' });
    cxcRepoMock.findOne
      .mockResolvedValueOnce({
        id: 'cxc-1',
        tercero_id: 'cli-1',
        cuenta_activo_id: 'cta-1305',
        numero_factura: 'FAC-0001',
        saldo_pendiente: 50000,
        estado: EstadoCuentaPorCobrar.PENDIENTE,
      })
      .mockResolvedValueOnce({
        id: 'cxc-2',
        tercero_id: 'cli-1',
        cuenta_activo_id: 'cta-1305',
        numero_factura: 'FAC-0002',
        saldo_pendiente: 30000,
        estado: EstadoCuentaPorCobrar.PENDIENTE,
      });
    recaudoRepoMock.count.mockResolvedValue(4);

    const res = await service.registrarRecaudoMultiple('emp-1', {
      tercero_id: 'cli-1',
      cuenta_banco_id: 'cta-banco',
      fecha_recaudo: '2026-12-08',
      aplicaciones: [
        { cuenta_por_cobrar_id: 'cxc-1', monto_recaudo: 50000 },
        { cuenta_por_cobrar_id: 'cxc-2', monto_recaudo: 20000 },
      ],
    });

    expect(res.numero_recibo).toBe('RC-0005');
    expect(res.total_recibido).toBe(70000);
    expect(res.recaudos).toHaveLength(2);
    expect(asientosMock.create).toHaveBeenCalledTimes(1);
    const asientoPayload = asientosMock.create.mock.calls[0][0];
    expect(asientoPayload.lineas[0].debito).toBe(70000);
  });
});
