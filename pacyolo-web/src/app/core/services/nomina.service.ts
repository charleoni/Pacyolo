import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { AuthService } from './auth.service';

import { environment } from '../../../environments/environment';

@Injectable({ providedIn: 'root' })
export class NominaService {
  private readonly http = inject(HttpClient);
  private readonly authService = inject(AuthService);
  private readonly apiUrl = `${environment.apiUrl}/nomina`;

  private getEmpresaId(): string {
    return this.authService.empresaActiva()?.empresa_id || '';
  }

  obtenerParametros(anio: number): Observable<any> {
    const params = new HttpParams()
      .set('empresa_id', this.getEmpresaId())
      .set('anio', String(anio));
    return this.http.get<any>(`${this.apiUrl}/parametros`, { params });
  }

  guardarParametros(payload: any): Observable<any> {
    return this.http.put<any>(`${this.apiUrl}/parametros`, {
      ...payload,
      empresa_id: this.getEmpresaId(),
    });
  }

  listarContratos(): Observable<any[]> {
    const params = new HttpParams().set('empresa_id', this.getEmpresaId());
    return this.http.get<any[]>(`${this.apiUrl}/contratos`, { params });
  }

  crearContrato(payload: any): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/contratos`, {
      ...payload,
      empresa_id: this.getEmpresaId(),
    });
  }

  actualizarContrato(contratoId: string, payload: any): Observable<any> {
    const params = new HttpParams().set('empresa_id', this.getEmpresaId());
    return this.http.patch<any>(`${this.apiUrl}/contratos/${contratoId}`, payload, { params });
  }

  obtenerAlertasVencimiento(dias = 35): Observable<any[]> {
    const params = new HttpParams()
      .set('empresa_id', this.getEmpresaId())
      .set('dias', String(dias));
    return this.http.get<any[]>(`${this.apiUrl}/contratos/alertas-vencimiento`, { params });
  }

  obtenerHistorialContrato(contratoId: string): Observable<any[]> {
    const params = new HttpParams().set('empresa_id', this.getEmpresaId());
    return this.http.get<any[]>(`${this.apiUrl}/contratos/${contratoId}/historial`, { params });
  }

  importarContratosMasivo(contratos: any[]): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/contratos/importar-masivo`, {
      empresa_id: this.getEmpresaId(),
      contratos,
    });
  }

  listarLibranzas(contratoId?: string): Observable<any[]> {
    let params = new HttpParams().set('empresa_id', this.getEmpresaId());
    if (contratoId) params = params.set('contrato_id', contratoId);
    return this.http.get<any[]>(`${this.apiUrl}/libranzas`, { params });
  }

  crearLibranza(payload: any): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/libranzas`, {
      ...payload,
      empresa_id: this.getEmpresaId(),
    });
  }

  cambiarEstadoLibranza(libranzaId: string, estado: string): Observable<any> {
    const params = new HttpParams().set('empresa_id', this.getEmpresaId());
    return this.http.patch<any>(
      `${this.apiUrl}/libranzas/${libranzaId}/estado`,
      { estado },
      { params },
    );
  }

  listarPeriodos(): Observable<any[]> {
    const params = new HttpParams().set('empresa_id', this.getEmpresaId());
    return this.http.get<any[]>(`${this.apiUrl}/periodos`, { params });
  }

  liquidarPeriodo(payload: any): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/periodos/liquidar`, {
      ...payload,
      empresa_id: this.getEmpresaId(),
    });
  }

  causarPeriodo(periodoId: string): Observable<any> {
    const params = new HttpParams().set('empresa_id', this.getEmpresaId());
    return this.http.post<any>(`${this.apiUrl}/periodos/${periodoId}/causar`, {}, { params });
  }

  pagarPeriodo(periodoId: string, cuenta_banco_pago_id: string, fecha_egreso: string): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/periodos/${periodoId}/pagar`, {
      empresa_id: this.getEmpresaId(),
      cuenta_banco_pago_id,
      fecha_egreso,
    });
  }

  anularPagoPeriodo(periodoId: string, motivo: string): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/periodos/${periodoId}/anular-pago`, {
      empresa_id: this.getEmpresaId(),
      motivo,
    });
  }

  anularPeriodo(periodoId: string, motivo: string): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/periodos/${periodoId}/anular`, {
      empresa_id: this.getEmpresaId(),
      motivo,
    });
  }

  importarNovedadesMasivo(payload: any): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/periodos/importar-novedades`, {
      ...payload,
      empresa_id: this.getEmpresaId(),
    });
  }

  generarPila(periodoId: string, operador = '88'): Observable<any> {
    const params = new HttpParams()
      .set('empresa_id', this.getEmpresaId())
      .set('operador', operador);
    return this.http.get<any>(`${this.apiUrl}/periodos/${periodoId}/pila`, { params });
  }

  generarDispersionBancaria(
    periodoId: string,
    formato: 'ACH_COLOMBIA' | 'BANCOLOMBIA_PAB' | 'CSV_TESORERIA' = 'ACH_COLOMBIA',
    cuentaOrigen = '',
  ): Observable<any> {
    let params = new HttpParams()
      .set('empresa_id', this.getEmpresaId())
      .set('formato', formato);
    if (cuentaOrigen) params = params.set('cuenta_origen', cuentaOrigen);
    return this.http.get<any>(`${this.apiUrl}/periodos/${periodoId}/dispersion-bancaria`, { params });
  }

  obtenerXmlDetalle(detalleId: string): Observable<any> {
    const params = new HttpParams().set('empresa_id', this.getEmpresaId());
    return this.http.get<any>(`${this.apiUrl}/detalles/${detalleId}/xml`, { params });
  }

  consolidarDianMensual(periodoId: string): Observable<any> {
    const params = new HttpParams().set('empresa_id', this.getEmpresaId());
    return this.http.get<any>(`${this.apiUrl}/periodos/${periodoId}/dian-consolidado-mensual`, { params });
  }

  transmitirDianPeriodo(
    periodoId: string,
    modo_transmision: 'SIMULADO' | 'DIAN_REAL' = 'SIMULADO',
  ): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/periodos/${periodoId}/transmitir-dian`, {
      empresa_id: this.getEmpresaId(),
      modo_transmision,
    });
  }

  generarNotaAjusteDian(detalleId: string, payload: any): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/detalles/${detalleId}/nota-ajuste-dian`, {
      ...payload,
      empresa_id: this.getEmpresaId(),
    });
  }

  previsualizarDefinitivaContrato(contratoId: string, payload: any): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/contratos/${contratoId}/previsualizar-definitiva`, {
      ...payload,
      empresa_id: this.getEmpresaId(),
    });
  }

  liquidarDefinitivaContrato(contratoId: string, payload: any): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/contratos/${contratoId}/liquidar-definitiva`, {
      ...payload,
      empresa_id: this.getEmpresaId(),
    });
  }

  previsualizarPrimaSemestral(payload: any): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/prestaciones/prima/previsualizar`, {
      ...payload,
      empresa_id: this.getEmpresaId(),
    });
  }

  liquidarPrimaSemestral(payload: any): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/prestaciones/prima`, {
      ...payload,
      empresa_id: this.getEmpresaId(),
    });
  }

  enviarDesprendiblesPeriodo(periodoId: string, detalle_ids?: string[]): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/periodos/${periodoId}/enviar-desprendibles`, {
      empresa_id: this.getEmpresaId(),
      detalle_ids: detalle_ids && detalle_ids.length > 0 ? detalle_ids : undefined,
    });
  }
}
