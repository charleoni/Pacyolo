import { describe, it, expect, vi, beforeEach } from 'vitest';
import { BadRequestException, ConflictException } from '@nestjs/common';
import { AsientosRecurrentesService } from './asientos-recurrentes.service.js';
import { FrecuenciaAsientoRecurrente } from './entities/asiento-recurrente.entity.js';
import { TipoComprobante } from './entities/asiento.entity.js';

describe('AsientosRecurrentesService — Plantillas Periódicas Contables (Sprint 23)', () => {
  let service: AsientosRecurrentesService;
  let mockRecRepo: any;
  let mockLineaRecRepo: any;
  let mockPucRepo: any;
  let mockAsientos: any;
  let mockAudit: any;

  const empresaId = 'emp-1';

  beforeEach(() => {
    mockRecRepo = {
      find: vi.fn().mockResolvedValue([]),
      findOne: vi.fn(),
      create: vi.fn((d: any) => ({ id: 'rec-1', ...d })),
      save: vi.fn(async (d: any) => d),
      remove: vi.fn(),
    };
    mockLineaRecRepo = {
      create: vi.fn((d: any) => d),
      delete: vi.fn(),
    };
    mockPucRepo = {
      find: vi.fn().mockResolvedValue([
        { id: 'cta-1', codigo: '512010', nombre: 'Arrendamientos', permite_movimiento: true, exige_tercero: false },
        { id: 'cta-2', codigo: '233540', nombre: 'Arrendamientos por Pagar', permite_movimiento: true, exige_tercero: false },
      ]),
    };
    mockAsientos = {
      create: vi.fn(async (dto: any) => ({
        id: 'as-new-1',
        tipo_comprobante: dto.tipo_comprobante,
        consecutivo: 88,
      })),
    };
    mockAudit = { registrarLog: vi.fn() };

    service = new AsientosRecurrentesService(
      mockRecRepo,
      mockLineaRecRepo,
      mockPucRepo,
      mockAsientos,
      mockAudit,
    );
  });

  it('debe rechazar plantillas descuadradas al intentar crear', async () => {
    mockRecRepo.findOne.mockResolvedValue(null);
    await expect(
      service.crear(empresaId, {
        codigo: 'REC-01',
        nombre: 'Descuadrado',
        glosa_plantilla: 'Prueba',
        proxima_fecha: '2026-12-01',
        lineas: [
          { cuenta_id: 'cta-1', debito: 100000, credito: 0, glosa_detalle: 'D' },
          { cuenta_id: 'cta-2', debito: 0, credito: 90000, glosa_detalle: 'C' },
        ],
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('debe ejecutar plantilla mensual, contabilizar Asiento y avanzar proxima_fecha', async () => {
    const plantilla: any = {
      id: 'rec-1',
      empresa_id: empresaId,
      codigo: 'REC-ARR-01',
      nombre: 'Arriendo Mensual',
      tipo_comprobante: TipoComprobante.DIA,
      glosa_plantilla: 'Arriendo oficina',
      frecuencia: FrecuenciaAsientoRecurrente.MENSUAL,
      dia_ejecucion: 5,
      proxima_fecha: '2026-12-05',
      total_ejecuciones: 0,
      activo: true,
      en_uso: false,
      lineas: [
        { cuenta_id: 'cta-1', debito: 2000000, credito: 0, glosa_detalle: 'Gasto arriendo' },
        { cuenta_id: 'cta-2', debito: 0, credito: 2000000, glosa_detalle: 'CxP arriendo' },
      ],
    };
    mockRecRepo.findOne.mockResolvedValue(plantilla);

    const res = await service.ejecutarPlantilla(empresaId, 'rec-1');
    expect(mockAsientos.create).toHaveBeenCalledTimes(1);
    expect(res.plantilla.total_ejecuciones).toBe(1);
    expect(res.plantilla.en_uso).toBe(true);
    expect(res.plantilla.proxima_fecha).toBe('2027-01-05');

    await expect(service.eliminar(empresaId, 'rec-1')).rejects.toThrow(ConflictException);
  });
});
