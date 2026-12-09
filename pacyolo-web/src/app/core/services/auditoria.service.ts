import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';

import { environment } from '../../../environments/environment';

export interface AuditoriaLogItem {
  id: string;
  empresa_id: string | null;
  usuario_id: string | null;
  usuario_email: string;
  rol_actor?: string | null;
  ip_address: string;
  user_agent: string | null;
  metodo_http: string;
  ruta: string;
  accion: string;
  modulo: string;
  entidad_id: string | null;
  datos_anteriores: any | null;
  datos_nuevos: any | null;
  status_code: number | null;
  duracion_ms: number | null;
  secuencia_cadena?: string | null;
  hash_anterior?: string | null;
  hash_registro?: string | null;
  hash_version?: string;
  created_at: string;
}

export interface VerificacionIntegridadAuditoria {
  worm_db_protegido: boolean;
  worm_truncate_protegido: boolean;
  total_registros_evaluados: number;
  registros_v2_payload_completo: number;
  registros_v1_legacy: number;
  rupturas_detectadas: number;
  integridad_intacta: boolean;
  hash_ultimo: string | null;
  detalles_ruptura: Array<{ id: string; secuencia: string | null; motivo: string }>;
}

export interface ConsultaAuditoriaResponse {
  data: AuditoriaLogItem[];
  total: number;
  limit: number;
  offset: number;
}

export interface ResumenAuditoriaResponse {
  total24h: number;
  porModulo: Record<string, number>;
}

@Injectable({
  providedIn: 'root',
})
export class AuditoriaService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiUrl}/auditoria`;

  consultarLogs(filtros?: {
    modulo?: string;
    accion?: string;
    usuario_email?: string;
    limit?: number;
    offset?: number;
  }): Observable<ConsultaAuditoriaResponse> {
    let params = new HttpParams();
    if (filtros?.modulo) params = params.set('modulo', filtros.modulo);
    if (filtros?.accion) params = params.set('accion', filtros.accion);
    if (filtros?.usuario_email) params = params.set('usuario_email', filtros.usuario_email);
    if (filtros?.limit) params = params.set('limit', filtros.limit.toString());
    if (filtros?.offset) params = params.set('offset', filtros.offset.toString());

    return this.http.get<ConsultaAuditoriaResponse>(this.apiUrl, { params });
  }

  obtenerResumen(): Observable<ResumenAuditoriaResponse> {
    return this.http.get<ResumenAuditoriaResponse>(`${this.apiUrl}/resumen`);
  }

  obtenerDetalle(id: string): Observable<AuditoriaLogItem> {
    return this.http.get<AuditoriaLogItem>(`${this.apiUrl}/${id}`);
  }

  verificarIntegridad(): Observable<VerificacionIntegridadAuditoria> {
    return this.http.get<VerificacionIntegridadAuditoria>(`${this.apiUrl}/verificar-integridad`);
  }
}
