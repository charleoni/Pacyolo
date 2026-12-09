import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';

import { environment } from '../../../environments/environment';

export interface CuentaPorCobrarItem {
  id: string;
  tercero_id?: string;
  numero_factura: string;
  tercero?: {
    id: string;
    numero_identificacion: string;
    razon_social: string;
    nombre_completo?: string;
    telefono?: string;
    email?: string;
    ciudad?: string;
  };
  fecha_emision: string;
  fecha_vencimiento: string;
  subtotal: number;
  total_impuestos: number;
  total_retenciones: number;
  total_factura: number;
  saldo_pendiente: number;
  estado: 'PENDIENTE' | 'COBRADA_PARCIAL' | 'COBRADA_TOTAL' | 'ANULADA';
  observaciones?: string;
  asiento_id?: string;
  asiento?: any;
  created_at: string;
}

export interface RecaudoCxcItem {
  id: string;
  cuenta_por_cobrar_id: string;
  cuenta_banco?: {
    id: string;
    codigo: string;
    nombre: string;
  };
  asiento_id?: string;
  asiento?: any;
  monto_recaudo: number;
  descuento_pronto_pago?: number;
  fecha_recaudo: string;
  metodo_recaudo: string;
  numero_recibo?: string | null;
  estado?: string;
  cuenta_por_cobrar?: any;
  referencia_transaccion?: string;
  glosa?: string;
  created_at: string;
}

@Injectable({
  providedIn: 'root',
})
export class CxcService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.apiUrl}/cxc`;

  listarCartera(search?: string, estado?: string): Observable<{
    items: CuentaPorCobrarItem[];
    resumen: {
      totalCartera: number;
      totalCorriente: number;
      totalVencido: number;
    };
  }> {
    let params = new HttpParams();
    if (search && search.trim()) {
      params = params.set('search', search.trim());
    }
    if (estado && estado !== 'TODOS') {
      params = params.set('estado', estado);
    }
    return this.http.get<any>(this.apiUrl, { params });
  }

  registrarRecaudo(payload: any): Observable<RecaudoCxcItem> {
    return this.http.post<RecaudoCxcItem>(`${this.apiUrl}/recaudos`, payload);
  }

  registrarRecaudoMultiple(payload: any): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/recaudos-multiples`, payload);
  }

  listarTodosRecaudos(fechaInicio?: string, fechaFin?: string): Observable<RecaudoCxcItem[]> {
    let params = new HttpParams();
    if (fechaInicio) params = params.set('fecha_inicio', fechaInicio);
    if (fechaFin) params = params.set('fecha_fin', fechaFin);
    return this.http.get<RecaudoCxcItem[]>(`${this.apiUrl}/recaudos`, { params });
  }

  listarRecaudosPorFactura(cxcId: string): Observable<RecaudoCxcItem[]> {
    return this.http.get<RecaudoCxcItem[]>(`${this.apiUrl}/recaudos/${cxcId}`);
  }

  anularRecaudo(id: string, motivo: string): Observable<any> {
    return this.http.delete(`${this.apiUrl}/recaudos/${id}`, { body: { motivo } });
  }

  listarAnticipos(): Observable<any[]> {
    return this.http.get<any[]>(`${this.apiUrl}/anticipos`);
  }

  crearAnticipo(payload: any): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/anticipos`, payload);
  }

  cruzarAnticipo(id: string, payload: any): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/anticipos/${id}/cruzar`, payload);
  }

  anularAnticipo(id: string, motivo: string): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/anticipos/${id}/anular`, { motivo });
  }

  obtenerEstadoCuenta(clienteId: string): Observable<any> {
    return this.http.get(`${this.apiUrl}/reportes/estado-cuenta/${clienteId}`);
  }

  obtenerExtracto(clienteId: string): Observable<any> {
    return this.http.get(`${this.apiUrl}/reportes/extracto/${clienteId}`);
  }

  obtenerMatrizEdades(): Observable<any> {
    return this.http.get(`${this.apiUrl}/reportes/matriz-edades`);
  }
}
