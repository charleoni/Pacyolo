import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';

import { environment } from '../../../environments/environment';

export interface ArticuloItem {
  id: string;
  empresa_id?: string;
  codigo: string;
  nombre: string;
  descripcion?: string;
  tipo_articulo: 'INVENTARIABLE' | 'SERVICIO' | 'CONSUMIBLE';
  categoria_id?: string;
  categoria?: {
    id: string;
    codigo: string;
    nombre: string;
    cuenta_inventario?: string;
    cuenta_costo_venta?: string;
    cuenta_gasto?: string;
  };
  unidad_medida_id?: string;
  unidad_medida?: {
    id: string;
    codigo: string;
    nombre: string;
    codigo_dian?: string;
  };
  codigo_barras?: string;
  precio_venta_sugerido: number;
  costo_promedio: number;
  ultimo_costo_compra: number;
  stock_actual: number;
  stock_minimo: number;
  stock_maximo: number;
  tarifa_iva: number;
  tarifa_inc: number;
  cuenta_inventario?: string;
  cuenta_costo_venta?: string;
  cuenta_gasto?: string;
  maneja_lotes?: boolean;
  permite_fraccion?: boolean;
  es_combo?: boolean;
  activo: boolean;
  created_at: string;
}

export interface LoteArticuloItem {
  id: string;
  articulo_id: string;
  articulo?: ArticuloItem;
  bodega_id: string;
  bodega?: { id: string; codigo: string; nombre: string };
  numero_lote: string;
  fecha_ingreso: string;
  fecha_vencimiento?: string | null;
  cantidad_inicial: number;
  cantidad_disponible: number;
  costo_unitario: number;
  observaciones?: string | null;
  activo: boolean;
}

export interface PresentacionArticuloItem {
  id: string;
  articulo_id: string;
  articulo?: ArticuloItem;
  nombre: string;
  codigo_barras?: string | null;
  factor_conversion: number;
  precio_venta: number;
  orden: number;
  activo: boolean;
  en_uso?: boolean;
  usos_count?: number;
}

export interface ComboComponenteItem {
  id?: string;
  combo_articulo_id?: string;
  componente_articulo_id: string;
  componente_articulo?: ArticuloItem;
  cantidad: number;
}

export interface EntradaAlmacenItem {
  id: string;
  numero_entrada: string;
  orden_compra_id?: string;
  orden_compra?: {
    id: string;
    numero_orden: string;
    estado?: string;
    total?: number;
    cxp?: {
      id: string;
      numero_factura_proveedor: string;
      monto_total: number;
      saldo_pendiente: number;
      estado: string;
    };
  };
  proveedor?: {
    id: string;
    numero_identificacion: string;
    nombre_completo: string;
  };
  bodega?: {
    id: string;
    codigo: string;
    nombre: string;
  };
  tipo_movimiento?: {
    id: string;
    codigo: string;
    nombre: string;
  };
  numero_remision_proveedor?: string;
  numero_factura_proveedor?: string;
  cxp_id?: string;
  cxp?: {
    id: string;
    numero_factura_proveedor: string;
    subtotal?: number;
    total_iva?: number;
    monto_total: number;
    saldo_pendiente: number;
    estado: string;
  };
  fecha_entrada: string;
  estado: 'CONFIRMADA' | 'ANULADA';
  subtotal?: number;
  total_iva?: number;
  total_con_iva?: number;
  total_valorado: number;
  numero_entrega?: number;
  es_entrega_final?: boolean;
  observaciones?: string;
  lineas: {
    id: string;
    articulo?: {
      id: string;
      codigo: string;
      nombre: string;
    };
    cantidad: number;
    costo_unitario: number;
    costo_total: number;
    porcentaje_iva?: number;
    valor_iva?: number;
    total_con_iva?: number;
  }[];
  created_at: string;
}

export interface KardexMovimientoItem {
  id: string;
  articulo?: {
    id: string;
    codigo: string;
    nombre: string;
  };
  bodega?: {
    id: string;
    codigo: string;
    nombre: string;
  };
  naturaleza: 'ENTRADA' | 'SALIDA' | 'AJUSTE' | 'TRASLADO';
  fecha_movimiento: string;
  documento_referencia: string;
  cantidad_entrada: number;
  costo_unitario_entrada: number;
  costo_total_entrada: number;
  cantidad_salida: number;
  costo_unitario_salida: number;
  costo_total_salida: number;
  saldo_cantidad_resultante: number;
  costo_unitario_promedio_resultante: number;
  saldo_costo_total_resultante: number;
  observaciones?: string;
  created_at: string;
}

export interface NotaAjusteItem {
  id: string;
  numero_nota: string;
  bodega?: {
    id: string;
    codigo: string;
    nombre: string;
  };
  tipo_ajuste:
    | 'SOBRANTE'
    | 'FALTANTE_MERMA'
    | 'CIERRE_INVENTARIO_FISICO'
    | 'DEVOLUCION_PROVEEDOR'
    | 'DEVOLUCION_CLIENTE';
  entrada_almacen_id?: string | null;
  entrada_almacen?: EntradaAlmacenItem | null;
  proveedor_id?: string | null;
  proveedor?: {
    id: string;
    numero_identificacion: string;
    nombre_completo: string;
  } | null;
  estado?: 'APLICADA' | 'ANULADA';
  fecha_ajuste: string;
  justificacion: string;
  total_ajuste: number;
  asiento_id?: string | null;
  asiento?: {
    id: string;
    numero_comprobante: string;
    tipo_comprobante: string;
    fecha_contable: string;
    glosa_general: string;
    estado: string;
    lineas?: {
      id: string;
      cuenta?: {
        codigo: string;
        nombre: string;
      };
      debito: number;
      credito: number;
      glosa_detalle: string;
    }[];
  } | null;
  lineas: {
    id: string;
    articulo?: {
      id: string;
      codigo: string;
      nombre: string;
    };
    tipo_movimiento: 'ENTRADA' | 'SALIDA';
    cantidad: number;
    costo_unitario: number;
    costo_total: number;
  }[];
  created_at: string;
}

export interface SaldoBodegaItem {
  id: string;
  articulo?: {
    id: string;
    codigo: string;
    nombre: string;
    tipo_articulo: string;
  };
  bodega?: {
    id: string;
    codigo: string;
    nombre: string;
  };
  stock_actual: number;
  costo_promedio: number;
}

@Injectable({
  providedIn: 'root',
})
export class InventariosService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.apiUrl}/inventarios`;

  // Artículos
  listarArticulos(filtro?: { tipo?: string; busqueda?: string }): Observable<ArticuloItem[]> {
    let params = new HttpParams();
    if (filtro?.tipo) params = params.set('tipo', filtro.tipo);
    if (filtro?.busqueda) params = params.set('busqueda', filtro.busqueda);
    return this.http.get<ArticuloItem[]>(`${this.apiUrl}/articulos`, { params });
  }

  obtenerArticulo(id: string): Observable<ArticuloItem> {
    return this.http.get<ArticuloItem>(`${this.apiUrl}/articulos/${id}`);
  }

  crearArticulo(articulo: Partial<ArticuloItem>): Observable<ArticuloItem> {
    return this.http.post<ArticuloItem>(`${this.apiUrl}/articulos`, articulo);
  }

  actualizarArticulo(id: string, articulo: Partial<ArticuloItem>): Observable<ArticuloItem> {
    return this.http.patch<ArticuloItem>(`${this.apiUrl}/articulos/${id}`, articulo);
  }

  cambiarEstadoArticulo(id: string, activo: boolean): Observable<ArticuloItem> {
    return this.http.patch<ArticuloItem>(`${this.apiUrl}/articulos/${id}/estado`, { activo });
  }

  // Entradas de Almacén
  listarEntradas(): Observable<EntradaAlmacenItem[]> {
    return this.http.get<EntradaAlmacenItem[]>(`${this.apiUrl}/entradas`);
  }

  registrarEntrada(entrada: any): Observable<EntradaAlmacenItem> {
    return this.http.post<EntradaAlmacenItem>(`${this.apiUrl}/entradas`, entrada);
  }

  // Notas de Ajuste
  listarAjustes(): Observable<NotaAjusteItem[]> {
    return this.http.get<NotaAjusteItem[]>(`${this.apiUrl}/ajustes`);
  }

  registrarAjuste(ajuste: any): Observable<NotaAjusteItem> {
    return this.http.post<NotaAjusteItem>(`${this.apiUrl}/ajustes`, ajuste);
  }

  anularAjuste(id: string, motivo: string): Observable<NotaAjusteItem> {
    return this.http.post<NotaAjusteItem>(`${this.apiUrl}/ajustes/${id}/anular`, { motivo });
  }

  // Kardex y Existencias
  consultarKardex(filtro?: { articulo_id?: string; bodega_id?: string; desde?: string; hasta?: string }): Observable<KardexMovimientoItem[]> {
    let params = new HttpParams();
    if (filtro?.articulo_id) params = params.set('articulo_id', filtro.articulo_id);
    if (filtro?.bodega_id) params = params.set('bodega_id', filtro.bodega_id);
    if (filtro?.desde) params = params.set('desde', filtro.desde);
    if (filtro?.hasta) params = params.set('hasta', filtro.hasta);
    return this.http.get<KardexMovimientoItem[]>(`${this.apiUrl}/kardex`, { params });
  }

  consultarExistencias(bodega_id?: string): Observable<SaldoBodegaItem[]> {
    let params = new HttpParams();
    if (bodega_id) params = params.set('bodega_id', bodega_id);
    return this.http.get<SaldoBodegaItem[]>(`${this.apiUrl}/existencias`, { params });
  }

  // Traslados entre Bodegas
  listarTraslados(): Observable<any[]> {
    return this.http.get<any[]>(`${this.apiUrl}/traslados`);
  }

  registrarTraslado(traslado: any): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/traslados`, traslado);
  }

  // Sprint 21: POS Catálogo, Lotes FEFO, Conteo Físico, Presentaciones & Combos
  obtenerCatalogoPos(): Observable<any[]> {
    return this.http.get<any[]>(`${this.apiUrl}/pos-catalogo`);
  }

  listarLotes(filtro?: { articulo_id?: string; bodega_id?: string; solo_con_saldo?: boolean }): Observable<LoteArticuloItem[]> {
    let params = new HttpParams();
    if (filtro?.articulo_id) params = params.set('articulo_id', filtro.articulo_id);
    if (filtro?.bodega_id) params = params.set('bodega_id', filtro.bodega_id);
    if (filtro?.solo_con_saldo) params = params.set('solo_con_saldo', 'true');
    return this.http.get<LoteArticuloItem[]>(`${this.apiUrl}/lotes`, { params });
  }

  alertasVencimientoFEFO(dias = 30): Observable<any> {
    return this.http.get<any>(`${this.apiUrl}/lotes/alertas-vencimiento`, { params: new HttpParams().set('dias', String(dias)) });
  }

  crearLote(dto: any): Observable<LoteArticuloItem> {
    return this.http.post<LoteArticuloItem>(`${this.apiUrl}/lotes`, dto);
  }

  registrarConteoFisico(dto: any): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/conteo-fisico`, dto);
  }

  listarPresentaciones(articulo_id?: string): Observable<PresentacionArticuloItem[]> {
    let params = new HttpParams();
    if (articulo_id) params = params.set('articulo_id', articulo_id);
    return this.http.get<PresentacionArticuloItem[]>(`${this.apiUrl}/presentaciones`, { params });
  }

  crearPresentacion(dto: any): Observable<PresentacionArticuloItem> {
    return this.http.post<PresentacionArticuloItem>(`${this.apiUrl}/presentaciones`, dto);
  }

  actualizarPresentacion(id: string, dto: any): Observable<PresentacionArticuloItem> {
    return this.http.patch<PresentacionArticuloItem>(`${this.apiUrl}/presentaciones/${id}`, dto);
  }

  eliminarPresentacion(id: string): Observable<any> {
    return this.http.delete<any>(`${this.apiUrl}/presentaciones/${id}`);
  }

  obtenerComponentesCombo(articuloId: string): Observable<ComboComponenteItem[]> {
    return this.http.get<ComboComponenteItem[]>(`${this.apiUrl}/combos/${articuloId}`);
  }

  guardarComponentesCombo(articuloId: string, componentes: { componente_articulo_id: string; cantidad: number }[]): Observable<ComboComponenteItem[]> {
    return this.http.put<ComboComponenteItem[]>(`${this.apiUrl}/combos/${articuloId}`, { componentes });
  }

  // Sprint 22: Listas de Precios por Canal / Volumen
  listarListasPrecios(): Observable<any[]> {
    return this.http.get<any[]>(`${this.apiUrl}/listas-precios`);
  }

  crearListaPrecio(dto: any): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/listas-precios`, dto);
  }

  actualizarListaPrecio(id: string, dto: any): Observable<any> {
    return this.http.patch<any>(`${this.apiUrl}/listas-precios/${id}`, dto);
  }

  eliminarListaPrecio(id: string): Observable<any> {
    return this.http.delete<any>(`${this.apiUrl}/listas-precios/${id}`);
  }

  guardarItemsListaPrecio(id: string, items: { articulo_id: string; cantidad_minima: number; precio_unitario: number }[]): Observable<any> {
    return this.http.put<any>(`${this.apiUrl}/listas-precios/${id}/items`, { items });
  }

  cotizarPrecioLista(id: string, articulo_id: string, cantidad = 1): Observable<any> {
    const params = new HttpParams().set('articulo_id', articulo_id).set('cantidad', String(cantidad));
    return this.http.get<any>(`${this.apiUrl}/listas-precios/${id}/cotizar`, { params });
  }
}
