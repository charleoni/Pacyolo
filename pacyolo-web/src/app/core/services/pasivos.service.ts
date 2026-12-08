import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { AuthService } from './auth.service';
import { environment } from '../../../environments/environment';

@Injectable({ providedIn: 'root' })
export class PasivosService {
  private readonly http = inject(HttpClient);
  private readonly authService = inject(AuthService);
  private readonly progUrl = `${environment.apiUrl}/tesoreria/programador`;
  private readonly pasivosUrl = `${environment.apiUrl}/pasivos`;

  private getEmpresaId(): string {
    return this.authService.empresaActiva()?.empresa_id || '';
  }

  // ---- Agenda & Simulador de Liquidez ----
  obtenerAgendaPagos(): Observable<any> {
    return this.http.get<any>(`${this.progUrl}/agenda`);
  }

  obtenerFlujoCajaProyectado(fechaInicio?: string, fechaFin?: string): Observable<any> {
    const q = new URLSearchParams();
    if (fechaInicio) q.set('fecha_inicio', fechaInicio);
    if (fechaFin) q.set('fecha_fin', fechaFin);
    const qs = q.toString();
    return this.http.get<any>(`${this.progUrl}/flujo-caja-proyectado${qs ? '?' + qs : ''}`);
  }

  // ---- Compromisos Recurrentes ----
  listarRecurrentes(): Observable<any[]> {
    return this.http.get<any[]>(`${this.progUrl}/recurrentes`);
  }

  crearRecurrente(payload: any): Observable<any> {
    return this.http.post<any>(`${this.progUrl}/recurrentes`, {
      ...payload,
      empresa_id: this.getEmpresaId(),
    });
  }

  actualizarRecurrente(id: string, payload: any): Observable<any> {
    return this.http.patch<any>(`${this.progUrl}/recurrentes/${id}`, payload);
  }

  eliminarRecurrente(id: string): Observable<any> {
    return this.http.delete<any>(`${this.progUrl}/recurrentes/${id}`);
  }

  // ---- Anticipos a Proveedores (133005) ----
  listarAnticipos(): Observable<any[]> {
    return this.http.get<any[]>(`${this.progUrl}/anticipos`);
  }

  crearAnticipo(payload: any): Observable<any> {
    return this.http.post<any>(`${this.progUrl}/anticipos`, {
      ...payload,
      empresa_id: this.getEmpresaId(),
    });
  }

  cruzarAnticipo(id: string, payload: any): Observable<any> {
    return this.http.post<any>(`${this.progUrl}/anticipos/${id}/cruzar`, {
      ...payload,
      empresa_id: this.getEmpresaId(),
    });
  }

  // ---- Programaciones de Pago & ACH ----
  listarProgramaciones(): Observable<any[]> {
    return this.http.get<any[]>(`${this.progUrl}/lotes`);
  }

  crearProgramacion(payload: any): Observable<any> {
    return this.http.post<any>(`${this.progUrl}/lotes`, {
      ...payload,
      empresa_id: this.getEmpresaId(),
    });
  }

  enviarAAprobacion(id: string): Observable<any> {
    return this.http.post<any>(`${this.progUrl}/lotes/${id}/enviar-aprobacion`, {});
  }

  aprobarProgramacion(id: string): Observable<any> {
    return this.http.post<any>(`${this.progUrl}/lotes/${id}/aprobar`, {});
  }

  rechazarProgramacion(id: string, motivo: string): Observable<any> {
    return this.http.post<any>(`${this.progUrl}/lotes/${id}/rechazar`, {
      empresa_id: this.getEmpresaId(),
      motivo,
    });
  }

  anularProgramacion(id: string, motivo: string): Observable<any> {
    return this.http.post<any>(`${this.progUrl}/lotes/${id}/anular`, {
      empresa_id: this.getEmpresaId(),
      motivo,
    });
  }

  ejecutarProgramacion(id: string): Observable<any> {
    return this.http.post<any>(`${this.progUrl}/lotes/${id}/ejecutar`, {});
  }

  descargarAch(id: string): Observable<any> {
    return this.http.get<any>(`${this.progUrl}/lotes/${id}/ach`);
  }

  // ---- Centro Integral de Pasivos & Obligaciones Financieras ----
  tableroPasivosUnificado(): Observable<any> {
    return this.http.get<any>(`${this.pasivosUrl}/tablero-unificado`);
  }

  cuadrePasivosBalance(): Observable<any> {
    return this.http.get<any>(`${this.pasivosUrl}/cuadre-balance`);
  }

  listarObligaciones(): Observable<any[]> {
    return this.http.get<any[]>(`${this.pasivosUrl}/obligaciones`);
  }

  crearObligacion(payload: any): Observable<any> {
    return this.http.post<any>(`${this.pasivosUrl}/obligaciones`, {
      ...payload,
      empresa_id: this.getEmpresaId(),
    });
  }

  pagarCuotaObligacion(obligacionId: string, cuotaId: string, payload: any): Observable<any> {
    return this.http.post<any>(`${this.pasivosUrl}/obligaciones/${obligacionId}/cuotas/${cuotaId}/pagar`, {
      ...payload,
      empresa_id: this.getEmpresaId(),
    });
  }

  anularObligacion(id: string, motivo: string): Observable<any> {
    return this.http.post<any>(`${this.pasivosUrl}/obligaciones/${id}/anular`, {
      empresa_id: this.getEmpresaId(),
      motivo,
    });
  }
}
