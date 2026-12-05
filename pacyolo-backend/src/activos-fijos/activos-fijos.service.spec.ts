import { describe, it, expect, vi, beforeEach } from 'vitest';
import { BadRequestException } from '@nestjs/common';
import { ActivosFijosService } from './activos-fijos.service.js';
import { EstadoActivoFijo } from './entities/activo-fijo.entity.js';
import { TipoBajaActivo } from './dto/activos-fijos.dto.js';
import { TipoComprobante } from '../asientos/entities/asiento.entity.js';

describe('ActivosFijosService — Propiedad, Planta y Equipo NIC 16 (Sprint 12)', () => {
  let service: ActivosFijosService;
  let mockActivoRepo: any;
  let mockDepRepo: any;
  let mockMovRepo: any;
  let mockPucRepo: any;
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
        if (where.codigo === '424540') return { id: 'puc-4245', codigo: '424540', nombre: 'Utilidad Venta PPE' };
        if (where.codigo === '531035') return { id: 'puc-5310', codigo: '531035', nombre: 'Pérdida Retiro PPE' };
        return null;
      }),
    };
    mockAsientosService = {
      create: vi.fn(async (dto: any) => ({
        id: 'asiento-act-1',
        numero_comprobante: 'AJU-000020',
        ...dto,
      })),
    };
    mockAuditoriaService = {
      registrarLog: vi.fn().mockResolvedValue(null),
    };

    service = new ActivosFijosService(
      mockActivoRepo,
      mockDepRepo,
      mockMovRepo,
      mockPucRepo,
      mockAsientosService,
      mockAuditoriaService,
    );
  });

  it('debe crear activo fijo con valor_en_libros igual al costo y registrar auditoría', async () => {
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
      },
      { id: 'usr-1', email: 'contador@pacyolo.com' },
    );

    expect(res.valor_en_libros).toBe(6000000);
    expect(res.estado).toBe(EstadoActivoFijo.ACTIVO);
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

  it('debe registrar deterioro NIC 36 reduciendo el valor en libros', async () => {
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
  });

  it('debe calcular utilidad en enajenación/venta de activo fijo y cuadrar el asiento', async () => {
    mockActivoRepo.findOne.mockResolvedValue({
      id: 'act-1',
      empresa_id: 'emp-1',
      codigo_placa: 'AF-001',
      nombre: 'Servidor Rack',
      costo_adquisicion: 6000000,
      depreciacion_acumulada: 2000000,
      deterioro_acumulado: 0,
      valor_en_libros: 4000000,
      estado: EstadoActivoFijo.ACTIVO,
      cuenta_activo_id: 'puc-1528',
      cuenta_depreciacion_acumulada_id: 'puc-1592',
    });

    const res = await service.darDeBajaOEnajenar('act-1', {
      empresa_id: 'emp-1',
      tipo_baja: TipoBajaActivo.ENAJENACION_VENTA,
      fecha_baja: '2026-10-31',
      valor_venta: 4500000,
      cuenta_ingreso_venta_o_banco_id: 'puc-1110',
    });

    expect(res.activo.estado).toBe(EstadoActivoFijo.VENDIDO);
    expect(res.activo.valor_en_libros).toBe(0);
    expect(res.movimiento.utilidad_o_perdida).toBe(500000);

    const callArg = mockAsientosService.create.mock.calls[0][0];
    const sumDeb = callArg.lineas.reduce((a: number, l: any) => a + l.debito, 0);
    const sumCred = callArg.lineas.reduce((a: number, l: any) => a + l.credito, 0);
    expect(sumDeb).toBe(sumCred);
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
});
