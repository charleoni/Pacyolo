import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { AuthService } from './auth.service';
import { environment } from '../../../environments/environment';

@Injectable({ providedIn: 'root' })
export class AsientosRecurrentesService {
  private readonly http = inject(HttpClient);
  private readonly authService = inject(AuthService);
  private readonly apiUrl = `${environment.apiUrl}/asientos/recurrentes`;

  private getEmpresaId(): string {
    return this.authService.empresaActiva()?.empresa_id || '';
  }

  listar(): Observable<any[]> {
    const params = new HttpParams().set('empresa_id', this.getEmpresaId());
    return this.http.get<any[]>(this.apiUrl, { params });
  }

  crear(payload: any): Observable<any> {
    return this.http.post<any>(this.apiUrl, {
      ...payload,
      empresa_id: this.getEmpresaId(),
    });
  }

  actualizar(id: string, payload: any): Observable<any> {
    const params = new HttpParams().set('empresa_id', this.getEmpresaId());
    return this.http.patch<any>(`${this.apiUrl}/${id}`, payload, { params });
  }

  ejecutar(id: string, fecha_contable?: string): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/${id}/ejecutar`, {
      empresa_id: this.getEmpresaId(),
      fecha_contable: fecha_contable || undefined,
    });
  }

  ejecutarVencidos(fecha_contable?: string): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/ejecutar-vencidos`, {
      empresa_id: this.getEmpresaId(),
      fecha_contable: fecha_contable || undefined,
    });
  }

  eliminar(id: string): Observable<any> {
    const params = new HttpParams().set('empresa_id', this.getEmpresaId());
    return this.http.delete<any>(`${this.apiUrl}/${id}`, { params });
  }
}
