import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { AuthService } from './auth.service';

@Injectable({ providedIn: 'root' })
export class NominaService {
  private readonly http = inject(HttpClient);
  private readonly authService = inject(AuthService);
  private readonly apiUrl = 'http://localhost:3000/api/v1/nomina';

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

  obtenerXmlDetalle(detalleId: string): Observable<any> {
    const params = new HttpParams().set('empresa_id', this.getEmpresaId());
    return this.http.get<any>(`${this.apiUrl}/detalles/${detalleId}/xml`, { params });
  }

  liquidarDefinitivaContrato(contratoId: string, payload: any): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/contratos/${contratoId}/liquidar-definitiva`, {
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
}
