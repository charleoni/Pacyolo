import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { BadRequestException, ConflictException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { PucService } from './puc.service.js';
import { PucCuenta, ClaseCuenta, NaturalezaCuenta } from './entities/puc.entity.js';
import { AuditoriaService } from '../auditoria/auditoria.service.js';

describe('PucService', () => {
  let service: PucService;
  let mockPucRepo: any;
  let mockLineasCount: any;
  let mockAuditoria: any;

  beforeEach(async () => {
    mockLineasCount = vi.fn().mockResolvedValue(0);
    mockAuditoria = { registrarLog: vi.fn().mockResolvedValue(null) };

    mockPucRepo = {
      find: vi.fn().mockResolvedValue([]),
      findOne: vi.fn().mockResolvedValue(null),
      count: vi.fn().mockResolvedValue(0),
      create: vi.fn().mockImplementation((dto) => dto),
      save: vi.fn().mockImplementation(async (ent) => ({ id: ent.id || 'new-puc-id', ...ent })),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PucService,
        { provide: getRepositoryToken(PucCuenta), useValue: mockPucRepo },
        {
          provide: DataSource,
          useValue: {
            getRepository: vi.fn().mockReturnValue({ count: mockLineasCount }),
          },
        },
        { provide: AuditoriaService, useValue: mockAuditoria },
      ],
    }).compile();

    service = module.get<PucService>(PucService);
  });

  it('debe crear una cuenta auxiliar válida y vincularla a su padre', async () => {
    const padre = {
      id: 'padre-111005',
      empresa_id: 'emp-1',
      codigo: '111005',
      nombre: 'Moneda nacional',
      nivel: 6,
      clase: ClaseCuenta.ACTIVO,
      permite_movimiento: false,
    };

    mockPucRepo.findOne
      .mockResolvedValueOnce(null) // no duplicado
      .mockResolvedValueOnce(padre); // padre

    const creada = await service.create({
      empresa_id: 'emp-1',
      codigo: '11100509',
      nombre: 'Banco Nu Cuenta Corriente',
      nivel: 8,
      clase: ClaseCuenta.ACTIVO,
      naturaleza: NaturalezaCuenta.DEBITO,
      permite_movimiento: true,
      parent_id: 'padre-111005',
    });

    expect(creada.codigo).toBe('11100509');
    expect(creada.parent_id).toBe('padre-111005');
    expect(mockAuditoria.registrarLog).toHaveBeenCalled();
  });

  it('debe rechazar código cuyo primer dígito no corresponde a la clase PUC', async () => {
    await expect(
      service.create({
        empresa_id: 'emp-1',
        codigo: '11100509',
        nombre: 'Cuenta mal clasificada',
        nivel: 8,
        clase: ClaseCuenta.PASIVO,
        naturaleza: NaturalezaCuenta.CREDITO,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('debe rechazar código duplicado en la misma empresa', async () => {
    mockPucRepo.findOne.mockResolvedValueOnce({ id: 'existente', codigo: '11100501' });

    await expect(
      service.create({
        empresa_id: 'emp-1',
        codigo: '11100501',
        nombre: 'Caja duplicada',
        nivel: 8,
        clase: ClaseCuenta.ACTIVO,
        naturaleza: NaturalezaCuenta.DEBITO,
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('debe rechazar crear subcuenta si el padre ya tiene asientos contables', async () => {
    const padreConMovs = {
      id: 'padre-aux',
      empresa_id: 'emp-1',
      codigo: '11100501',
      nombre: 'Banco Principal',
      nivel: 8,
      clase: ClaseCuenta.ACTIVO,
      permite_movimiento: true,
    };

    mockPucRepo.findOne
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(padreConMovs);
    mockLineasCount.mockResolvedValueOnce(5);

    await expect(
      service.create({
        empresa_id: 'emp-1',
        codigo: '1110050101',
        nombre: 'Subcuenta inválida',
        nivel: 10,
        clase: ClaseCuenta.ACTIVO,
        naturaleza: NaturalezaCuenta.DEBITO,
        parent_id: 'padre-aux',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('debe bloquear cambio de código o naturaleza si la cuenta ya tiene movimientos, pero permitir cambiar nombre', async () => {
    const cuentaExistente = {
      id: 'cta-1',
      empresa_id: 'emp-1',
      codigo: '11100501',
      nombre: 'Banco Anterior',
      nivel: 8,
      clase: ClaseCuenta.ACTIVO,
      naturaleza: NaturalezaCuenta.DEBITO,
      permite_movimiento: true,
      exige_tercero: false,
      exige_centro_costo: false,
      es_cuenta_banco: true,
      activo: true,
      parent_id: 'padre-1',
      children: [],
    };

    mockPucRepo.findOne.mockResolvedValue(cuentaExistente);
    mockLineasCount.mockResolvedValue(3);

    await expect(
      service.update('cta-1', { codigo: '11100599' }, 'emp-1'),
    ).rejects.toThrow(BadRequestException);

    const actualizada = await service.update(
      'cta-1',
      { nombre: 'Bancolombia Cuenta Corriente', exige_tercero: true },
      'emp-1',
    );
    expect(actualizada.nombre).toBe('Bancolombia Cuenta Corriente');
    expect(actualizada.exige_tercero).toBe(true);
  });

  it('debe impedir desactivar una cuenta mayor que tenga subcuentas activas', async () => {
    mockPucRepo.findOne.mockResolvedValueOnce({
      id: 'cta-mayor',
      empresa_id: 'emp-1',
      codigo: '111005',
      nombre: 'Moneda nacional',
      nivel: 6,
      clase: ClaseCuenta.ACTIVO,
      naturaleza: NaturalezaCuenta.DEBITO,
      permite_movimiento: false,
      activo: true,
      children: [{ id: 'hijo-1' }],
    });
    mockLineasCount.mockResolvedValueOnce(0);
    mockPucRepo.count.mockResolvedValueOnce(1); // 1 subcuenta activa

    await expect(service.toggleEstado('cta-mayor', false, 'emp-1')).rejects.toThrow(
      BadRequestException,
    );
  });
});
