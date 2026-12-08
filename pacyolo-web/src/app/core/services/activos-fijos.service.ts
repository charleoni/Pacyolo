import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { AuthService } from './auth.service';
import { environment } from '../../../environments/environment';

export interface ActivoFijoItem {
  id: string;
  codigo_placa: string;
  nombre: string;
  descripcion?: string;
  categoria_id?: string | null;
  categoria_ref?: { id: string; codigo: string; nombre: string; vida_util_sugerida_meses?: number | null } | null;
  categoria: string;
  ubicacion_id?: string | null;
  ubicacion_ref?: { id: string; codigo: string; nombre: string; responsable?: string | null; direccion?: string | null } | null;
  ubicacion_fisica?: string;
  factura_compra_ref?: string;
  fecha_adquisicion: string;
  fecha_inicio_depreciacion: string;
  costo_adquisicion: number;
  valor_salvamento: number;
  vida_util_meses: number;
  depreciacion_acumulada: number;
  deterioro_acumulado: number;
  valor_en_libros: number;
  estado: 'ACTIVO' | 'TOTALMENTE_DEPRECIADO' | 'DADO_DE_BAJA' | 'VENDIDO' | 'ANULADO';
  asiento_alta_id?: string | null;
  proveedor_id?: string | null;
  proveedor?: { id: string; razon_social?: string; nombre_completo?: string; numero_identificacion?: string };
  cuenta_activo_id?: string;
  cuenta_activo?: { id: string; codigo: string; nombre: string };
  cuenta_depreciacion_gasto_id?: string;
  cuenta_depreciacion_gasto?: { id: string; codigo: string; nombre: string };
  cuenta_depreciacion_acumulada_id?: string;
  cuenta_depreciacion_acumulada?: { id: string; codigo: string; nombre: string };
  cuenta_deterioro_acumulado_id?: string | null;
  cuenta_deterioro_acumulado?: { id: string; codigo: string; nombre: string } | null;
  created_at: string;
}

@Injectable({ providedIn: 'root' })
export class ActivosFijosService {
  private readonly http = inject(HttpClient);
  private readonly authService = inject(AuthService);
  private readonly apiUrl = `${environment.apiUrl}/activos-fijos`;
  private readonly diferidosUrl = `${environment.apiUrl}/diferidos`;

  private getEmpresaId(): string {
    return this.authService.empresaActiva()?.empresa_id || '';
  }

  listarActivos(): Observable<ActivoFijoItem[]> {
    const params = new HttpParams().set('empresa_id', this.getEmpresaId());
    return this.http.get<ActivoFijoItem[]>(this.apiUrl, { params });
  }

  obtenerDetalle(id: string): Observable<any> {
    const params = new HttpParams().set('empresa_id', this.getEmpresaId());
    return this.http.get<any>(`${this.apiUrl}/${id}`, { params });
  }

  crearActivo(payload: any): Observable<ActivoFijoItem> {
    return this.http.post<ActivoFijoItem>(this.apiUrl, {
      ...payload,
      empresa_id: this.getEmpresaId(),
    });
  }

  actualizarActivo(id: string, payload: any): Observable<ActivoFijoItem> {
    const params = new HttpParams().set('empresa_id', this.getEmpresaId());
    return this.http.patch<ActivoFijoItem>(`${this.apiUrl}/${id}`, payload, { params });
  }

  anularActivo(id: string, motivo: string): Observable<ActivoFijoItem> {
    return this.http.post<ActivoFijoItem>(`${this.apiUrl}/${id}/anular`, {
      empresa_id: this.getEmpresaId(),
      motivo,
    });
  }

  ejecutarDepreciacionMensual(anio: number, mes: number, fecha_comprobante: string): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/depreciar-mes`, {
      empresa_id: this.getEmpresaId(),
      anio,
      mes,
      fecha_comprobante,
    });
  }

  reversarDepreciacionMensual(anio: number, mes: number, motivo: string): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/depreciar-mes/reversar`, {
      empresa_id: this.getEmpresaId(),
      anio,
      mes,
      motivo,
    });
  }

  registrarDeterioro(id: string, payload: any): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/${id}/deterioro`, {
      ...payload,
      empresa_id: this.getEmpresaId(),
    });
  }

  darDeBajaOEnajenar(id: string, payload: any): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/${id}/baja`, {
      ...payload,
      empresa_id: this.getEmpresaId(),
    });
  }

  // ==========================================
  // DIFERIDOS AMORTIZABLES (GRUPO 17)
  // ==========================================

  listarDiferidos(): Observable<any[]> {
    const params = new HttpParams().set('empresa_id', this.getEmpresaId());
    return this.http.get<any[]>(this.diferidosUrl, { params });
  }

  detalleDiferido(id: string): Observable<any> {
    const params = new HttpParams().set('empresa_id', this.getEmpresaId());
    return this.http.get<any>(`${this.diferidosUrl}/${id}`, { params });
  }

  crearDiferido(payload: any): Observable<any> {
    return this.http.post<any>(this.diferidosUrl, {
      ...payload,
      empresa_id: this.getEmpresaId(),
    });
  }

  amortizarDiferidosMes(anio: number, mes: number, fecha_contabilizacion?: string): Observable<any> {
    return this.http.post<any>(`${this.diferidosUrl}/amortizar-mes`, {
      empresa_id: this.getEmpresaId(),
      anio,
      mes,
      fecha_contabilizacion: fecha_contabilizacion || undefined,
    });
  }

  reversarAmortizacionDiferidosMes(anio: number, mes: number, motivo: string): Observable<any> {
    return this.http.post<any>(`${this.diferidosUrl}/amortizar-mes/reversar`, {
      empresa_id: this.getEmpresaId(),
      anio,
      mes,
      motivo,
    });
  }

  anularDiferido(id: string, motivo: string): Observable<any> {
    return this.http.post<any>(`${this.diferidosUrl}/${id}/anular`, {
      empresa_id: this.getEmpresaId(),
      motivo,
    });
  }
}
