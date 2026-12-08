import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { AuthService } from './auth.service';
import { environment } from '../../../environments/environment';

export type TipoImpuestoCodigo =
  | 'RETEFUENTE'
  | 'RETEICA'
  | 'RETEIVA'
  | 'IVA'
  | 'AUTORRETENCION';

export interface ImpuestoCuentaRef {
  id: string;
  codigo: string;
  nombre: string;
}

export interface ImpuestoReglaItem {
  id: string;
  empresa_id: string;
  tipo_impuesto: TipoImpuestoCodigo;
  codigo: string;
  nombre: string;
  descripcion?: string | null;
  porcentaje: number;
  base_minima: number;
  uvt_base_minima: number;
  cuenta_credito_id: string;
  cuenta_credito?: ImpuestoCuentaRef | null;
  cuenta_debito_id?: string | null;
  cuenta_debito?: ImpuestoCuentaRef | null;
  activo: boolean;
}

export interface UvtVigenteRespuesta {
  empresa_id: string;
  anio: number;
  uvt: number;
  origen: 'PARAMETRO_ANUAL' | 'ULTIMO_CONFIGURADO' | 'DEFAULT';
}

export interface ImpuestoReglaPayload {
  empresa_id?: string;
  tipo_impuesto?: TipoImpuestoCodigo;
  codigo?: string;
  nombre?: string;
  descripcion?: string;
  porcentaje?: number;
  base_minima?: number;
  uvt_base_minima?: number;
  cuenta_credito_id?: string;
  cuenta_debito_id?: string;
  activo?: boolean;
}

@Injectable({ providedIn: 'root' })
export class ImpuestosService {
  private readonly http = inject(HttpClient);
  private readonly authService = inject(AuthService);
  private readonly apiUrl = `${environment.apiUrl}/impuestos`;

  private getEmpresaId(): string {
    return this.authService.empresaActiva()?.empresa_id || '';
  }

  listarReglas(tipo?: TipoImpuestoCodigo | ''): Observable<ImpuestoReglaItem[]> {
    let params = new HttpParams().set('empresa_id', this.getEmpresaId());
    if (tipo) params = params.set('tipo_impuesto', tipo);
    return this.http.get<ImpuestoReglaItem[]>(this.apiUrl, { params });
  }

  crearRegla(payload: ImpuestoReglaPayload): Observable<ImpuestoReglaItem> {
    return this.http.post<ImpuestoReglaItem>(this.apiUrl, {
      ...payload,
      empresa_id: this.getEmpresaId(),
    });
  }

  actualizarRegla(id: string, payload: ImpuestoReglaPayload): Observable<ImpuestoReglaItem> {
    return this.http.patch<ImpuestoReglaItem>(`${this.apiUrl}/${id}`, payload);
  }

  eliminarRegla(id: string): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/${id}`);
  }

  sembrarEstandar(): Observable<ImpuestoReglaItem[]> {
    return this.http.post<ImpuestoReglaItem[]>(`${this.apiUrl}/sembrar/${this.getEmpresaId()}`, {});
  }

  obtenerUvtVigente(anio: number): Observable<UvtVigenteRespuesta> {
    const params = new HttpParams()
      .set('empresa_id', this.getEmpresaId())
      .set('anio', String(anio));
    return this.http.get<UvtVigenteRespuesta>(`${this.apiUrl}/uvt-vigente`, { params });
  }

  actualizarUvtVigente(
    anio: number,
    uvt: number,
  ): Observable<{ empresa_id: string; anio: number; uvt: number; reglas_recalculadas: number }> {
    return this.http.patch<{
      empresa_id: string;
      anio: number;
      uvt: number;
      reglas_recalculadas: number;
    }>(`${this.apiUrl}/uvt-vigente`, {
      empresa_id: this.getEmpresaId(),
      anio,
      uvt,
    });
  }
}
