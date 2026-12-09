import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { AuthService } from './auth.service';

import { environment } from '../../../environments/environment';

@Injectable({ providedIn: 'root' })
export class AuditoriaEnterpriseService {
  private readonly http = inject(HttpClient);
  private readonly authService = inject(AuthService);
  private readonly baseUrl = `${environment.apiUrl}/auditoria-enterprise`;

  ejecutarYCertificar(fecha_corte?: string): Observable<any> {
    return this.http.post(`${this.baseUrl}/ejecutar`, fecha_corte ? { fecha_corte } : {});
  }

  listarCertificaciones(): Observable<any[]> {
    return this.http.get<any[]>(`${this.baseUrl}/certificaciones`);
  }

  listarMapeosXbrl(): Observable<any[]> {
    return this.http.get<any[]>(`${this.baseUrl}/xbrl/mapeos`);
  }

  guardarMapeoXbrl(payload: {
    puc_id: string;
    grupo_niif: 'GRUPO_1_PLENAS' | 'GRUPO_2_PYMES';
    etiqueta_xbrl: string;
    estado_financiero: string;
    descripcion_taxonomia?: string;
  }): Observable<any> {
    return this.http.post(`${this.baseUrl}/xbrl/mapeos`, payload);
  }

  exportarXbrl(payload: {
    fecha_inicio: string;
    fecha_corte: string;
    grupo_niif: 'GRUPO_1_PLENAS' | 'GRUPO_2_PYMES';
    codigo_ciiu?: string;
  }): Observable<any> {
    return this.http.post(`${this.baseUrl}/xbrl/exportar`, payload);
  }

  listarCuentasPuc(): Observable<any[]> {
    const empresaId = this.authService.empresaActiva()?.empresa_id || '';
    return this.http.get<any[]>(`${environment.apiUrl}/puc/empresa/${empresaId}`);
  }
}
