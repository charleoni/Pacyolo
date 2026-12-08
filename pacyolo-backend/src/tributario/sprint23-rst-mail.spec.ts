import { describe, it, expect, vi } from 'vitest';
import { ImpuestosService } from '../impuestos/impuestos.service.js';
import { TipoImpuesto } from '../impuestos/entities/impuesto-regla.entity.js';
import { TipoOperacionTributaria } from '../impuestos/dto/calcular-impuestos.dto.js';
import { RegimenTributario } from '../empresas/entities/empresa.entity.js';
import { DeclaracionesService } from './declaraciones.service.js';
import { GrupoActividadRst, TipoDeclaracionTributaria } from './entities/tributario.entity.js';
import { ExogenaCertificadosService } from './exogena-certificados.service.js';
import { NominaService } from '../nomina/nomina.service.js';

describe('Sprint 23 — Régimen Simple RST (Art. 911 ET / F2593) y Envío Masivo Email', () => {
  it('debe exonerar Retefuente Renta cuando la empresa o el proveedor es Régimen Simple RST', async () => {
    const empresaId = '11111111-1111-1111-1111-111111111111';
    const reglaId = '22222222-2222-2222-2222-222222222222';
    const service = new ImpuestosService(
      {
        findOne: vi.fn().mockResolvedValue({
          id: reglaId,
          empresa_id: empresaId,
          codigo: 'RETE_COMPRAS_2.5',
          nombre: 'Retefuente Compras',
          tipo_impuesto: TipoImpuesto.RETEFUENTE,
          porcentaje: 2.5,
          base_minima: 0,
          activo: true,
          cuenta_credito: { id: 'c1', codigo: '236540', nombre: 'Retefuente', tipo: 'PASIVO' },
        }),
      } as any,
      {
        findOne: vi.fn().mockResolvedValue({
          id: empresaId,
          regimen_tributario: RegimenTributario.REGIMEN_SIMPLE,
        }),
      } as any,
      {} as any,
    );

    const res = await service.calcularImpuestos({
      empresa_id: empresaId,
      tipo_operacion: TipoOperacionTributaria.COMPRA_GASTO,
      subtotal: 5000000,
      reglas: [{ regla_id_o_codigo: reglaId }],
    });

    expect(res.detalles[0].aplica).toBe(false);
    expect(res.detalles[0].motivo_no_aplica).toContain('Régimen Simple');
  });

  it('debe liquidar Anticipo Bimestral RST F2593 usando tramos UVT parametrizables', async () => {
    const qb: any = {
      innerJoin: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      andWhere: vi.fn().mockReturnThis(),
      select: vi.fn().mockReturnThis(),
      addSelect: vi.fn().mockReturnThis(),
      groupBy: vi.fn().mockReturnThis(),
      addGroupBy: vi.fn().mockReturnThis(),
      getRawMany: vi.fn().mockResolvedValue([
        { codigo: '413505', nombre: 'Ventas Tienda', deb: '0', cred: '20000000', base: '0' },
      ]),
    };
    const mockTarifaRepo: any = {
      find: vi.fn().mockResolvedValue([
        {
          id: 'tar-1',
          codigo: 'RST-G1-T1',
          grupo_actividad: GrupoActividadRst.GRUPO_1_TIENDAS_PELUQUERIAS,
          uvt_desde: 0,
          uvt_hasta: 6000,
          tarifa_consolidada_pct: 1.2,
          activo: true,
          en_uso: false,
        },
      ]),
      save: vi.fn(async (t: any) => t),
    };
    const declService = new DeclaracionesService(
      { create: vi.fn((d: any) => ({ id: 'dec-rst-1', ...d })), save: vi.fn(async (d: any) => d) } as any,
      { createQueryBuilder: vi.fn(() => qb) } as any,
      {} as any,
      {} as any,
      { registrarLog: vi.fn() } as any,
      undefined,
      mockTarifaRepo,
      { findOne: vi.fn().mockResolvedValue({ uvt: 50000 }) } as any,
    );

    const decl = await declService.liquidarAnticipoRst2593({
      empresa_id: 'emp-1',
      anio: 2026,
      bimestre: 1,
      grupo_actividad: GrupoActividadRst.GRUPO_1_TIENDAS_PELUQUERIAS,
      descuento_pension_empleador: 40000,
    });

    expect(decl.tipo).toBe(TipoDeclaracionTributaria.ANTICIPO_RST_2593);
    // 20.000.000 * 1.2% = 240.000 - 40.000 = 200.000
    expect(decl.valor_a_pagar).toBe(200000);
    expect(mockTarifaRepo.save).toHaveBeenCalled();
  });

  it('debe despachar certificados tributarios masivamente y reportar terceros sin email', async () => {
    const mailMock = {
      smtpConfigurado: vi.fn().mockReturnValue(true),
      enviarCorreoCorporativo: vi.fn().mockResolvedValue({
        enviado: true,
        modo: 'SMTP',
        detalle: 'OK',
      }),
    };
    const lineaQb: any = {
      innerJoin: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      andWhere: vi.fn().mockReturnThis(),
      select: vi.fn().mockReturnThis(),
      addSelect: vi.fn().mockReturnThis(),
      groupBy: vi.fn().mockReturnThis(),
      addGroupBy: vi.fn().mockReturnThis(),
      getRawMany: vi.fn().mockResolvedValue([{ tercero_id: 't1' }, { tercero_id: 't2' }]),
    };
    const terQb: any = {
      where: vi.fn().mockReturnThis(),
      andWhere: vi.fn().mockReturnThis(),
      getMany: vi.fn().mockResolvedValue([
        { id: 't1', numero_identificacion: '900111', razon_social: 'Con Correo SAS', email: 'contabilidad@concorreo.co' },
        { id: 't2', numero_identificacion: '900222', razon_social: 'Sin Correo SAS', email: '' },
      ]),
    };

    const exoService = new ExogenaCertificadosService(
      {} as any,
      { createQueryBuilder: vi.fn(() => lineaQb) } as any,
      {
        createQueryBuilder: vi.fn(() => terQb),
        findOne: vi.fn().mockResolvedValue({
          id: 't1',
          numero_identificacion: '900111',
          razon_social: 'Con Correo SAS',
          email: 'contabilidad@concorreo.co',
        }),
      } as any,
      {} as any,
      { findOne: vi.fn().mockResolvedValue({ id: 'emp-1', nit: '800123', razon_social: 'Empresa Demo SAS' }) } as any,
      {} as any,
      mailMock as any,
      { registrarLog: vi.fn() } as any,
    );

    const resumen = await exoService.enviarCertificadosMasivo({
      empresa_id: 'emp-1',
      anio: 2026,
      tipo: 'RETEFUENTE',
    });

    expect(resumen.total_procesados).toBe(2);
    expect(resumen.enviados_smtp).toBe(1);
    expect(resumen.sin_email).toBe(1);
    expect(mailMock.enviarCorreoCorporativo).toHaveBeenCalledTimes(1);
  });

  it('debe despachar desprendibles de nómina por correo usando NominaContrato.empleado', async () => {
    const mailMock = {
      smtpConfigurado: vi.fn().mockReturnValue(false),
      enviarCorreoCorporativo: vi.fn().mockResolvedValue({
        enviado: true,
        modo: 'SIMULADO_SIN_SMTP',
        detalle: 'Simulado',
      }),
    };
    const nomService = new NominaService(
      {} as any,
      {} as any,
      {
        findOne: vi.fn().mockResolvedValue({
          id: 'per-1',
          empresa_id: 'emp-1',
          anio: 2026,
          mes: 12,
          numero_periodo: 1,
          frecuencia: 'MENSUAL',
          fecha_inicio: '2026-12-01',
          fecha_fin: '2026-12-30',
          estado: 'CAUSADA',
          detalles: [
            {
              id: 'det-1',
              dias_trabajados: 30,
              sueldo_basico_periodo: 2000000,
              auxilio_transporte_periodo: 200000,
              total_devengado: 2200000,
              total_deducido: 160000,
              neto_pagar: 2040000,
              contrato: {
                cargo: 'Analista Contable',
                empleado: { nombre_completo: 'Ana López', numero_identificacion: '1010', email: 'ana@empresa.co' },
              },
            },
          ],
        }),
      } as any,
      {} as any,
      {} as any,
      { findOne: vi.fn().mockResolvedValue({ id: 'emp-1', nit: '900100', razon_social: 'Mi Empresa SAS' }) } as any,
      {} as any,
      { registrarLog: vi.fn() } as any,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      mailMock as any,
    );

    const env = await nomService.enviarDesprendiblesPeriodo('emp-1', 'per-1');
    expect(env.total_procesados).toBe(1);
    expect(env.simulados_sin_smtp).toBe(1);
    expect(mailMock.enviarCorreoCorporativo).toHaveBeenCalledTimes(1);
  });
});
