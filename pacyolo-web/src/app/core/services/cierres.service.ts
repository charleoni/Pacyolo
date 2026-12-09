import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { AuthService } from './auth.service';

import { environment } from '../../../environments/environment';

export type EstadoPeriodo = 'ABIERTO' | 'CERRADO_MENSUAL' | 'BLOQUEADO_AUDITORIA';

export interface PeriodoResumenItem {
  id: string | null;
  empresa_id: string;
  anio: number;
  mes: number;
  estado: EstadoPeriodo;
  cerrado_por?: string | null;
  cerrado_at?: string | null;
  motivo_cierre_reapertura?: string | null;
}

export interface PreCierreMensualResult {
  empresa_id: string;
  anio: number;
  mes: number;
  estado_actual: EstadoPeriodo;
  puede_cerrar: boolean;
  alertas: string[];
  advertencias: string[];
  checklist: {
    comprobantes_contabilizados: number;
    total_debitos: number;
    total_creditos: number;
    descuadre_total: number;
    asientos_en_borrador: number;
    borradores_integracion_pendientes: number;
    activos_elegibles_depreciacion: number;
    activos_pendientes_depreciacion: number;
    depreciacion_nic16_al_dia: boolean;
    bancos_activos: number;
    bancos_sin_conciliar: number;
    conciliacion_bancaria_al_dia: boolean;
    ajuste_nic21_realizado: boolean;
    bancos_moneda_extranjera: number;
    meses_anteriores_abiertos: number[];
    orden_secuencial_ok: boolean;
    cierre_anual_ejecutado: boolean;
  };
  resumen_resultados_mes: {
    ingresos: number;
    gastos_costos: number;
    resultado_neto: number;
  };
}

export interface PartidaMonedaExtranjeraPayload {
  cuenta_id: string;
  tercero_id?: string;
  saldo_moneda_extranjera: number;
  descripcion?: string;
}

export interface DiferenciaCambioPayload {
  anio: number;
  mes: number;
  fecha_ajuste: string;
  moneda: string;
  trm_cierre: number;
  partidas: PartidaMonedaExtranjeraPayload[];
}

export interface CierreEjercicioItem {
  id: string;
  empresa_id: string;
  anio: number;
  asiento_cierre_id?: string | null;
  total_ingresos: number;
  total_gastos_costos: number;
  resultado_ejercicio: number;
  tipo_resultado: 'UTILIDAD' | 'PERDIDA' | 'EQUILIBRIO';
  estado: string;
  ejecutado_at: string;
  observaciones?: string | null;
}

@Injectable({ providedIn: 'root' })
export class CierresService {
  private readonly http = inject(HttpClient);
  private readonly authService = inject(AuthService);
  private readonly apiUrl = environment.apiUrl;

  private getEmpresaId(): string {
    return this.authService.empresaActiva()?.empresa_id || '';
  }

  // ==========================================
  // PERÍODOS CONTABLES & PRE-CIERRE MENSUAL
  // ==========================================

  listarPeriodos(anio: number): Observable<PeriodoResumenItem[]> {
    const params = new HttpParams()
      .set('empresa_id', this.getEmpresaId())
      .set('anio', String(anio));
    return this.http.get<PeriodoResumenItem[]>(`${this.apiUrl}/periodos`, { params });
  }

  preCierreMensual(anio: number, mes: number): Observable<PreCierreMensualResult> {
    const params = new HttpParams()
      .set('empresa_id', this.getEmpresaId())
      .set('anio', String(anio))
      .set('mes', String(mes));
    return this.http.get<PreCierreMensualResult>(`${this.apiUrl}/periodos/pre-cierre-mensual`, {
      params,
    });
  }

  cerrarMensual(anio: number, mes: number, motivo?: string): Observable<any> {
    return this.http.post(`${this.apiUrl}/periodos/cerrar-mensual`, {
      empresa_id: this.getEmpresaId(),
      anio,
      mes,
      motivo,
    });
  }

  cambiarEstadoPeriodo(
    anio: number,
    mes: number,
    estado: EstadoPeriodo,
    motivo?: string,
  ): Observable<any> {
    return this.http.post(`${this.apiUrl}/periodos/estado`, {
      empresa_id: this.getEmpresaId(),
      anio,
      mes,
      estado,
      motivo,
    });
  }

  // ==========================================
  // CIERRE ANUAL NIIF (CIE)
  // ==========================================

  listarCierresAnuales(): Observable<CierreEjercicioItem[]> {
    const params = new HttpParams().set('empresa_id', this.getEmpresaId());
    return this.http.get<CierreEjercicioItem[]>(`${this.apiUrl}/cierres/anual`, { params });
  }

  previsualizarCierreAnual(anio: number): Observable<any> {
    const params = new HttpParams()
      .set('empresa_id', this.getEmpresaId())
      .set('anio', String(anio));
    return this.http.get<any>(`${this.apiUrl}/cierres/anual/previsualizar`, { params });
  }

  ejecutarCierreAnual(anio: number, observaciones?: string): Observable<any> {
    return this.http.post(`${this.apiUrl}/cierres/anual/ejecutar`, {
      empresa_id: this.getEmpresaId(),
      anio,
      observaciones,
    });
  }

  // ==========================================
  // PUC JERÁRQUICO (NIVELES 1 A 5) & LIBROS OFICIALES
  // ==========================================

  consultarPucJerarquico(
    fechaInicio: string,
    fechaFin: string,
    nivelMax: number,
    incluirCero = false,
  ): Observable<any[]> {
    const params = new HttpParams()
      .set('empresa_id', this.getEmpresaId())
      .set('fecha_inicio', fechaInicio)
      .set('fecha_fin', fechaFin)
      .set('nivel_max', String(nivelMax))
      .set('incluir_cero', String(incluirCero));
    return this.http.get<any[]>(`${this.apiUrl}/cierres/puc-jerarquico`, { params });
  }

  drillDownTerceros(cuentaId: string, fechaInicio: string, fechaFin: string): Observable<any> {
    const params = new HttpParams()
      .set('empresa_id', this.getEmpresaId())
      .set('fecha_inicio', fechaInicio)
      .set('fecha_fin', fechaFin);
    return this.http.get<any>(`${this.apiUrl}/cierres/puc-jerarquico/${cuentaId}/terceros`, {
      params,
    });
  }

  balancePorTerceros(fechaInicio: string, fechaFin: string, prefijoPuc?: string): Observable<any> {
    let params = new HttpParams()
      .set('empresa_id', this.getEmpresaId())
      .set('fecha_inicio', fechaInicio)
      .set('fecha_fin', fechaFin);
    if (prefijoPuc?.trim()) params = params.set('prefijo_puc', prefijoPuc.trim());
    return this.http.get<any>(`${this.apiUrl}/cierres/puc-jerarquico/balance-terceros`, { params });
  }

  libroMayorYBalances(anio: number, mes: number, nivelMax = 3): Observable<any> {
    const params = new HttpParams()
      .set('empresa_id', this.getEmpresaId())
      .set('anio', String(anio))
      .set('mes', String(mes))
      .set('nivel_max', String(nivelMax));
    return this.http.get<any>(`${this.apiUrl}/cierres/libros-oficiales/mayor-balances`, { params });
  }

  libroDiarioColumnario(anio: number, mes: number): Observable<any> {
    const params = new HttpParams()
      .set('empresa_id', this.getEmpresaId())
      .set('anio', String(anio))
      .set('mes', String(mes));
    return this.http.get<any>(`${this.apiUrl}/cierres/libros-oficiales/diario-columnario`, {
      params,
    });
  }

  libroAuxiliarIntegral(
    cuentaId: string,
    fechaInicio: string,
    fechaFin: string,
  ): Observable<any> {
    const params = new HttpParams()
      .set('empresa_id', this.getEmpresaId())
      .set('cuenta_id', cuentaId)
      .set('fecha_inicio', fechaInicio)
      .set('fecha_fin', fechaFin);
    return this.http.get<any>(`${this.apiUrl}/cierres/libros-oficiales/auxiliar-integral`, {
      params,
    });
  }

  libroInventariosYBalances(anio: number): Observable<any> {
    const params = new HttpParams()
      .set('empresa_id', this.getEmpresaId())
      .set('anio', String(anio));
    return this.http.get<any>(`${this.apiUrl}/cierres/libros-oficiales/inventarios-balances`, {
      params,
    });
  }

  // ==========================================
  // LOS 5 ESTADOS FINANCIEROS NIIF
  // ==========================================

  estadoSituacionFinanciera(fechaInicio: string, fechaCorte: string): Observable<any> {
    const params = new HttpParams()
      .set('empresa_id', this.getEmpresaId())
      .set('fecha_inicio', fechaInicio)
      .set('fecha_corte', fechaCorte);
    return this.http.get<any>(`${this.apiUrl}/cierres/estados-financieros/situacion-financiera`, {
      params,
    });
  }

  estadoResultadoIntegral(fechaInicio: string, fechaFin: string): Observable<any> {
    const params = new HttpParams()
      .set('empresa_id', this.getEmpresaId())
      .set('fecha_inicio', fechaInicio)
      .set('fecha_fin', fechaFin);
    return this.http.get<any>(`${this.apiUrl}/cierres/estados-financieros/resultado-integral`, {
      params,
    });
  }

  estadoCambiosPatrimonio(fechaInicio: string, fechaFin: string): Observable<any> {
    const params = new HttpParams()
      .set('empresa_id', this.getEmpresaId())
      .set('fecha_inicio', fechaInicio)
      .set('fecha_fin', fechaFin);
    return this.http.get<any>(`${this.apiUrl}/cierres/estados-financieros/cambios-patrimonio`, {
      params,
    });
  }

  estadoFlujosEfectivo(fechaInicio: string, fechaFin: string): Observable<any> {
    const params = new HttpParams()
      .set('empresa_id', this.getEmpresaId())
      .set('fecha_inicio', fechaInicio)
      .set('fecha_fin', fechaFin);
    return this.http.get<any>(`${this.apiUrl}/cierres/estados-financieros/flujos-efectivo`, {
      params,
    });
  }

  notasRevelaciones(fechaInicio: string, fechaFin: string): Observable<any> {
    const params = new HttpParams()
      .set('empresa_id', this.getEmpresaId())
      .set('fecha_inicio', fechaInicio)
      .set('fecha_fin', fechaFin);
    return this.http.get<any>(`${this.apiUrl}/cierres/estados-financieros/notas-revelaciones`, {
      params,
    });
  }

  estadosComparativos(
    fechaInicio: string,
    fechaFin: string,
    fechaInicioComp: string,
    fechaFinComp: string,
  ): Observable<any> {
    const params = new HttpParams()
      .set('empresa_id', this.getEmpresaId())
      .set('fecha_inicio', fechaInicio)
      .set('fecha_fin', fechaFin)
      .set('fecha_inicio_comp', fechaInicioComp)
      .set('fecha_fin_comp', fechaFinComp);
    return this.http.get<any>(`${this.apiUrl}/cierres/estados-financieros/comparativos`, { params });
  }

  resultadosPorCentroCostos(fechaInicio: string, fechaFin: string): Observable<any> {
    const params = new HttpParams()
      .set('empresa_id', this.getEmpresaId())
      .set('fecha_inicio', fechaInicio)
      .set('fecha_fin', fechaFin);
    return this.http.get<any>(`${this.apiUrl}/cierres/estados-financieros/centro-costos`, { params });
  }

  // ==========================================
  // DIFERENCIA EN CAMBIO NIIF (NIC 21)
  // ==========================================

  previsualizarDiferenciaCambio(payload: DiferenciaCambioPayload): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/cierres/diferencia-cambio/previsualizar`, {
      empresa_id: this.getEmpresaId(),
      anio: Number(payload.anio),
      mes: Number(payload.mes),
      fecha_ajuste: payload.fecha_ajuste,
      moneda: payload.moneda.trim().toUpperCase(),
      trm_cierre: Number(payload.trm_cierre),
      partidas: payload.partidas.map((p) => ({
        cuenta_id: p.cuenta_id,
        tercero_id: p.tercero_id || undefined,
        saldo_moneda_extranjera: Number(p.saldo_moneda_extranjera),
        descripcion: p.descripcion?.trim() || undefined,
      })),
    });
  }

  ejecutarDiferenciaCambio(payload: DiferenciaCambioPayload): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/cierres/diferencia-cambio/ejecutar`, {
      empresa_id: this.getEmpresaId(),
      anio: Number(payload.anio),
      mes: Number(payload.mes),
      fecha_ajuste: payload.fecha_ajuste,
      moneda: payload.moneda.trim().toUpperCase(),
      trm_cierre: Number(payload.trm_cierre),
      partidas: payload.partidas.map((p) => ({
        cuenta_id: p.cuenta_id,
        tercero_id: p.tercero_id || undefined,
        saldo_moneda_extranjera: Number(p.saldo_moneda_extranjera),
        descripcion: p.descripcion?.trim() || undefined,
      })),
    });
  }

  // ==========================================
  // PRESUPUESTOS CONTABLES VS. EJECUCIÓN & XLSX
  // ==========================================

  listarPresupuestos(anio?: number): Observable<any[]> {
    let params = new HttpParams().set('empresa_id', this.getEmpresaId());
    if (anio) params = params.set('anio', String(anio));
    return this.http.get<any[]>(`${this.apiUrl}/cierres/presupuestos`, { params });
  }

  obtenerPresupuesto(id: string): Observable<any> {
    const params = new HttpParams().set('empresa_id', this.getEmpresaId());
    return this.http.get<any>(`${this.apiUrl}/cierres/presupuestos/${id}`, { params });
  }

  ejecucionPresupuesto(id: string, mesInicio = 1, mesFin = 12): Observable<any> {
    const params = new HttpParams()
      .set('empresa_id', this.getEmpresaId())
      .set('mes_inicio', String(mesInicio))
      .set('mes_fin', String(mesFin));
    return this.http.get<any>(`${this.apiUrl}/cierres/presupuestos/${id}/ejecucion`, { params });
  }

  descargarEjecucionPresupuestoXlsx(id: string, mesInicio = 1, mesFin = 12): Observable<Blob> {
    const params = new HttpParams()
      .set('empresa_id', this.getEmpresaId())
      .set('mes_inicio', String(mesInicio))
      .set('mes_fin', String(mesFin));
    return this.http.get(`${this.apiUrl}/cierres/presupuestos/${id}/exportar-xlsx`, {
      params,
      responseType: 'blob',
    });
  }

  descargarEstadosFinancierosXlsx(fechaInicio: string, fechaFin: string): Observable<Blob> {
    const params = new HttpParams()
      .set('empresa_id', this.getEmpresaId())
      .set('fecha_inicio', fechaInicio)
      .set('fecha_fin', fechaFin);
    return this.http.get(`${this.apiUrl}/cierres/estados-financieros/exportar-xlsx`, {
      params,
      responseType: 'blob',
    });
  }

  crearPresupuesto(payload: any): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/cierres/presupuestos`, {
      ...payload,
      empresa_id: this.getEmpresaId(),
    });
  }

  aprobarPresupuesto(id: string): Observable<any> {
    const params = new HttpParams().set('empresa_id', this.getEmpresaId());
    return this.http.post<any>(`${this.apiUrl}/cierres/presupuestos/${id}/aprobar`, {}, { params });
  }

  clonarPresupuesto(id: string, payload: any): Observable<any> {
    const params = new HttpParams().set('empresa_id', this.getEmpresaId());
    return this.http.post<any>(`${this.apiUrl}/cierres/presupuestos/${id}/clonar`, payload, { params });
  }

  eliminarPresupuesto(id: string): Observable<any> {
    const params = new HttpParams().set('empresa_id', this.getEmpresaId());
    return this.http.delete<any>(`${this.apiUrl}/cierres/presupuestos/${id}`, { params });
  }
}
