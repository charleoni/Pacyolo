import { Injectable } from '@nestjs/common';
import { ConsultasJerarquicasService, NodoPucJerarquico } from './consultas-jerarquicas.service.js';

@Injectable()
export class EstadosFinancierosService {
  constructor(private readonly consultasService: ConsultasJerarquicasService) {}

  private sumarGrupos(nodos: NodoPucJerarquico[], prefijos: string[]): number {
    const nivel2 = nodos.filter((n) => n.nivel_profundidad === 2);
    const total = nivel2
      .filter((n) => prefijos.some((p) => n.codigo === p))
      .reduce((acc, n) => acc + n.saldo_final, 0);
    return Number(total.toFixed(2));
  }

  private sumarMovimientosPeriodoPorPrefijo(
    nodos: NodoPucJerarquico[],
    codigoGrupo: string,
  ): number {
    const nodo = nodos.find((n) => n.nivel_profundidad === 2 && n.codigo === codigoGrupo);
    if (!nodo) return 0;
    return Number((nodo.saldo_final - nodo.saldo_inicial).toFixed(2));
  }

  /**
   * 1. Estado de Situación Financiera (ESF) clasificado Corriente / No Corriente (NIC 1)
   */
  async estadoSituacionFinanciera(
    empresaId: string,
    fechaInicio: string,
    fechaCorte: string,
  ) {
    const nodos = await this.consultasService.consultarPucJerarquico(
      empresaId,
      fechaInicio,
      fechaCorte,
      4,
      false,
    );

    const activosCorrientes = nodos.filter(
      (n) =>
        n.nivel_profundidad >= 2 &&
        ['11', '12', '13', '14'].some((p) => n.codigo.startsWith(p)),
    );
    const activosNoCorrientes = nodos.filter(
      (n) =>
        n.nivel_profundidad >= 2 &&
        ['15', '16', '17', '18', '19'].some((p) => n.codigo.startsWith(p)),
    );

    const pasivosCorrientes = nodos.filter(
      (n) =>
        n.nivel_profundidad >= 2 &&
        ['21', '22', '23', '24', '25', '28'].some((p) => n.codigo.startsWith(p)),
    );
    const pasivosNoCorrientes = nodos.filter(
      (n) =>
        n.nivel_profundidad >= 2 &&
        ['26', '27', '29'].some((p) => n.codigo.startsWith(p)),
    );

    const patrimonioCuentas = nodos.filter(
      (n) => n.nivel_profundidad >= 2 && n.codigo.startsWith('3'),
    );

    const totalActivoCorriente = this.sumarGrupos(nodos, ['11', '12', '13', '14']);
    const totalActivoNoCorriente = this.sumarGrupos(nodos, ['15', '16', '17', '18', '19']);
    const totalActivo = Number((totalActivoCorriente + totalActivoNoCorriente).toFixed(2));

    const totalPasivoCorriente = this.sumarGrupos(nodos, ['21', '22', '23', '24', '25', '28']);
    const totalPasivoNoCorriente = this.sumarGrupos(nodos, ['26', '27', '29']);
    const totalPasivo = Number((totalPasivoCorriente + totalPasivoNoCorriente).toFixed(2));

    const totalPatrimonioCuentas = Number(
      nodos
        .filter((n) => n.nivel_profundidad === 1 && n.codigo === '3')
        .reduce((acc, n) => acc + n.saldo_final, 0)
        .toFixed(2),
    );

    // Resultado acumulado del período si las cuentas nominales (4, 5, 6, 7) aún están abiertas
    const ingresos = nodos.find((n) => n.nivel_profundidad === 1 && n.codigo === '4')?.saldo_final ?? 0;
    const gastos = nodos.find((n) => n.nivel_profundidad === 1 && n.codigo === '5')?.saldo_final ?? 0;
    const costosVentas = nodos.find((n) => n.nivel_profundidad === 1 && n.codigo === '6')?.saldo_final ?? 0;
    const costosProd = nodos.find((n) => n.nivel_profundidad === 1 && n.codigo === '7')?.saldo_final ?? 0;
    const resultadoPeriodoSinCerrar = Number((ingresos - gastos - costosVentas - costosProd).toFixed(2));

    const totalPatrimonio = Number((totalPatrimonioCuentas + resultadoPeriodoSinCerrar).toFixed(2));
    const totalPasivoYPatrimonio = Number((totalPasivo + totalPatrimonio).toFixed(2));

    return {
      estado_financiero: 'ESTADO_SITUACION_FINANCIERA',
      empresa_id: empresaId,
      fecha_corte: fechaCorte,
      activo: {
        corriente: activosCorrientes,
        total_corriente: totalActivoCorriente,
        no_corriente: activosNoCorrientes,
        total_no_corriente: totalActivoNoCorriente,
        total_activo: totalActivo,
      },
      pasivo: {
        corriente: pasivosCorrientes,
        total_corriente: totalPasivoCorriente,
        no_corriente: pasivosNoCorrientes,
        total_no_corriente: totalPasivoNoCorriente,
        total_pasivo: totalPasivo,
      },
      patrimonio: {
        cuentas: patrimonioCuentas,
        resultado_periodo_actual: resultadoPeriodoSinCerrar,
        total_patrimonio: totalPatrimonio,
      },
      ecuacion_patrimonial: {
        total_activo: totalActivo,
        total_pasivo_y_patrimonio: totalPasivoYPatrimonio,
        diferencia: Number((totalActivo - totalPasivoYPatrimonio).toFixed(2)),
      },
    };
  }

  /**
   * 2. Estado de Resultado Integral (ERI) bajo NIIF (NIC 1)
   */
  async estadoResultadoIntegral(
    empresaId: string,
    fechaInicio: string,
    fechaFin: string,
  ) {
    const nodos = await this.consultasService.consultarPucJerarquico(
      empresaId,
      fechaInicio,
      fechaFin,
      4,
      false,
    );

    const calcGrupo = (prefijos: string[]) =>
      Number(
        nodos
          .filter((n) => n.nivel_profundidad === 2 && prefijos.includes(n.codigo))
          .reduce((acc, n) => acc + (n.saldo_final - n.saldo_inicial), 0)
          .toFixed(2),
      );

    const ingresosOperacionales = calcGrupo(['41']);
    const costosVentas = Number(
      (calcGrupo(['61', '62']) + calcGrupo(['71', '72', '73', '74'])).toFixed(2),
    );
    const utilidadBruta = Number((ingresosOperacionales - costosVentas).toFixed(2));

    const gastosAdministracion = calcGrupo(['51']);
    const gastosVentas = calcGrupo(['52']);
    const utilidadOperacional = Number(
      (utilidadBruta - gastosAdministracion - gastosVentas).toFixed(2),
    );

    const otrosIngresos = calcGrupo(['42']);
    const otrosGastos = calcGrupo(['53']);
    const utilidadAntesImpuestos = Number(
      (utilidadOperacional + otrosIngresos - otrosGastos).toFixed(2),
    );

    const impuestoRenta = calcGrupo(['54']);
    const utilidadNeta = Number((utilidadAntesImpuestos - impuestoRenta).toFixed(2));

    const otroResultadoIntegral = calcGrupo(['38']);
    const resultadoIntegralTotal = Number((utilidadNeta + otroResultadoIntegral).toFixed(2));

    return {
      estado_financiero: 'ESTADO_RESULTADO_INTEGRAL',
      empresa_id: empresaId,
      fecha_inicio: fechaInicio,
      fecha_fin: fechaFin,
      secciones: {
        ingresos_operacionales: ingresosOperacionales,
        costos_ventas_y_produccion: costosVentas,
        utilidad_bruta: utilidadBruta,
        gastos_administracion: gastosAdministracion,
        gastos_ventas: gastosVentas,
        utilidad_operacional: utilidadOperacional,
        otros_ingresos_no_operacionales: otrosIngresos,
        otros_gastos_financieros: otrosGastos,
        utilidad_antes_impuestos: utilidadAntesImpuestos,
        impuesto_renta_corriente: impuestoRenta,
        utilidad_neta_periodo: utilidadNeta,
        otro_resultado_integral_ori: otroResultadoIntegral,
        resultado_integral_total: resultadoIntegralTotal,
      },
      detalle_cuentas: nodos.filter((n) =>
        ['4', '5', '6', '7'].some((c) => n.codigo.startsWith(c)),
      ),
    };
  }

  /**
   * 3. Estado de Cambios en el Patrimonio (ECP) (NIC 1)
   */
  async estadoCambiosPatrimonio(
    empresaId: string,
    fechaInicio: string,
    fechaFin: string,
  ) {
    const nodos = await this.consultasService.consultarPucJerarquico(
      empresaId,
      fechaInicio,
      fechaFin,
      3,
      false,
    );

    const rubrosPatrimonio = nodos
      .filter((n) => n.nivel_profundidad === 2 && n.codigo.startsWith('3'))
      .map((n) => ({
        codigo: n.codigo,
        concepto: n.nombre,
        saldo_inicial: n.saldo_inicial,
        aumentos_creditos: n.creditos_periodo,
        disminuciones_debitos: n.debitos_periodo,
        variacion_neta: Number((n.saldo_final - n.saldo_inicial).toFixed(2)),
        saldo_final: n.saldo_final,
      }));

    const eri = await this.estadoResultadoIntegral(empresaId, fechaInicio, fechaFin);

    const totalSaldoInicial = Number(
      rubrosPatrimonio.reduce((a, r) => a + r.saldo_inicial, 0).toFixed(2),
    );
    const totalSaldoFinalCuentas = Number(
      rubrosPatrimonio.reduce((a, r) => a + r.saldo_final, 0).toFixed(2),
    );

    return {
      estado_financiero: 'ESTADO_CAMBIOS_PATRIMONIO',
      empresa_id: empresaId,
      fecha_inicio: fechaInicio,
      fecha_fin: fechaFin,
      rubros: rubrosPatrimonio,
      resultado_neto_periodo: eri.secciones.utilidad_neta_periodo,
      totales: {
        patrimonio_inicial: totalSaldoInicial,
        patrimonio_final_registrado: totalSaldoFinalCuentas,
        patrimonio_final_con_resultado: Number(
          (totalSaldoFinalCuentas + eri.secciones.utilidad_neta_periodo).toFixed(2),
        ),
      },
    };
  }

  /**
   * 4. Estado de Flujos de Efectivo (NIC 7 — Método Indirecto y Método Directo)
   */
  async estadoFlujosEfectivo(
    empresaId: string,
    fechaInicio: string,
    fechaFin: string,
  ) {
    const nodos = await this.consultasService.consultarPucJerarquico(
      empresaId,
      fechaInicio,
      fechaFin,
      4,
      false,
    );
    const eri = await this.estadoResultadoIntegral(empresaId, fechaInicio, fechaFin);

    const disponible = nodos.find((n) => n.nivel_profundidad === 2 && n.codigo === '11');
    const efectivoInicial = disponible?.saldo_inicial ?? 0;
    const efectivoFinal = disponible?.saldo_final ?? 0;
    const variacionNetaEfectivo = Number((efectivoFinal - efectivoInicial).toFixed(2));

    // Método Indirecto: Utilidad + Partidas no monetarias - Aumentos Activo Operativo + Aumentos Pasivo Operativo
    const depreciaciones = Number(
      nodos
        .filter(
          (n) =>
            n.nivel_profundidad === 3 && (n.codigo === '5160' || n.codigo === '5260'),
        )
        .reduce((a, n) => a + (n.saldo_final - n.saldo_inicial), 0)
        .toFixed(2),
    );

    const varCxC = -this.sumarMovimientosPeriodoPorPrefijo(nodos, '13');
    const varInventarios = -this.sumarMovimientosPeriodoPorPrefijo(nodos, '14');
    const varProveedores = this.sumarMovimientosPeriodoPorPrefijo(nodos, '22');
    const varCxPOtras = this.sumarMovimientosPeriodoPorPrefijo(nodos, '23');
    const varImpuestos = this.sumarMovimientosPeriodoPorPrefijo(nodos, '24');
    const varLaborales = this.sumarMovimientosPeriodoPorPrefijo(nodos, '25');

    const flujoOperacionIndirecto = Number(
      (
        eri.secciones.utilidad_neta_periodo +
        depreciaciones +
        varCxC +
        varInventarios +
        varProveedores +
        varCxPOtras +
        varImpuestos +
        varLaborales
      ).toFixed(2),
    );

    // Actividades de Inversión (grupos 12, 15, 16)
    const flujoInversion = Number(
      (
        -this.sumarMovimientosPeriodoPorPrefijo(nodos, '12') -
        this.sumarMovimientosPeriodoPorPrefijo(nodos, '15') -
        this.sumarMovimientosPeriodoPorPrefijo(nodos, '16')
      ).toFixed(2),
    );

    // Actividades de Financiación (grupos 21, 29, 31, 32, 33)
    const flujoFinanciacion = Number(
      (
        this.sumarMovimientosPeriodoPorPrefijo(nodos, '21') +
        this.sumarMovimientosPeriodoPorPrefijo(nodos, '29') +
        this.sumarMovimientosPeriodoPorPrefijo(nodos, '31') +
        this.sumarMovimientosPeriodoPorPrefijo(nodos, '32') +
        this.sumarMovimientosPeriodoPorPrefijo(nodos, '33')
      ).toFixed(2),
    );

    // Método Directo (aproximación analítica por entradas y salidas operativas)
    const recaudosClientes = Number(
      (eri.secciones.ingresos_operacionales + varCxC).toFixed(2),
    );
    const pagosProveedoresYOperacion = Number(
      (
        -eri.secciones.costos_ventas_y_produccion -
        eri.secciones.gastos_administracion -
        eri.secciones.gastos_ventas +
        depreciaciones +
        varInventarios +
        varProveedores +
        varCxPOtras +
        varLaborales
      ).toFixed(2),
    );
    const pagosImpuestos = Number((-eri.secciones.impuesto_renta_corriente + varImpuestos).toFixed(2));

    return {
      estado_financiero: 'ESTADO_FLUJOS_EFECTIVO_NIC7',
      empresa_id: empresaId,
      fecha_inicio: fechaInicio,
      fecha_fin: fechaFin,
      resumen_efectivo: {
        efectivo_inicial: efectivoInicial,
        efectivo_final: efectivoFinal,
        variacion_neta_efectivo: variacionNetaEfectivo,
      },
      metodo_indirecto: {
        utilidad_neta: eri.secciones.utilidad_neta_periodo,
        ajustes_no_monetarios: { depreciaciones_y_amortizaciones: depreciaciones },
        variaciones_capital_trabajo: {
          cuentas_por_cobrar: varCxC,
          inventarios: varInventarios,
          proveedores: varProveedores,
          cuentas_por_pagar: varCxPOtras,
          impuestos_por_pagar: varImpuestos,
          obligaciones_laborales: varLaborales,
        },
        flujo_neto_operacion: flujoOperacionIndirecto,
        flujo_neto_inversion: flujoInversion,
        flujo_neto_financiacion: flujoFinanciacion,
        flujo_neto_calculado: Number(
          (flujoOperacionIndirecto + flujoInversion + flujoFinanciacion).toFixed(2),
        ),
      },
      metodo_directo: {
        recaudos_clientes_y_operacion: recaudosClientes,
        pagos_proveedores_y_gastos: pagosProveedoresYOperacion,
        pagos_impuestos: pagosImpuestos,
        flujo_neto_operacion: Number(
          (recaudosClientes + pagosProveedoresYOperacion + pagosImpuestos).toFixed(2),
        ),
        flujo_neto_inversion: flujoInversion,
        flujo_neto_financiacion: flujoFinanciacion,
      },
    };
  }

  /**
   * 5. Notas y Revelaciones a los Estados Financieros (NIC 1)
   */
  async notasRevelaciones(
    empresaId: string,
    fechaInicio: string,
    fechaFin: string,
  ) {
    const nodos = await this.consultasService.consultarPucJerarquico(
      empresaId,
      fechaInicio,
      fechaFin,
      4,
      false,
    );

    const extraerSubcuentas = (prefijo: string) =>
      nodos.filter((n) => n.nivel_profundidad >= 3 && n.codigo.startsWith(prefijo));

    return {
      estado_financiero: 'NOTAS_REVELACIONES_NIIF',
      empresa_id: empresaId,
      fecha_inicio: fechaInicio,
      fecha_fin: fechaFin,
      politicas_contables_principales: [
        {
          nota: 'Nota 1 — Entidad y Marco Normativo',
          detalle:
            'Estados financieros preparados bajo Normas Internacionales de Información Financiera (NIIF / DUR 2420 de Colombia), en moneda funcional Peso Colombiano (COP) y base contable de acumulación (devengo).',
        },
        {
          nota: 'Nota 2 — Efectivo y Equivalentes (NIC 7)',
          detalle:
            'Incluye saldos en caja general, cajas menores de fondo fijo y depósitos en entidades financieras conciliados mensualmente.',
        },
        {
          nota: 'Nota 3 — Inventarios y Costo de Ventas (NIC 2)',
          detalle:
            'Valuados bajo el método de costo promedio ponderado móvil en tiempo real por bodega.',
        },
        {
          nota: 'Nota 4 — Ingresos de Actividades Ordinarias (NIIF 15)',
          detalle:
            'Reconocidos en el momento de transferencia del control de bienes o prestación del servicio, netos de devoluciones (4175) e impuestos indirectos.',
        },
      ],
      revelaciones_analiticas: {
        nota_efectivo_disponible_11: extraerSubcuentas('11'),
        nota_deudores_cxc_13: extraerSubcuentas('13'),
        nota_inventarios_14: extraerSubcuentas('14'),
        nota_proveedores_cxp_22_23: [
          ...extraerSubcuentas('22'),
          ...extraerSubcuentas('23'),
        ],
        nota_impuestos_gravamenes_24: extraerSubcuentas('24'),
      },
    };
  }
}
