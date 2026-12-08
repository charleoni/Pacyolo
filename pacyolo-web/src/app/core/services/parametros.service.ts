import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface DepartamentoItem {
  id: string;
  codigo: string;
  nombre: string;
  pais_codigo: string;
  activo: boolean;
}

export interface MunicipioItem {
  id: string;
  codigo: string;
  nombre: string;
  departamento_codigo: string;
  departamento_nombre: string;
  activo: boolean;
}

export interface ParametroItem {
  id: string;
  empresa_id: string | null;
  codigo: string;
  nombre: string;
  codigo_dian?: string | null;
  aplica_digito_verificacion?: boolean;
  exige_razon_social?: boolean;
  codigo_responsabilidad_dian?: string | null;
  aplica_iva?: boolean;
  color_badge?: string;
  prefijo?: string;
  consecutivo_actual?: number;
  exige_referencia?: boolean;
  cuenta_inventario?: string | null;
  cuenta_costo_venta?: string | null;
  cuenta_gasto?: string | null;
  responsable?: string | null;
  direccion?: string | null;
  naturaleza?: string | null;
  afecta_costo_promedio?: boolean;
  vida_util_sugerida_meses?: number | null;
  categoria_dian?: string | null;
  modo_calculo?: string | null;
  factor_porcentaje?: number | null;
  es_constitutivo_salario?: boolean;
  afecta_ibc?: boolean;
  afecta_retefuente?: boolean;
  afecta_prestaciones?: boolean;
  cuenta_puc_codigo?: string | null;
  aplica_auxilio_transporte?: boolean;
  aplica_prestaciones_sociales?: boolean;
  aplica_vacaciones?: boolean;
  cotiza_salud_empleado?: boolean;
  cotiza_pension_empleado?: boolean;
  cotiza_pension_empleador?: boolean;
  cotiza_parafiscales?: boolean;
  cotiza_arl?: boolean;
  porcentaje_salud_empleador?: number | null;
  factor_ibc_porcentaje?: number | null;
  salario_minimo_smmlv?: number | null;
  es_salario_integral_defecto?: boolean;
  requiere_fecha_fin?: boolean;
  naturaleza_modulo?: string | null;
  cuenta_pasivo_codigo?: string | null;
  cuenta_gasto_o_interes_codigo?: string | null;
  cuenta_puente_codigo?: string | null;
  prefijo_documento?: string | null;
  requiere_documento_soporte?: boolean;
  modulo?: string | null;
  monto_desde?: number | null;
  monto_hasta?: number | null;
  rol_aprobador_requerido?: string | null;
  requiere_doble_aprobacion?: boolean;
  tipo?: string | null;
  presupuesto_mensual?: number | null;
  activo: boolean;
  es_sistema: boolean;
  en_uso?: boolean;
  conteo_usos?: number;
  created_at: string;
}

@Injectable({
  providedIn: 'root',
})
export class ParametrosService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiUrl}/parametros`;

  sembrarCatalogos(): Observable<{ mensaje: string }> {
    return this.http.post<{ mensaje: string }>(`${this.apiUrl}/sembrar`, {});
  }

  // 1. Tipos de Identificación
  obtenerTiposIdentificacion(): Observable<ParametroItem[]> {
    return this.http.get<ParametroItem[]>(`${this.apiUrl}/tipos-identificacion`);
  }

  crearTipoIdentificacion(data: Partial<ParametroItem>): Observable<ParametroItem> {
    return this.http.post<ParametroItem>(`${this.apiUrl}/tipos-identificacion`, data);
  }

  // 2. Tipos de Persona
  obtenerTiposPersona(): Observable<ParametroItem[]> {
    return this.http.get<ParametroItem[]>(`${this.apiUrl}/tipos-persona`);
  }

  crearTipoPersona(data: Partial<ParametroItem>): Observable<ParametroItem> {
    return this.http.post<ParametroItem>(`${this.apiUrl}/tipos-persona`, data);
  }

  // 3. Regímenes Fiscales
  obtenerRegimenesFiscales(): Observable<ParametroItem[]> {
    return this.http.get<ParametroItem[]>(`${this.apiUrl}/regimenes-fiscales`);
  }

  crearRegimenFiscal(data: Partial<ParametroItem>): Observable<ParametroItem> {
    return this.http.post<ParametroItem>(`${this.apiUrl}/regimenes-fiscales`, data);
  }

  // 4. Clasificaciones de Terceros
  obtenerClasificacionesTercero(): Observable<ParametroItem[]> {
    return this.http.get<ParametroItem[]>(`${this.apiUrl}/clasificaciones-tercero`);
  }

  crearClasificacionTercero(data: Partial<ParametroItem>): Observable<ParametroItem> {
    return this.http.post<ParametroItem>(`${this.apiUrl}/clasificaciones-tercero`, data);
  }

  // 5. Tipos de Comprobantes Contables
  obtenerTiposComprobante(): Observable<ParametroItem[]> {
    return this.http.get<ParametroItem[]>(`${this.apiUrl}/tipos-comprobante`);
  }

  crearTipoComprobante(data: Partial<ParametroItem>): Observable<ParametroItem> {
    return this.http.post<ParametroItem>(`${this.apiUrl}/tipos-comprobante`, data);
  }

  // 6. Métodos de Pago
  obtenerMetodosPago(): Observable<ParametroItem[]> {
    return this.http.get<ParametroItem[]>(`${this.apiUrl}/metodos-pago`);
  }

  crearMetodoPago(data: Partial<ParametroItem>): Observable<ParametroItem> {
    return this.http.post<ParametroItem>(`${this.apiUrl}/metodos-pago`, data);
  }

  // 7. Departamentos DANE
  obtenerDepartamentos(): Observable<DepartamentoItem[]> {
    return this.http.get<DepartamentoItem[]>(`${this.apiUrl}/departamentos`);
  }

  // 8. Municipios DANE
  buscarMunicipios(termino?: string, departamentoCodigo?: string): Observable<MunicipioItem[]> {
    let params: any = {};
    if (termino) params.q = termino;
    if (departamentoCodigo) params.departamento_codigo = departamentoCodigo;
    return this.http.get<MunicipioItem[]>(`${this.apiUrl}/municipios`, { params });
  }

  // 9. Unidades de Medida
  obtenerUnidadesMedida(): Observable<ParametroItem[]> {
    return this.http.get<ParametroItem[]>(`${this.apiUrl}/unidades-medida`);
  }

  crearUnidadMedida(data: Partial<ParametroItem>): Observable<ParametroItem> {
    return this.http.post<ParametroItem>(`${this.apiUrl}/unidades-medida`, data);
  }

  // 10. Categorías de Artículos
  obtenerCategoriasArticulos(): Observable<ParametroItem[]> {
    return this.http.get<ParametroItem[]>(`${this.apiUrl}/categorias-articulos`);
  }

  crearCategoriaArticulo(data: Partial<ParametroItem>): Observable<ParametroItem> {
    return this.http.post<ParametroItem>(`${this.apiUrl}/categorias-articulos`, data);
  }

  // 11. Bodegas de Almacenamiento
  obtenerBodegas(): Observable<ParametroItem[]> {
    return this.http.get<ParametroItem[]>(`${this.apiUrl}/bodegas`);
  }

  crearBodega(data: Partial<ParametroItem>): Observable<ParametroItem> {
    return this.http.post<ParametroItem>(`${this.apiUrl}/bodegas`, data);
  }

  // 12. Tipos de Movimientos de Inventario
  obtenerTiposMovimiento(): Observable<ParametroItem[]> {
    return this.http.get<ParametroItem[]>(`${this.apiUrl}/tipos-movimiento`);
  }

  crearTipoMovimiento(data: Partial<ParametroItem>): Observable<ParametroItem> {
    return this.http.post<ParametroItem>(`${this.apiUrl}/tipos-movimiento`, data);
  }

  // 13. Categorías de Activos Fijos (NIC 16)
  obtenerCategoriasActivos(): Observable<ParametroItem[]> {
    return this.http.get<ParametroItem[]>(`${this.apiUrl}/categorias-activos`);
  }

  crearCategoriaActivo(data: Partial<ParametroItem>): Observable<ParametroItem> {
    return this.http.post<ParametroItem>(`${this.apiUrl}/categorias-activos`, data);
  }

  // 14. Ubicaciones Físicas de Activos Fijos
  obtenerUbicacionesActivos(): Observable<ParametroItem[]> {
    return this.http.get<ParametroItem[]>(`${this.apiUrl}/ubicaciones-activos`);
  }

  crearUbicacionActivo(data: Partial<ParametroItem>): Observable<ParametroItem> {
    return this.http.post<ParametroItem>(`${this.apiUrl}/ubicaciones-activos`, data);
  }

  // 15. Conceptos de Nómina Electrónica (Devengos y Deducciones)
  obtenerConceptosNomina(): Observable<ParametroItem[]> {
    return this.http.get<ParametroItem[]>(`${this.apiUrl}/conceptos-nomina`);
  }

  crearConceptoNomina(data: Partial<ParametroItem>): Observable<ParametroItem> {
    return this.http.post<ParametroItem>(`${this.apiUrl}/conceptos-nomina`, data);
  }

  // 16. Tipos de Contrato Laboral (Reglas parametrizables)
  obtenerTiposContratoNomina(): Observable<ParametroItem[]> {
    return this.http.get<ParametroItem[]>(`${this.apiUrl}/tipos-contrato-nomina`);
  }

  crearTipoContratoNomina(data: Partial<ParametroItem>): Observable<ParametroItem> {
    return this.http.post<ParametroItem>(`${this.apiUrl}/tipos-contrato-nomina`, data);
  }

  // 17. Tipos de Pasivo y Obligaciones Parametrizables
  obtenerTiposPasivoObligacion(): Observable<ParametroItem[]> {
    return this.http.get<ParametroItem[]>(`${this.apiUrl}/tipos-pasivo-obligacion`);
  }

  crearTipoPasivoObligacion(data: Partial<ParametroItem>): Observable<ParametroItem> {
    return this.http.post<ParametroItem>(`${this.apiUrl}/tipos-pasivo-obligacion`, data);
  }

  // 18. Reglas de Aprobación de Compras y Pagos
  obtenerReglasAprobacionCompra(): Observable<ParametroItem[]> {
    return this.http.get<ParametroItem[]>(`${this.apiUrl}/reglas-aprobacion-compra`);
  }

  crearReglaAprobacionCompra(data: Partial<ParametroItem>): Observable<ParametroItem> {
    return this.http.post<ParametroItem>(`${this.apiUrl}/reglas-aprobacion-compra`, data);
  }

  // 19. Centros de Costos
  obtenerCentrosCosto(): Observable<ParametroItem[]> {
    return this.http.get<ParametroItem[]>(`${this.apiUrl}/centros-costo`);
  }

  crearCentroCosto(data: Partial<ParametroItem>): Observable<ParametroItem> {
    return this.http.post<ParametroItem>(`${this.apiUrl}/centros-costo`, data);
  }

  // Activar / Inactivar-Anular
  cambiarEstado(catalogo: string, id: string, activo: boolean): Observable<ParametroItem> {
    return this.http.patch<ParametroItem>(`${this.apiUrl}/${catalogo}/${id}/estado`, { activo });
  }

  anularParametro(catalogo: string, id: string): Observable<ParametroItem> {
    return this.http.post<ParametroItem>(`${this.apiUrl}/${catalogo}/${id}/anular`, {});
  }

  // Actualizar atributos de parámetro
  actualizarParametro(catalogo: string, id: string, data: Partial<ParametroItem>): Observable<ParametroItem> {
    return this.http.patch<ParametroItem>(`${this.apiUrl}/${catalogo}/${id}`, data);
  }

  // Eliminar parámetro personalizado no asociado
  eliminarParametro(catalogo: string, id: string): Observable<{ mensaje: string }> {
    return this.http.delete<{ mensaje: string }>(`${this.apiUrl}/${catalogo}/${id}`);
  }
}
