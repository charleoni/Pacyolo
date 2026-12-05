import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { AuthService } from './auth.service';

@Injectable({ providedIn: 'root' })
export class TributarioService {
  private readonly http = inject(HttpClient);
  private readonly authService = inject(AuthService);
  private readonly apiUrl = 'http://localhost:3000/api/v1/tributario';

  private getEmpresaId(): string {
    return this.authService.empresaActiva()?.empresa_id || '';
  }

  listarDeclaraciones(): Observable<any[]> {
    const params = new HttpParams().set('empresa_id', this.getEmpresaId());
    return this.http.get<any[]>(`${this.apiUrl}/declaraciones`, { params });
  }

  liquidarIva300(payload: any): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/declaraciones/iva-300`, {
      ...payload,
      empresa_id: this.getEmpresaId(),
    });
  }

  liquidarRetefuente350(payload: any): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/declaraciones/retefuente-350`, {
      ...payload,
      empresa_id: this.getEmpresaId(),
    });
  }

  liquidarIca(payload: any): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/declaraciones/ica`, {
      ...payload,
      empresa_id: this.getEmpresaId(),
    });
  }

  liquidarRenta110(payload: any): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/declaraciones/renta-110`, {
      ...payload,
      empresa_id: this.getEmpresaId(),
    });
  }

  listarMapeos(): Observable<any[]> {
    const params = new HttpParams().set('empresa_id', this.getEmpresaId());
    return this.http.get<any[]>(`${this.apiUrl}/exogena/mapeos`, { params });
  }

  guardarMapeo(payload: any): Observable<any> {
    return this.http.put<any>(`${this.apiUrl}/exogena/mapeos`, {
      ...payload,
      empresa_id: this.getEmpresaId(),
    });
  }

  generarExogena(anio: number, formato: string, topeCuantiasMenores: number): Observable<any> {
    const params = new HttpParams()
      .set('empresa_id', this.getEmpresaId())
      .set('anio', String(anio))
      .set('formato', formato)
      .set('tope_cuantias_menores', String(topeCuantiasMenores));
    return this.http.get<any>(`${this.apiUrl}/exogena/generar`, { params });
  }

  certificadoRetencion(terceroId: string, anio: number, tipo: 'RETEFUENTE' | 'RETEIVA' | 'RETEICA'): Observable<any> {
    const params = new HttpParams()
      .set('empresa_id', this.getEmpresaId())
      .set('tercero_id', terceroId)
      .set('anio', String(anio))
      .set('tipo', tipo);
    return this.http.get<any>(`${this.apiUrl}/certificados/retencion`, { params });
  }

  formulario220(terceroId: string, anio: number): Observable<any> {
    const params = new HttpParams()
      .set('empresa_id', this.getEmpresaId())
      .set('tercero_id', terceroId)
      .set('anio', String(anio));
    return this.http.get<any>(`${this.apiUrl}/certificados/formulario-220`, { params });
  }
}
