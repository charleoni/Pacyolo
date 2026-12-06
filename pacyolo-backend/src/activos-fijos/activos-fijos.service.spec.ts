import { describe, it, expect, vi, beforeEach } from 'vitest';
import { BadRequestException } from '@nestjs/common';
import { ActivosFijosService } from './activos-fijos.service.js';
import { EstadoActivoFijo } from './entities/activo-fijo.entity.js';
import { TipoBajaActivo } from './dto/activos-fijos.dto.js';
import { TipoComprobante } from '../asientos/entities/asiento.entity.js';

describe('ActivosFijosService — Propiedad, Planta y Equipo NIC 16 / NIC 36', () => {
  let service: ActivosFijosService;
  let mockActivoRepo: any;
  let mockDepRepo: any;
  let mockMovRepo: any;
  let mockPucRepo: any;
  let mockCatRepo: any;
  let mockUbiRepo: any;
  let mockAsientosService: any;
  let mockAuditoriaService: any;

  beforeEach(() => {
    mockActivoRepo = {
      findOne: vi.fn().mockResolvedValue(null),
      find: vi.fn().mockResolvedValue([]),
      create: vi.fn((data: any) => ({ id: 'act-1', ...data })),
      save: vi.fn(async (data: any) => data),
    };
    mockDepRepo = {
      findOne: vi.fn().mockResolvedValue(null),
      find: vi.fn().mockResolvedValue([]),
      delete: vi.fn().mockResolvedValue({ affected: 1 }),
      create: vi.fn((data: any) => ({ id: 'dep-1', ...data })),
      save: vi.fn(async (data: any) => data),
    };
    mockMovRepo = {
      find: vi.fn().mockResolvedValue([]),
      create: vi.fn((data: any) => ({ id: 'mov-1', ...data })),
      save: vi.fn(async (data: any) => data),
    };
    mockPucRepo = {
      findOne: vi.fn(async ({ where }: any) => {
        if (where.codigo === '424540') {
          return { id: 'puc-4245', codigo: '424540', nombre: 'Utilidad Venta PPE', activo: true, permite_movimiento: true };
        }
        if (where.codigo === '531035') {
          return { id: 'puc-5310', codigo: '531035', nombre: 'Pérdida Retiro PPE', activo: true, permite_movimiento: true };
        }
        if (where.codigo === '1599') {
          return { id: 'puc-1599', codigo: '1599', nombre: 'Deterioro Acumulado', activo: true, permite_movimiento: true };
        }
        if (where.id) {
          return {
            id: where.id,
            empresa_id: where.empresa_id || 'emp-1',
            codigo: where.id,
            nombre: `Cuenta ${where.id}`,
            activo: true,
            permite_movimiento: true,
          };
        }
        return null;
      }),
    };
    mockAsientosService = {
      create: vi.fn(async (dto: any) => ({
        id: 'asiento-act-1',
        numero_comprobante: 'AJU-000020',
        ...dto,
      })),
      anular: vi.fn(async (id: string) => ({ id, estado: 'ANULADO' })),
    };
    mockAuditoriaService = {
      registrarLog: vi.fn().mockResolvedValue(null),
    };
    mockCatRepo = {
      count: vi.fn().mockResolvedValue(1),
      findOne: vi.fn(async ({ where }: any) => ({
        id: Array.isArray(where) ? where[0].id : where.id || 'cat-computo',
        codigo: Array.isArray(where) ? 'EQUIPO_COMPUTO' : where.codigo || 'EQUIPO_COMPUTO',
        nombre: 'Equipo de Cómputo',
        activo: true,
      })),
    };
    mockUbiRepo = {
      count: vi.fn().mockResolvedValue(1),
      findOne: vi.fn(async ({ where }: any) => ({
        id: Array.isArray(where) ? where[0].id : where.id || 'ubi-sede',
        codigo: 'SEDE-PRIN',
        nombre: 'Sede Principal',
        activo: true,
      })),
      createQueryBuilder: vi.fn().mockReturnValue({
        where: vi.fn().mockReturnThis(),
        andWhere: vi.fn().mockReturnThis(),
        getOne: vi.fn().mockResolvedValue({
          id: 'ubi-sede',
          codigo: 'SEDE-PRIN',
          nombre: 'Sede Norte Piso 3',
          activo: true,
        }),
      }),
    };

    service = new ActivosFijosService(
      mockActivoRepo,
      mockDepRepo,
      mockMovRepo,
      mockPucRepo,
      mockAsientosService,
      mockAuditoriaService,
      undefined,
      undefined,
      mockCatRepo,
      mockUbiRepo,
    );
  });

  it('debe crear activo fijo con alta contable CAU y registrar auditoría', async () => {
    const res = await service.crearActivo(
      {
        empresa_id: 'emp-1',
        codigo_placa: 'AF-001',
        nombre: 'Servidor Rack',
        categoria: 'EQUIPO_COMPUTO',
        fecha_adquisicion: '2026-10-01',
        fecha_inicio_depreciacion: '2026-10-01',
        costo_adquisicion: 6000000,
        valor_salvamento: 0,
        vida_util_meses: 60,
        cuenta_activo_id: 'puc-1528',
        cuenta_depreciacion_gasto_id: 'puc-5160',
        cuenta_depreciacion_acumulada_id: 'puc-1592',
        contabilizar_alta: true,
        cuenta_contrapartida_alta_id: 'puc-11100501',
      },
      { id: 'usr-1', email: 'contador@pacyolo.com' },
    );

    expect(res.valor_en_libros).toBe(6000000);
    expect(res.estado).toBe(EstadoActivoFijo.ACTIVO);
    expect(res.asiento_alta_id).toBe('asiento-act-1');
    expect(mockAsientosService.create).toHaveBeenCalledWith(
      expect.objectContaining({ tipo_comprobante: TipoComprobante.CAU }),
    );
    expect(mockAuditoriaService.registrarLog).toHaveBeenCalled();
  });

  it('debe ejecutar depreciación mensual línea recta con asiento AJU 5160 vs 1592', async () => {
    mockActivoRepo.find.mockResolvedValue([
      {
        id: 'act-1',
        codigo_placa: 'AF-001',
        nombre: 'Servidor Rack',
        fecha_inicio_depreciacion: new Date('2026-10-01'),
        costo_adquisicion: 6000000,
        valor_salvamento: 0,
        vida_util_meses: 60,
        depreciacion_acumulada: 0,
        deterioro_acumulado: 0,
        valor_en_libros: 6000000,
        estado: EstadoActivoFijo.ACTIVO,
        cuenta_depreciacion_gasto_id: 'puc-5160',
        cuenta_depreciacion_acumulada_id: 'puc-1592',
      },
    ]);

    const res = await service.ejecutarDepreciacionMensual(
      {
        empresa_id: 'emp-1',
        anio: 2026,
        mes: 10,
        fecha_comprobante: '2026-10-31',
      },
      { id: 'usr-1', email: 'contador@pacyolo.com' },
    );

    expect(res.activos_procesados).toBe(1);
    expect(res.total_depreciado).toBe(100000);
    expect(mockAsientosService.create).toHaveBeenCalledWith(
      expect.objectContaining({
        tipo_comprobante: TipoComprobante.AJU,
        origen_sistema: 'ACTIVOS_FIJOS',
      }),
    );
  });

  it('debe recalcular depreciación NIC 16.63 sobre vida útil restante tras deterioro', async () => {
    mockActivoRepo.find.mockResolvedValue([
      {
        id: 'act-det',
        codigo_placa: 'AF-DET',
        nombre: 'Equipo Deteriorado',
        fecha_inicio_depreciacion: new Date('2026-01-01'),
        costo_adquisicion: 1200000,
        valor_salvamento: 0,
        vida_util_meses: 12,
        depreciacion_acumulada: 200000,
        deterioro_acumulado: 500000,
        valor_en_libros: 500000,
        estado: EstadoActivoFijo.ACTIVO,
        cuenta_depreciacion_gasto_id: 'puc-5160',
        cuenta_depreciacion_acumulada_id: 'puc-1592',
      },
    ]);
    // Ya tiene 2 meses depreciados -> quedan 10 meses -> 500,000 / 10 = 50,000/mes
    mockDepRepo.find
      .mockResolvedValueOnce([{ id: 'd1' }, { id: 'd2' }]) // previas del activo
      .mockResolvedValueOnce([]); // prevMes

    const res = await service.ejecutarDepreciacionMensual({
      empresa_id: 'emp-1',
      anio: 2026,
      mes: 3,
      fecha_comprobante: '2026-03-31',
    });

    expect(res.total_depreciado).toBe(50000);
  });

  it('debe registrar deterioro NIC 36 guardando cuenta_deterioro_acumulado_id', async () => {
    mockActivoRepo.findOne.mockResolvedValue({
      id: 'act-1',
      empresa_id: 'emp-1',
      codigo_placa: 'AF-001',
      nombre: 'Servidor Rack',
      valor_salvamento: 0,
      deterioro_acumulado: 0,
      valor_en_libros: 5000000,
      estado: EstadoActivoFijo.ACTIVO,
    });

    const res = await service.registrarDeterioro('act-1', {
      empresa_id: 'emp-1',
      fecha_movimiento: '2026-10-31',
      valor_deterioro: 500000,
      cuenta_gasto_deterioro_id: 'puc-5199',
      cuenta_deterioro_acumulado_id: 'puc-1599',
    });

    expect(res.activo.valor_en_libros).toBe(4500000);
    expect(res.activo.deterioro_acumulado).toBe(500000);
    expect(res.activo.cuenta_deterioro_acumulado_id).toBe('puc-1599');
  });

  it('debe cancelar cuenta 1599 de deterioro y calcular utilidad en venta cuadrando partida doble', async () => {
    mockActivoRepo.findOne.mockResolvedValue({
      id: 'act-1',
      empresa_id: 'emp-1',
      codigo_placa: 'AF-001',
      nombre: 'Servidor Rack',
      costo_adquisicion: 6000000,
      depreciacion_acumulada: 2000000,
      deterioro_acumulado: 500000,
      valor_en_libros: 3500000,
      estado: EstadoActivoFijo.ACTIVO,
      cuenta_activo_id: 'puc-1528',
      cuenta_depreciacion_acumulada_id: 'puc-1592',
      cuenta_deterioro_acumulado_id: 'puc-1599',
    });

    const res = await service.darDeBajaOEnajenar('act-1', {
      empresa_id: 'emp-1',
      tipo_baja: TipoBajaActivo.ENAJENACION_VENTA,
      fecha_baja: '2026-10-31',
      valor_venta: 4000000,
      cuenta_ingreso_venta_o_banco_id: 'puc-1110',
    });

    expect(res.activo.estado).toBe(EstadoActivoFijo.VENDIDO);
    expect(res.activo.valor_en_libros).toBe(0);
    expect(res.movimiento.utilidad_o_perdida).toBe(500000);

    const callArg = mockAsientosService.create.mock.calls[0][0];
    const lineaDet = callArg.lineas.find((l: any) => l.cuenta_id === 'puc-1599');
    expect(lineaDet).toBeDefined();
    expect(lineaDet.debito).toBe(500000);

    const sumDeb = callArg.lineas.reduce((a: number, l: any) => a + l.debito, 0);
    const sumCred = callArg.lineas.reduce((a: number, l: any) => a + l.credito, 0);
    expect(sumDeb).toBe(sumCred);
  });

  it('debe bloquear cambio de costo si el activo ya tiene asiento de alta y permitir editar ubicación', async () => {
    mockActivoRepo.findOne.mockResolvedValue({
      id: 'act-1',
      empresa_id: 'emp-1',
      codigo_placa: 'AF-001',
      nombre: 'Servidor',
      costo_adquisicion: 6000000,
      valor_salvamento: 0,
      vida_util_meses: 60,
      estado: EstadoActivoFijo.ACTIVO,
      asiento_alta_id: 'asiento-1',
      cuenta_activo_id: 'puc-1528',
      cuenta_depreciacion_gasto_id: 'puc-5160',
      cuenta_depreciacion_acumulada_id: 'puc-1592',
    });

    await expect(
      service.actualizarActivo('emp-1', 'act-1', { costo_adquisicion: 7000000 }),
    ).rejects.toThrow(BadRequestException);

    const ok = await service.actualizarActivo('emp-1', 'act-1', {
      ubicacion_fisica: 'Sede Norte Piso 3',
    });
    expect(ok.ubicacion_fisica).toBe('Sede Norte Piso 3');
  });

  it('debe impedir anular activo con depreciaciones y permitir anular activo sin historia revirtiendo asiento', async () => {
    mockActivoRepo.findOne.mockResolvedValue({
      id: 'act-1',
      empresa_id: 'emp-1',
      codigo_placa: 'AF-001',
      estado: EstadoActivoFijo.ACTIVO,
      asiento_alta_id: 'asiento-alta-1',
      valor_en_libros: 6000000,
    });
    mockDepRepo.find.mockResolvedValueOnce([{ id: 'dep-1' }]);

    await expect(
      service.anularActivo('act-1', { empresa_id: 'emp-1', motivo: 'Error' }),
    ).rejects.toThrow(BadRequestException);

    mockDepRepo.find.mockResolvedValueOnce([]);
    mockMovRepo.find.mockResolvedValueOnce([]);

    const anulado = await service.anularActivo('act-1', {
      empresa_id: 'emp-1',
      motivo: 'Error en digitación',
    });
    expect(anulado.estado).toBe(EstadoActivoFijo.ANULADO);
    expect(anulado.valor_en_libros).toBe(0);
    expect(mockAsientosService.anular).toHaveBeenCalledWith(
      'asiento-alta-1',
      'Error en digitación',
      undefined,
      true,
    );
  });

  it('debe reversar depreciación mensual en orden LIFO restaurando saldos del activo', async () => {
    mockDepRepo.find
      .mockResolvedValueOnce([
        { id: 'dep-10', activo_fijo_id: 'act-1', anio: 2026, mes: 10, valor_depreciado: 100000, asiento_id: 'asiento-dep-10' },
      ])
      .mockResolvedValueOnce([
        { id: 'dep-10', activo_fijo_id: 'act-1', anio: 2026, mes: 10, valor_depreciado: 100000, asiento_id: 'asiento-dep-10' },
      ]);
    mockActivoRepo.findOne.mockResolvedValue({
      id: 'act-1',
      empresa_id: 'emp-1',
      codigo_placa: 'AF-001',
      depreciacion_acumulada: 100000,
      valor_en_libros: 5900000,
      estado: EstadoActivoFijo.ACTIVO,
    });

    const res = await service.reversarDepreciacionMes({
      empresa_id: 'emp-1',
      anio: 2026,
      mes: 10,
      motivo: 'Faltó incluir portátil nuevo',
    });

    expect(res.activos_reversados).toBe(1);
    expect(mockAsientosService.anular).toHaveBeenCalledWith(
      'asiento-dep-10',
      'Faltó incluir portátil nuevo',
      undefined,
      true,
    );
    expect(mockDepRepo.delete).toHaveBeenCalledWith('dep-10');
  });

  it('debe rechazar salvamento >= costo de adquisición', async () => {
    await expect(
      service.crearActivo({
        empresa_id: 'emp-1',
        codigo_placa: 'AF-002',
        nombre: 'Test',
        categoria: 'OTROS',
        fecha_adquisicion: '2026-10-01',
        fecha_inicio_depreciacion: '2026-10-01',
        costo_adquisicion: 1000000,
        valor_salvamento: 1000000,
        vida_util_meses: 12,
        cuenta_activo_id: 'puc-15',
        cuenta_depreciacion_gasto_id: 'puc-5160',
        cuenta_depreciacion_acumulada_id: 'puc-1592',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('debe rechazar asignar una categoría o ubicación física inactiva/anulada', async () => {
    mockCatRepo.findOne.mockResolvedValueOnce({
      id: 'cat-inactiva',
      codigo: 'OBSOLETA',
      nombre: 'Categoría Inactiva',
      activo: false,
    });

    await expect(
      service.crearActivo({
        empresa_id: 'emp-1',
        codigo_placa: 'AF-003',
        nombre: 'Laptop',
        categoria_id: 'cat-inactiva',
        fecha_adquisicion: '2026-10-01',
        fecha_inicio_depreciacion: '2026-10-01',
        costo_adquisicion: 2000000,
        valor_salvamento: 0,
        vida_util_meses: 36,
        cuenta_activo_id: 'puc-15',
        cuenta_depreciacion_gasto_id: 'puc-5160',
        cuenta_depreciacion_acumulada_id: 'puc-1592',
      }),
    ).rejects.toThrow(BadRequestException);

    mockUbiRepo.findOne.mockResolvedValueOnce({
      id: 'ubi-inactiva',
      codigo: 'BOD-OLD',
      nombre: 'Bodega Cerrada',
      activo: false,
    });

    await expect(
      service.crearActivo({
        empresa_id: 'emp-1',
        codigo_placa: 'AF-004',
        nombre: 'Laptop',
        categoria_id: 'cat-computo',
        ubicacion_id: 'ubi-inactiva',
        fecha_adquisicion: '2026-10-01',
        fecha_inicio_depreciacion: '2026-10-01',
        costo_adquisicion: 2000000,
        valor_salvamento: 0,
        vida_util_meses: 36,
        cuenta_activo_id: 'puc-15',
        cuenta_depreciacion_gasto_id: 'puc-5160',
        cuenta_depreciacion_acumulada_id: 'puc-1592',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('debe rechazar cuentas contables inválidas como Caja (11050501) en Activo/Depreciación y rechazar lote depreciación con cuentas erróneas', async () => {
    await expect(
      service.crearActivo({
        empresa_id: 'emp-1',
        codigo_placa: 'AF-CAJA',
        nombre: 'Portátil',
        categoria: 'EQUIPO_COMPUTO',
        fecha_adquisicion: '2026-12-01',
        fecha_inicio_depreciacion: '2026-12-01',
        costo_adquisicion: 3000000,
        valor_salvamento: 0,
        vida_util_meses: 36,
        cuenta_activo_id: '1528',
        cuenta_depreciacion_gasto_id: '11050501',
        cuenta_depreciacion_acumulada_id: '1592',
      }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.crearActivo({
        empresa_id: 'emp-1',
        codigo_placa: 'AF-CAJA2',
        nombre: 'Portátil',
        categoria: 'EQUIPO_COMPUTO',
        fecha_adquisicion: '2026-12-01',
        fecha_inicio_depreciacion: '2026-12-01',
        costo_adquisicion: 3000000,
        valor_salvamento: 0,
        vida_util_meses: 36,
        cuenta_activo_id: '1528',
        cuenta_depreciacion_gasto_id: '5160',
        cuenta_depreciacion_acumulada_id: '11050501',
      }),
    ).rejects.toThrow(BadRequestException);
  });
});
