import { Injectable, Optional } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { ConsultasJerarquicasService, NodoPucJerarquico } from './consultas-jerarquicas.service.js';

@Injectable()
export class EstadosFinancierosService {
  constructor(
    private readonly consultasService: ConsultasJerarquicasService,
    @Optional() private readonly dataSource?: DataSource,
  ) {}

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
            n.nivel_profundidad === 3 &&
            ['5160', '5260', '5165', '5265', '5199', '5299'].includes(n.codigo),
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
    const varAnticiposDiferidos = this.sumarMovimientosPeriodoPorPrefijo(nodos, '28');

    const flujoOperacionIndirecto = Number(
      (
        eri.secciones.utilidad_neta_periodo +
        depreciaciones +
        varCxC +
        varInventarios +
        varProveedores +
        varCxPOtras +
        varImpuestos +
        varLaborales +
        varAnticiposDiferidos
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

    // Método Directo: lectura real de movimientos de efectivo (1105/1110) si existe DataSource, o analítico
    let recaudosClientes = Number((eri.secciones.ingresos_operacionales + varCxC).toFixed(2));
    let pagosProveedoresYOperacion = Number(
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
    let pagosImpuestos = Number((-eri.secciones.impuesto_renta_corriente + varImpuestos).toFixed(2));
    let origenMetodoDirecto: 'MOVIMIENTOS_EFECTIVO_REALES' | 'ANALITICO_BALANCE' = 'ANALITICO_BALANCE';

    if (this.dataSource) {
      try {
        const movsEfectivo: Array<{
          asiento_id: string;
          efecto_caja: string;
          contrapartida_codigo: string;
        }> = await this.dataSource.query(
          `SELECT a.id AS asiento_id,
                  (l.debito - l.credito) AS efecto_caja,
                  (
                    SELECT p2.codigo
                    FROM contabilidad.cont_asientos_lineas l2
                    INNER JOIN contabilidad.cont_puc_cuentas p2 ON p2.id = l2.cuenta_id
                    WHERE l2.asiento_id = a.id
                      AND p2.codigo NOT LIKE '1105%'
                      AND p2.codigo NOT LIKE '1110%'
                    ORDER BY ABS(l2.debito - l2.credito) DESC
                    LIMIT 1
                  ) AS contrapartida_codigo
           FROM contabilidad.cont_asientos_lineas l
           INNER JOIN contabilidad.cont_asientos a ON a.id = l.asiento_id
           INNER JOIN contabilidad.cont_puc_cuentas p ON p.id = l.cuenta_id
           WHERE a.empresa_id = $1
             AND a.estado = 'CONTABILIZADO'
             AND (a.origen_documento_tipo IS NULL OR a.origen_documento_tipo <> 'REVERSION_NIIF')
             AND (p.codigo LIKE '1105%' OR p.codigo LIKE '1110%')
             AND a.fecha_contable >= $2 AND a.fecha_contable <= $3`,
          [empresaId, fechaInicio, fechaFin],
        );

        if (movsEfectivo && movsEfectivo.length > 0) {
          let cobrosReales = 0;
          let pagosProvNomOp = 0;
          let pagosImpReales = 0;
          for (const m of movsEfectivo) {
            const val = Number(m.efecto_caja || 0);
            const cod = String(m.contrapartida_codigo || '');
            if (!cod) continue;
            if (cod.startsWith('12') || cod.startsWith('15') || cod.startsWith('16')) continue;
            if (cod.startsWith('21') || cod.startsWith('29') || cod.startsWith('31') || cod.startsWith('32') || cod.startsWith('33')) continue;
            if (cod.startsWith('24') || cod.startsWith('2365') || cod.startsWith('2367') || cod.startsWith('2368') || cod.startsWith('54')) {
              pagosImpReales += val;
            } else if (cod.startsWith('1305') || cod.startsWith('2805') || cod.startsWith('41') || cod.startsWith('42')) {
              cobrosReales += val;
            } else {
              pagosProvNomOp += val;
            }
          }
          recaudosClientes = Number(cobrosReales.toFixed(2));
          pagosProveedoresYOperacion = Number(pagosProvNomOp.toFixed(2));
          pagosImpuestos = Number(pagosImpReales.toFixed(2));
          origenMetodoDirecto = 'MOVIMIENTOS_EFECTIVO_REALES';
        }
      } catch {
        // Fallback analítico si hay error o mock sin SQL
      }
    }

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
          anticipos_y_otros_pasivos: varAnticiposDiferidos,
        },
        flujo_neto_operacion: flujoOperacionIndirecto,
        flujo_neto_inversion: flujoInversion,
        flujo_neto_financiacion: flujoFinanciacion,
        flujo_neto_calculado: Number(
          (flujoOperacionIndirecto + flujoInversion + flujoFinanciacion).toFixed(2),
        ),
      },
      metodo_directo: {
        origen: origenMetodoDirecto,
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

  /**
   * 6. Estados Financieros Comparativos (Actual vs Período Comparativo)
   */
  async estadosComparativos(
    empresaId: string,
    fechaIniActual: string,
    fechaFinActual: string,
    fechaIniComp: string,
    fechaFinComp: string,
  ) {
    const [esfAct, esfComp, eriAct, eriComp] = await Promise.all([
      this.estadoSituacionFinanciera(empresaId, fechaIniActual, fechaFinActual),
      this.estadoSituacionFinanciera(empresaId, fechaIniComp, fechaFinComp),
      this.estadoResultadoIntegral(empresaId, fechaIniActual, fechaFinActual),
      this.estadoResultadoIntegral(empresaId, fechaIniComp, fechaFinComp),
    ]);

    const filaComp = (rubro: string, actual: number, anterior: number) => {
      const variacion = Number((actual - anterior).toFixed(2));
      const pct = anterior !== 0 ? Number(((variacion / Math.abs(anterior)) * 100).toFixed(2)) : actual !== 0 ? 100 : 0;
      return { rubro, actual, anterior, variacion, variacion_pct: pct };
    };

    const filasEri = [
      filaComp('Ingresos Operacionales (41)', eriAct.secciones.ingresos_operacionales, eriComp.secciones.ingresos_operacionales),
      filaComp('Costos de Ventas y Producción (6/7)', eriAct.secciones.costos_ventas_y_produccion, eriComp.secciones.costos_ventas_y_produccion),
      filaComp('Utilidad Bruta', eriAct.secciones.utilidad_bruta, eriComp.secciones.utilidad_bruta),
      filaComp('Gastos de Administración (51)', eriAct.secciones.gastos_administracion, eriComp.secciones.gastos_administracion),
      filaComp('Gastos de Ventas (52)', eriAct.secciones.gastos_ventas, eriComp.secciones.gastos_ventas),
      filaComp('Utilidad Operacional', eriAct.secciones.utilidad_operacional, eriComp.secciones.utilidad_operacional),
      filaComp('Otros Ingresos (42)', eriAct.secciones.otros_ingresos_no_operacionales, eriComp.secciones.otros_ingresos_no_operacionales),
      filaComp('Gastos Financieros y Otros (53)', eriAct.secciones.otros_gastos_financieros, eriComp.secciones.otros_gastos_financieros),
      filaComp('Utilidad Neta del Período', eriAct.secciones.utilidad_neta_periodo, eriComp.secciones.utilidad_neta_periodo),
    ];

    const filasEsf = [
      filaComp('Activo Corriente', esfAct.activo.total_corriente, esfComp.activo.total_corriente),
      filaComp('Activo No Corriente', esfAct.activo.total_no_corriente, esfComp.activo.total_no_corriente),
      filaComp('TOTAL ACTIVO', esfAct.activo.total_activo, esfComp.activo.total_activo),
      filaComp('Pasivo Corriente', esfAct.pasivo.total_corriente, esfComp.pasivo.total_corriente),
      filaComp('Pasivo No Corriente', esfAct.pasivo.total_no_corriente, esfComp.pasivo.total_no_corriente),
      filaComp('TOTAL PASIVO', esfAct.pasivo.total_pasivo, esfComp.pasivo.total_pasivo),
      filaComp('TOTAL PATRIMONIO', esfAct.patrimonio.total_patrimonio, esfComp.patrimonio.total_patrimonio),
    ];

    return {
      periodo_actual: { inicio: fechaIniActual, fin: fechaFinActual },
      periodo_comparativo: { inicio: fechaIniComp, fin: fechaFinComp },
      eri_comparativo: filasEri,
      esf_comparativo: filasEsf,
    };
  }

  /**
   * 7. Estado de Resultados por Centro de Costos
   */
  async resultadosPorCentroCostos(empresaId: string, fechaInicio: string, fechaFin: string) {
    if (!this.dataSource) {
      return { fecha_inicio: fechaInicio, fecha_fin: fechaFin, centros: [] };
    }
    const rows: Array<{
      centro_costo_id: string | null;
      codigo_cc: string;
      nombre_cc: string;
      clase_puc: string;
      deb: string;
      cred: string;
    }> = await this.dataSource.query(
      `SELECT l.centro_costo_id,
              COALESCE(cc.codigo, 'SIN_CC') AS codigo_cc,
              COALESCE(cc.nombre, 'Sin Centro de Costos Asignado') AS nombre_cc,
              LEFT(p.codigo, 1) AS clase_puc,
              COALESCE(SUM(l.debito), 0) AS deb,
              COALESCE(SUM(l.credito), 0) AS cred
       FROM contabilidad.cont_asientos_lineas l
       INNER JOIN contabilidad.cont_asientos a ON a.id = l.asiento_id
       INNER JOIN contabilidad.cont_puc_cuentas p ON p.id = l.cuenta_id
       LEFT JOIN core.core_centros_costo cc ON cc.id = l.centro_costo_id
       WHERE a.empresa_id = $1
         AND a.estado = 'CONTABILIZADO'
         AND (a.origen_documento_tipo IS NULL OR a.origen_documento_tipo <> 'REVERSION_NIIF')
         AND a.fecha_contable >= $2 AND a.fecha_contable <= $3
         AND LEFT(p.codigo, 1) IN ('4', '5', '6', '7')
       GROUP BY l.centro_costo_id, cc.codigo, cc.nombre, LEFT(p.codigo, 1)`,
      [empresaId, fechaInicio, fechaFin],
    );

    const mapa = new Map<
      string,
      {
        centro_costo_id: string | null;
        codigo: string;
        nombre: string;
        ingresos: number;
        costos: number;
        gastos: number;
        resultado_neto: number;
        margen_pct: number;
      }
    >();

    for (const r of rows || []) {
      const k = r.centro_costo_id || 'SIN_CC';
      const acc = mapa.get(k) || {
        centro_costo_id: r.centro_costo_id,
        codigo: r.codigo_cc,
        nombre: r.nombre_cc,
        ingresos: 0,
        costos: 0,
        gastos: 0,
        resultado_neto: 0,
        margen_pct: 0,
      };
      const deb = Number(r.deb || 0);
      const cred = Number(r.cred || 0);
      if (r.clase_puc === '4') acc.ingresos += cred - deb;
      else if (r.clase_puc === '6' || r.clase_puc === '7') acc.costos += deb - cred;
      else if (r.clase_puc === '5') acc.gastos += deb - cred;
      mapa.set(k, acc);
    }

    const centros = Array.from(mapa.values()).map((c) => {
      c.ingresos = Number(c.ingresos.toFixed(2));
      c.costos = Number(c.costos.toFixed(2));
      c.gastos = Number(c.gastos.toFixed(2));
      c.resultado_neto = Number((c.ingresos - c.costos - c.gastos).toFixed(2));
      c.margen_pct = c.ingresos > 0 ? Number(((c.resultado_neto / c.ingresos) * 100).toFixed(2)) : 0;
      return c;
    });

    return { fecha_inicio: fechaInicio, fecha_fin: fechaFin, centros };
  }
}
