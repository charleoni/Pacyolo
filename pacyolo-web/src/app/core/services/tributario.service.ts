import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { AuthService } from './auth.service';
import { environment } from '../../../environments/environment';

@Injectable({ providedIn: 'root' })
export class TributarioService {
  private readonly http = inject(HttpClient);
  private readonly authService = inject(AuthService);
  private readonly apiUrl = `${environment.apiUrl}/tributario`;

  private getEmpresaId(): string {
    return this.authService.empresaActiva()?.empresa_id || '';
  }

  preAuditoria(anio: number): Observable<any> {
    const params = new HttpParams()
      .set('empresa_id', this.getEmpresaId())
      .set('anio', String(anio));
    return this.http.get<any>(`${this.apiUrl}/pre-auditoria`, { params });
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

  pagarDeclaracion(
    id: string,
    payload: { fecha_pago: string; cuenta_banco_id: string; cuenta_pasivo_id?: string; referencia_pago?: string },
  ): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/declaraciones/${id}/pagar`, {
      ...payload,
      empresa_id: this.getEmpresaId(),
    });
  }

  anularPagoDeclaracion(id: string, motivo: string): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/declaraciones/${id}/anular-pago`, {
      empresa_id: this.getEmpresaId(),
      motivo,
    });
  }

  anularDeclaracion(id: string, motivo: string): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/declaraciones/${id}/anular`, {
      empresa_id: this.getEmpresaId(),
      motivo,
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

  sembrarMapeos(): Observable<any[]> {
    return this.http.post<any[]>(`${this.apiUrl}/exogena/mapeos/sembrar`, {
      empresa_id: this.getEmpresaId(),
    });
  }

  eliminarMapeo(id: string): Observable<any> {
    const params = new HttpParams().set('empresa_id', this.getEmpresaId());
    return this.http.delete<any>(`${this.apiUrl}/exogena/mapeos/${id}`, { params });
  }

  cuadreExogena(anio: number): Observable<any> {
    const params = new HttpParams()
      .set('empresa_id', this.getEmpresaId())
      .set('anio', String(anio));
    return this.http.get<any>(`${this.apiUrl}/exogena/cuadre`, { params });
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

  enviarCertificadosMasivo(payload: {
    anio: number;
    tipo: 'RETEFUENTE' | 'RETEIVA' | 'RETEICA' | 'FORMULARIO_220';
    tercero_ids?: string[];
  }): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/certificados/enviar-masivo`, {
      ...payload,
      empresa_id: this.getEmpresaId(),
    });
  }

  listarTarifasRst(): Observable<any[]> {
    const params = new HttpParams().set('empresa_id', this.getEmpresaId());
    return this.http.get<any[]>(`${this.apiUrl}/rst/tarifas`, { params });
  }

  sembrarTarifasRst(): Observable<any[]> {
    return this.http.post<any[]>(`${this.apiUrl}/rst/tarifas/sembrar`, {
      empresa_id: this.getEmpresaId(),
    });
  }

  guardarTarifaRst(payload: any): Observable<any> {
    return this.http.put<any>(`${this.apiUrl}/rst/tarifas`, {
      ...payload,
      empresa_id: this.getEmpresaId(),
    });
  }

  eliminarTarifaRst(id: string): Observable<any> {
    const params = new HttpParams().set('empresa_id', this.getEmpresaId());
    return this.http.delete<any>(`${this.apiUrl}/rst/tarifas/${id}`, { params });
  }

  liquidarRst2593(payload: any): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/declaraciones/rst-2593`, {
      ...payload,
      empresa_id: this.getEmpresaId(),
    });
  }
}
