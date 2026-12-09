import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';

import { environment } from '../../../environments/environment';

export interface FacturaVentaItem {
  id: string;
  consecutivo: string;
  tipo_documento: 'FACTURA_VENTA' | 'TIQUETE_POS';
  cliente?: {
    id: string;
    numero_identificacion: string;
    razon_social: string;
    nombre_completo?: string;
    direccion?: string;
    telefono?: string;
    email?: string;
    ciudad?: string;
  };
  fecha_emision: string;
  fecha_vencimiento: string;
  condicion_pago: 'CONTADO' | 'CREDITO';
  medio_pago: string;
  subtotal: number;
  total_descuentos: number;
  total_iva: number;
  total_inc: number;
  propina: number;
  retefuente: number;
  reteica: number;
  reteiva: number;
  total_factura: number;
  monto_recibido?: number;
  costo_total_ventas: number;
  estado: 'EMITIDA' | 'REVERSADA_PARCIAL' | 'REVERSADA_TOTAL' | 'ANULADA';
  observaciones?: string;
  asiento_id?: string;
  asiento?: any;
  asiento_costo_id?: string;
  asiento_costo?: any;
  lineas: {
    id: string;
    articulo_id: string;
    articulo?: {
      id: string;
      codigo: string;
      nombre: string;
      tarifa_iva?: number;
      tarifa_inc?: number;
      costo_promedio?: number;
    };
    bodega_id?: string;
    bodega?: {
      id: string;
      codigo: string;
      nombre: string;
    };
    cantidad: number;
    precio_unitario: number;
    porcentaje_descuento: number;
    monto_descuento: number;
    tarifa_iva: number;
    monto_iva: number;
    tarifa_inc: number;
    monto_inc: number;
    subtotal: number;
    total: number;
    costo_unitario: number;
    costo_total: number;
    presentacion_id?: string | null;
    presentacion_nombre?: string | null;
    factor_conversion?: number;
    lote_id?: string | null;
    numero_lote?: string | null;
    nota_linea?: string | null;
  }[];
  creado_por?: string;
  resolucion_dian_id?: string | null;
  cufe?: string | null;
  qr_url?: string | null;
  estado_dian?: string | null;
  xml_ubl_hash?: string | null;
  documento_b2b_origen_id?: string | null;
  lista_precio_id?: string | null;
  created_at: string;
}

export interface NotaCreditoVentaItem {
  id: string;
  consecutivo: string;
  factura_id: string;
  factura?: FacturaVentaItem;
  cliente_id: string;
  cliente?: {
    id: string;
    numero_identificacion: string;
    razon_social: string;
    nombre_completo?: string;
    direccion?: string;
    telefono?: string;
    ciudad?: string;
  };
  fecha_emision: string;
  motivo_dian: 'DEVOLUCION_TOTAL' | 'DEVOLUCION_PARCIAL' | 'AJUSTE_PRECIO_DESCUENTO';
  tipo_reembolso: 'CARTERA' | 'DEVOLUCION_DINERO' | 'ANTICIPO_SALDO_FAVOR';
  cuenta_reembolso_id?: string;
  subtotal: number;
  total_iva: number;
  total_inc: number;
  total_nota: number;
  costo_total_revertido: number;
  observaciones?: string;
  asiento_id?: string;
  asiento?: any;
  asiento_costo_id?: string;
  asiento_costo?: any;
  lineas: {
    id: string;
    articulo_id: string;
    articulo?: {
      id: string;
      codigo: string;
      nombre: string;
    };
    bodega_id?: string;
    bodega?: {
      id: string;
      codigo: string;
      nombre: string;
    };
    cantidad: number;
    precio_unitario: number;
    tarifa_iva: number;
    monto_iva: number;
    tarifa_inc: number;
    monto_inc: number;
    subtotal: number;
    total: number;
    costo_unitario: number;
    costo_total: number;
    presentacion_id?: string | null;
    presentacion_nombre?: string | null;
    factor_conversion?: number;
    lote_id?: string | null;
    numero_lote?: string | null;
    nota_linea?: string | null;
  }[];
  creado_por?: string;
  resolucion_dian_id?: string | null;
  cufe?: string | null;
  qr_url?: string | null;
  estado_dian?: string | null;
  xml_ubl_hash?: string | null;
  documento_b2b_origen_id?: string | null;
  lista_precio_id?: string | null;
  created_at: string;
}

export interface CreateNotaCreditoDto {
  factura_id: string;
  fecha_emision: string;
  motivo_dian: 'DEVOLUCION_TOTAL' | 'DEVOLUCION_PARCIAL' | 'AJUSTE_PRECIO_DESCUENTO';
  tipo_reembolso: 'CARTERA' | 'DEVOLUCION_DINERO' | 'ANTICIPO_SALDO_FAVOR';
  cuenta_reembolso_id?: string;
  observaciones?: string;
  lineas: {
    articulo_id: string;
    bodega_id?: string;
    cantidad: number;
    precio_unitario: number;
    tarifa_iva?: number;
    tarifa_inc?: number;
  }[];
}

@Injectable({
  providedIn: 'root',
})
export class VentasService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.apiUrl}/ventas`;

  listarFacturas(search?: string): Observable<FacturaVentaItem[]> {
    let params = new HttpParams();
    if (search && search.trim()) {
      params = params.set('search', search.trim());
    }
    return this.http.get<FacturaVentaItem[]>(this.apiUrl, { params });
  }

  obtenerFactura(id: string): Observable<FacturaVentaItem> {
    return this.http.get<FacturaVentaItem>(`${this.apiUrl}/${id}`);
  }

  emitirFactura(payload: any): Observable<FacturaVentaItem> {
    return this.http.post<FacturaVentaItem>(this.apiUrl, payload);
  }

  anularFactura(id: string, motivo: string): Observable<FacturaVentaItem> {
    return this.http.post<FacturaVentaItem>(`${this.apiUrl}/${id}/anular`, { motivo });
  }

  listarNotasCredito(search?: string): Observable<NotaCreditoVentaItem[]> {
    let params = new HttpParams();
    if (search && search.trim()) {
      params = params.set('search', search.trim());
    }
    return this.http.get<NotaCreditoVentaItem[]>(`${this.apiUrl}/notas-credito`, { params });
  }

  obtenerNotaCredito(id: string): Observable<NotaCreditoVentaItem> {
    return this.http.get<NotaCreditoVentaItem>(`${this.apiUrl}/notas-credito/${id}`);
  }

  emitirNotaCredito(dto: CreateNotaCreditoDto): Observable<NotaCreditoVentaItem> {
    return this.http.post<NotaCreditoVentaItem>(`${this.apiUrl}/notas-credito`, dto);
  }

  obtenerReporteComercial(fechaInicio?: string, fechaFin?: string): Observable<any> {
    let params = new HttpParams();
    if (fechaInicio) params = params.set('fecha_inicio', fechaInicio);
    if (fechaFin) params = params.set('fecha_fin', fechaFin);
    return this.http.get<any>(`${this.apiUrl}/reportes/resumen`, { params });
  }

  listarCuentasEspera(): Observable<any[]> {
    return this.http.get<any[]>(`${this.apiUrl}/cuentas-espera`);
  }

  guardarCuentaEspera(dto: any): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/cuentas-espera`, dto);
  }

  cancelarCuentaEspera(id: string): Observable<any> {
    return this.http.delete<any>(`${this.apiUrl}/cuentas-espera/${id}`);
  }

  obtenerResumenFiadoCliente(clienteId: string): Observable<any> {
    return this.http.get<any>(`${this.apiUrl}/clientes/${clienteId}/resumen-fiado`);
  }

  // Sprint 22: Resoluciones DIAN, XML UBL 2.1 / CUFE & Ciclo B2B
  listarResolucionesDian(): Observable<any[]> {
    return this.http.get<any[]>(`${this.apiUrl}/resoluciones-dian`);
  }

  crearResolucionDian(dto: any): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/resoluciones-dian`, dto);
  }

  actualizarResolucionDian(id: string, dto: any): Observable<any> {
    return this.http.patch<any>(`${this.apiUrl}/resoluciones-dian/${id}`, dto);
  }

  eliminarResolucionDian(id: string): Observable<any> {
    return this.http.delete<any>(`${this.apiUrl}/resoluciones-dian/${id}`);
  }

  obtenerXmlUbl(facturaId: string): Observable<any> {
    return this.http.get<any>(`${this.apiUrl}/${facturaId}/xml-ubl`);
  }

  listarDocumentosB2B(filtro?: { tipo?: string; estado?: string; search?: string }): Observable<any[]> {
    let params = new HttpParams();
    if (filtro?.tipo) params = params.set('tipo', filtro.tipo);
    if (filtro?.estado) params = params.set('estado', filtro.estado);
    if (filtro?.search?.trim()) params = params.set('search', filtro.search.trim());
    return this.http.get<any[]>(`${this.apiUrl}/b2b`, { params });
  }

  crearDocumentoB2B(dto: any): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/b2b`, dto);
  }

  convertirDocumentoB2B(id: string, dto: any): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/b2b/${id}/convertir`, dto);
  }

  anularDocumentoB2B(id: string, motivo: string): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/b2b/${id}/anular`, { motivo });
  }

  listarNotasDebito(): Observable<any[]> {
    return this.http.get<any[]>(`${this.apiUrl}/notas-debito`);
  }

  emitirNotaDebito(dto: any): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/notas-debito`, dto);
  }

  anularNotaDebito(id: string, motivo: string): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/notas-debito/${id}/anular`, { motivo });
  }
}
