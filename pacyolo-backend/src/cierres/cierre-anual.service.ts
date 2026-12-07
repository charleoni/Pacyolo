import { Injectable, BadRequestException, Inject, forwardRef } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between, Like } from 'typeorm';
import {
  CierreEjercicio,
  EstadoCierreEjercicio,
  TipoResultadoEjercicio,
} from './entities/cierre-ejercicio.entity.js';
import { PeriodoContable, EstadoPeriodo } from './entities/periodo-contable.entity.js';
import {
  Asiento,
  EstadoAsiento,
  TipoComprobante,
} from '../asientos/entities/asiento.entity.js';
import { PucCuenta } from '../puc/entities/puc.entity.js';
import { AsientosService } from '../asientos/asientos.service.js';
import { AuditoriaService } from '../auditoria/auditoria.service.js';
import { PeriodosService } from './periodos.service.js';
import { EjecutarCierreAnualDto } from './dto/periodo-contable.dto.js';

export interface LineaCierrePropuesta {
  cuenta_id: string;
  cuenta_codigo: string;
  cuenta_nombre: string;
  tercero_id?: string | null;
  debito: number;
  credito: number;
  glosa_detalle: string;
}

@Injectable()
export class CierreAnualService {
  constructor(
    @InjectRepository(CierreEjercicio)
    private readonly cierreRepo: Repository<CierreEjercicio>,
    @InjectRepository(PeriodoContable)
    private readonly periodoRepo: Repository<PeriodoContable>,
    @InjectRepository(Asiento)
    private readonly asientoRepo: Repository<Asiento>,
    @InjectRepository(PucCuenta)
    private readonly pucRepo: Repository<PucCuenta>,
    @Inject(forwardRef(() => AsientosService))
    private readonly asientosService: AsientosService,
    private readonly periodosService: PeriodosService,
    private readonly auditoriaService: AuditoriaService,
  ) {}

  private async buscarCuentaAuxiliarPorPrefijo(
    empresaId: string,
    codigosExactos: string[],
    prefijoFallback: string,
  ): Promise<PucCuenta | null> {
    for (const codigo of codigosExactos) {
      const exacta = await this.pucRepo.findOne({
        where: { empresa_id: empresaId, codigo, permite_movimiento: true },
      });
      if (exacta) return exacta;
    }

    return await this.pucRepo.findOne({
      where: {
        empresa_id: empresaId,
        codigo: Like(`${prefijoFallback}%`),
        permite_movimiento: true,
      },
      order: { codigo: 'ASC' },
    });
  }

  /**
   * Lista los cierres anuales registrados para la empresa
   */
  async listarCierres(empresaId: string): Promise<CierreEjercicio[]> {
    return await this.cierreRepo.find({
      where: { empresa_id: empresaId },
      order: { anio: 'DESC' },
    });
  }

  /**
   * Calcula y previsualiza el comprobante CIE de cierre anual NIIF al 31 de diciembre
   */
  async previsualizarCierreAnual(empresaId: string, anio: number) {
    const cierreExistente = await this.cierreRepo.findOne({
      where: {
        empresa_id: empresaId,
        anio,
        estado: EstadoCierreEjercicio.EJECUTADO,
      },
    });

    const asientos = await this.asientoRepo.find({
      where: {
        empresa_id: empresaId,
        estado: EstadoAsiento.CONTABILIZADO,
        fecha_contable: Between(new Date(`${anio}-01-01`), new Date(`${anio}-12-31`)),
      },
      relations: { lineas: { cuenta: true } },
    });

    // Agrupar saldos de cuentas nominales (Clases 4, 5, 6, 7; excluyendo 5905)
    const saldosMap = new Map<
      string,
      { cuenta: PucCuenta; tercero_id: string | null; debito: number; credito: number }
    >();

    for (const asiento of asientos) {
      if (asiento.tipo_comprobante === TipoComprobante.CIE) continue;
      if (asiento.origen_documento_tipo === 'REVERSION_NIIF') continue;

      for (const linea of asiento.lineas || []) {
        const cuenta = linea.cuenta;
        if (!cuenta) continue;
        const cod = cuenta.codigo || '';
        const esNominal =
          (cod.startsWith('4') || cod.startsWith('5') || cod.startsWith('6') || cod.startsWith('7')) &&
          !cod.startsWith('5905');

        if (!esNominal) continue;

        const terceroKey = cuenta.exige_tercero ? linea.tercero_id || 'SIN_TERCERO' : 'GLOBAL';
        const key = `${cuenta.id}::${terceroKey}`;

        const actual = saldosMap.get(key) ?? {
          cuenta,
          tercero_id: cuenta.exige_tercero ? linea.tercero_id : null,
          debito: 0,
          credito: 0,
        };
        actual.debito += Number(linea.debito || 0);
        actual.credito += Number(linea.credito || 0);
        saldosMap.set(key, actual);
      }
    }

    let totalIngresos = 0;
    let totalGastosCostos = 0;
    const lineasPropuestas: LineaCierrePropuesta[] = [];

    for (const item of saldosMap.values()) {
      const saldoNeto = Number((item.credito - item.debito).toFixed(2)); // >0 saldo acreedor, <0 saldo deudor
      if (Math.abs(saldoNeto) < 0.01) continue;

      const cod = item.cuenta.codigo;
      if (cod.startsWith('4')) {
        totalIngresos += saldoNeto;
      } else {
        totalGastosCostos += -saldoNeto;
      }

      // Para cancelar la cuenta a 0: si tiene saldo acreedor (>0), se debita; si deudor (<0), se acredita
      lineasPropuestas.push({
        cuenta_id: item.cuenta.id,
        cuenta_codigo: item.cuenta.codigo,
        cuenta_nombre: item.cuenta.nombre,
        tercero_id: item.tercero_id,
        debito: saldoNeto > 0 ? saldoNeto : 0,
        credito: saldoNeto < 0 ? Math.abs(saldoNeto) : 0,
        glosa_detalle: `Cancelación saldo nominal ${item.cuenta.codigo} cierre ejercicio ${anio}`,
      });
    }

    totalIngresos = Number(totalIngresos.toFixed(2));
    totalGastosCostos = Number(totalGastosCostos.toFixed(2));
    const resultadoEjercicio = Number((totalIngresos - totalGastosCostos).toFixed(2));

    let tipoResultado = TipoResultadoEjercicio.EQUILIBRIO;
    if (resultadoEjercicio > 0.01) tipoResultado = TipoResultadoEjercicio.UTILIDAD;
    else if (resultadoEjercicio < -0.01) tipoResultado = TipoResultadoEjercicio.PERDIDA;

    const cuentasFaltantes: string[] = [];
    const cuentaPuente = await this.buscarCuentaAuxiliarPorPrefijo(
      empresaId,
      ['590505', '5905'],
      '5905',
    );
    if (!cuentaPuente) {
      cuentasFaltantes.push('590505 (Ganancias y Pérdidas)');
    }

    let cuentaPatrimonio: PucCuenta | null = null;
    if (tipoResultado === TipoResultadoEjercicio.UTILIDAD) {
      cuentaPatrimonio = await this.buscarCuentaAuxiliarPorPrefijo(
        empresaId,
        ['360505', '3605'],
        '3605',
      );
      if (!cuentaPatrimonio) cuentasFaltantes.push('360505 (Utilidad del Ejercicio)');
    } else if (tipoResultado === TipoResultadoEjercicio.PERDIDA) {
      cuentaPatrimonio = await this.buscarCuentaAuxiliarPorPrefijo(
        empresaId,
        ['361005', '3610'],
        '3610',
      );
      if (!cuentaPatrimonio) cuentasFaltantes.push('361005 (Pérdida del Ejercicio)');
    }

    if (Math.abs(resultadoEjercicio) >= 0.01 && cuentaPuente && cuentaPatrimonio) {
      const monto = Math.abs(resultadoEjercicio);
      if (tipoResultado === TipoResultadoEjercicio.UTILIDAD) {
        // 1. Cierre en puente 590505 (Crédito por la utilidad acumulada al cancelar ingresos>gastos)
        lineasPropuestas.push({
          cuenta_id: cuentaPuente.id,
          cuenta_codigo: cuentaPuente.codigo,
          cuenta_nombre: cuentaPuente.nombre,
          debito: 0,
          credito: monto,
          glosa_detalle: `Resumen de Ganancias y Pérdidas ejercicio ${anio}`,
        });
        // 2. Traslado desde 590505 (Débito) a 360505 Utilidad del Ejercicio (Crédito)
        lineasPropuestas.push({
          cuenta_id: cuentaPuente.id,
          cuenta_codigo: cuentaPuente.codigo,
          cuenta_nombre: cuentaPuente.nombre,
          debito: monto,
          credito: 0,
          glosa_detalle: `Traslado utilidad del ejercicio ${anio} a Patrimonio`,
        });
        lineasPropuestas.push({
          cuenta_id: cuentaPatrimonio.id,
          cuenta_codigo: cuentaPatrimonio.codigo,
          cuenta_nombre: cuentaPatrimonio.nombre,
          debito: 0,
          credito: monto,
          glosa_detalle: `Utilidad del ejercicio fiscal ${anio}`,
        });
      } else {
        // Pérdida: 590505 recibe débito por exceso de gastos, luego se acredita contra 361005 (Débito)
        lineasPropuestas.push({
          cuenta_id: cuentaPuente.id,
          cuenta_codigo: cuentaPuente.codigo,
          cuenta_nombre: cuentaPuente.nombre,
          debito: monto,
          credito: 0,
          glosa_detalle: `Resumen de Ganancias y Pérdidas ejercicio ${anio}`,
        });
        lineasPropuestas.push({
          cuenta_id: cuentaPuente.id,
          cuenta_codigo: cuentaPuente.codigo,
          cuenta_nombre: cuentaPuente.nombre,
          debito: 0,
          credito: monto,
          glosa_detalle: `Traslado pérdida del ejercicio ${anio} a Patrimonio`,
        });
        lineasPropuestas.push({
          cuenta_id: cuentaPatrimonio.id,
          cuenta_codigo: cuentaPatrimonio.codigo,
          cuenta_nombre: cuentaPatrimonio.nombre,
          debito: monto,
          credito: 0,
          glosa_detalle: `Pérdida del ejercicio fiscal ${anio}`,
        });
      }
    }

    return {
      empresa_id: empresaId,
      anio,
      ya_cerrado: !!cierreExistente,
      cierre_existente: cierreExistente,
      total_ingresos: totalIngresos,
      total_gastos_costos: totalGastosCostos,
      resultado_ejercicio: resultadoEjercicio,
      tipo_resultado: tipoResultado,
      cuentas_requeridas_ok: cuentasFaltantes.length === 0,
      cuentas_faltantes: cuentasFaltantes,
      lineas_propuestas: lineasPropuestas,
    };
  }

  /**
   * Ejecuta de manera atómica el Cierre Anual NIIF generando el Comprobante CIE y sellando el año.
   */
  async ejecutarCierreAnual(dto: EjecutarCierreAnualDto, usuario?: any) {
    const preview = await this.previsualizarCierreAnual(dto.empresa_id, dto.anio);

    if (preview.ya_cerrado) {
      throw new BadRequestException(
        `El ejercicio fiscal ${dto.anio} ya fue cerrado anteriormente.`,
      );
    }

    if (!preview.cuentas_requeridas_ok) {
      throw new BadRequestException(
        `Faltan cuentas auxiliares obligatorias en el PUC para ejecutar el cierre: ${preview.cuentas_faltantes.join(', ')}`,
      );
    }

    if (preview.lineas_propuestas.length === 0) {
      throw new BadRequestException(
        `No existen movimientos en cuentas de resultado (clases 4, 5, 6, 7) para el año ${dto.anio}.`,
      );
    }

    const asientoCierre = await this.asientosService.create({
      empresa_id: dto.empresa_id,
      tipo_comprobante: TipoComprobante.CIE,
      fecha_contable: `${dto.anio}-12-31`,
      glosa_general: `Cierre Contable Anual NIIF Ejercicio ${dto.anio} (${preview.tipo_resultado})`,
      origen_sistema: 'CIERRE_ANUAL',
      origen_documento_tipo: 'CIERRE_EJERCICIO',
      origen_documento_id: `${dto.empresa_id}-${dto.anio}`,
      created_by: usuario?.id || usuario?.sub,
      lineas: preview.lineas_propuestas.map((l) => ({
        cuenta_id: l.cuenta_id,
        tercero_id: l.tercero_id || undefined,
        debito: l.debito,
        credito: l.credito,
        glosa_detalle: l.glosa_detalle,
        documento_referencia: `CIE-${dto.anio}`,
      })),
    });

    const cierre = this.cierreRepo.create({
      empresa_id: dto.empresa_id,
      anio: dto.anio,
      asiento_cierre_id: asientoCierre.id,
      total_ingresos: preview.total_ingresos,
      total_gastos_costos: preview.total_gastos_costos,
      resultado_ejercicio: preview.resultado_ejercicio,
      tipo_resultado: preview.tipo_resultado,
      estado: EstadoCierreEjercicio.EJECUTADO,
      ejecutado_por: usuario?.id || usuario?.sub || null,
      ejecutado_at: new Date(),
      observaciones: dto.observaciones || `Comprobante ${asientoCierre.numero_comprobante}`,
    });

    const guardado = await this.cierreRepo.save(cierre);

    // Sellar los 12 meses del año cerrado si alguno seguía ABIERTO
    for (let mes = 1; mes <= 12; mes++) {
      const existente = await this.periodoRepo.findOne({
        where: { empresa_id: dto.empresa_id, anio: dto.anio, mes },
      });
      if (!existente || existente.estado === EstadoPeriodo.ABIERTO) {
        await this.periodosService.cambiarEstadoPeriodo(
          {
            empresa_id: dto.empresa_id,
            anio: dto.anio,
            mes,
            estado: EstadoPeriodo.CERRADO_MENSUAL,
            motivo: `Sellado automáticamente por Cierre Anual ${dto.anio} (${asientoCierre.numero_comprobante})`,
          },
          usuario,
        );
      }
    }

    await this.auditoriaService.registrarLog({
      empresa_id: dto.empresa_id,
      usuario_id: usuario?.id || usuario?.sub || null,
      usuario_email: usuario?.email || 'sistema@pacyolo.com',
      metodo_http: 'POST',
      ruta: '/api/v1/cierres/anual/ejecutar',
      accion: 'CIERRE_ANUAL_NIIF',
      modulo: 'CIERRES',
      entidad_id: guardado.id,
      datos_nuevos: {
        anio: dto.anio,
        asiento_cierre_id: asientoCierre.id,
        numero_comprobante: asientoCierre.numero_comprobante,
        resultado_ejercicio: preview.resultado_ejercicio,
        tipo_resultado: preview.tipo_resultado,
      },
    });

    return {
      cierre: guardado,
      asiento: asientoCierre,
    };
  }
}
