import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  Logger,
  Optional,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { Observable, from, throwError } from 'rxjs';
import { tap, catchError, switchMap } from 'rxjs/operators';
import { AuditoriaService } from '../auditoria.service.js';

const MAPA_TABLAS_SNAPSHOT: Array<{ match: string; tabla: string }> = [
  { match: '/terceros/', tabla: 'core.core_terceros' },
  { match: '/empresas/', tabla: 'core.core_empresas' },
  { match: '/inventarios/articulos/', tabla: 'core.inv_articulos' },
  { match: '/inventarios/ajustes/', tabla: 'core.inv_notas_ajuste' },
  { match: '/compras/ordenes/', tabla: 'core.com_ordenes_compra' },
  { match: '/ventas/notas-credito/', tabla: 'core.ven_notas_credito' },
  { match: '/ventas/', tabla: 'core.ven_facturas_venta' },
  { match: '/asientos/', tabla: 'contabilidad.cont_asientos' },
  { match: '/puc/', tabla: 'contabilidad.cont_puc_cuentas' },
  { match: '/impuestos/', tabla: 'contabilidad.cont_impuestos_reglas' },
  { match: '/mapeo/', tabla: 'contabilidad.cont_plantillas_mapeo' },
  { match: '/cxp/', tabla: 'contabilidad.cxp_cuentas_por_pagar' },
  { match: '/cxc/anticipos/', tabla: 'contabilidad.cont_anticipos_clientes' },
  { match: '/cxc/', tabla: 'contabilidad.cxc_cuentas_por_cobrar' },
  { match: '/tesoreria/cajas-menores/gastos/', tabla: 'contabilidad.tes_cajas_menores_gastos' },
  { match: '/tesoreria/cajas-menores/', tabla: 'contabilidad.tes_cajas_menores' },
  { match: '/tesoreria/cuentas-bancarias/', tabla: 'contabilidad.tes_cuentas_bancarias' },
  { match: '/tesoreria/cajas-mayores/turnos/', tabla: 'contabilidad.tes_cajas_turnos' },
  { match: '/tesoreria/cajas-mayores/traslados/', tabla: 'contabilidad.tes_traslados_fondos' },
  { match: '/tesoreria/cajas-mayores/', tabla: 'contabilidad.tes_cajas_mayores' },
  { match: '/tesoreria/programador/lotes/', tabla: 'contabilidad.tes_programaciones_pago' },
  { match: '/tesoreria/programador/recurrentes/', tabla: 'contabilidad.tes_pagos_recurrentes' },
  { match: '/pasivos/obligaciones/', tabla: 'contabilidad.fin_obligaciones_financieras' },
  { match: '/activos-fijos/', tabla: 'contabilidad.activos_fijos' },
  { match: '/nomina/contratos/', tabla: 'contabilidad.nom_contratos' },
  { match: '/nomina/periodos/', tabla: 'contabilidad.nom_periodos' },
  { match: '/parametros/centros-costo/', tabla: 'core.core_centros_costo' },
  { match: '/parametros/bodegas/', tabla: 'core.param_bodegas' },
  { match: '/tributario/declaraciones/', tabla: 'contabilidad.trib_declaraciones' },
];

@Injectable()
export class AuditInterceptor implements NestInterceptor {
  private readonly logger = new Logger(AuditInterceptor.name);

  constructor(
    private readonly auditoriaService: AuditoriaService,
    @Optional()
    private readonly dataSource?: DataSource,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const httpCtx = context.switchToHttp();
    const req = httpCtx.getRequest();
    const res = httpCtx.getResponse();

    const metodo = req.method ? req.method.toUpperCase() : 'UNKNOWN';
    const rutaOriginal = req.originalUrl || req.url || '';

    if (
      rutaOriginal.startsWith('/api/docs') ||
      rutaOriginal.includes('favicon.ico') ||
      rutaOriginal === '/api/v1' ||
      rutaOriginal === '/'
    ) {
      return next.handle();
    }

    const esMutacion = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(metodo);
    if (!esMutacion) {
      return next.handle();
    }

    const inicio = Date.now();
    const ip =
      (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
      req.socket?.remoteAddress ||
      '127.0.0.1';
    const userAgent = (req.headers['user-agent'] as string) || 'UNKNOWN';
    const modulo = this.deducirModulo(rutaOriginal);
    const accion = this.deducirAccion(metodo, rutaOriginal);

    return from(this.capturarSnapshotAnterior(metodo, rutaOriginal, req)).pipe(
      switchMap((snapshotAnterior) =>
        next.handle().pipe(
          tap((responseBody) => {
            const duracion = Date.now() - inicio;
            const statusCode = res.statusCode || 200;
            const usuario = req.user;
            const usuarioEmail = usuario?.email || req.body?.email || responseBody?.usuario?.email || 'ANONIMO';
            const usuarioId = usuario?.sub || usuario?.id || responseBody?.usuario?.id || null;
            const empresaId = this.resolverEmpresaId(req, usuario, responseBody, rutaOriginal);
            const rolActor = this.resolverRolActor(usuario, empresaId);

            const entidadId =
              req.params?.id ||
              responseBody?.id ||
              responseBody?.asiento?.id ||
              responseBody?.orden?.id ||
              null;

            this.auditoriaService
              .registrarLog({
                empresa_id: empresaId,
                usuario_id: usuarioId,
                usuario_email: usuarioEmail,
                rol_actor: rolActor,
                ip_address: ip,
                user_agent: userAgent,
                metodo_http: metodo,
                ruta: rutaOriginal,
                accion,
                modulo,
                entidad_id: entidadId ? String(entidadId) : null,
                datos_anteriores: snapshotAnterior,
                datos_nuevos: req.body && Object.keys(req.body).length > 0 ? req.body : { resultado_id: entidadId },
                status_code: statusCode,
                duracion_ms: duracion,
              })
              .catch((err) => {
                this.logger.error(`Error guardando auditoría: ${err.message}`);
              });
          }),
          catchError((err) => {
            const duracion = Date.now() - inicio;
            const statusCode = err.status || 500;
            const usuario = req.user;
            const usuarioEmail = usuario?.email || req.body?.email || 'ANONIMO';
            const usuarioId = usuario?.sub || usuario?.id || null;
            const empresaId = this.resolverEmpresaId(req, usuario, null, rutaOriginal);
            const rolActor = this.resolverRolActor(usuario, empresaId);

            this.auditoriaService
              .registrarLog({
                empresa_id: empresaId,
                usuario_id: usuarioId,
                usuario_email: usuarioEmail,
                rol_actor: rolActor,
                ip_address: ip,
                user_agent: userAgent,
                metodo_http: metodo,
                ruta: rutaOriginal,
                accion: `${accion}_FALLIDO`,
                modulo,
                entidad_id: req.params?.id || null,
                datos_anteriores: snapshotAnterior,
                datos_nuevos: {
                  requestBody: req.body,
                  error: err.message || 'Error en ejecución',
                },
                status_code: statusCode,
                duracion_ms: duracion,
              })
              .catch((logErr) => {
                this.logger.error(`Error guardando auditoría de fallo: ${logErr.message}`);
              });

            return throwError(() => err);
          }),
        ),
      ),
    );
  }

  private resolverEmpresaId(req: any, usuario: any, responseBody: any, ruta: string): string | null {
    const header = req.headers['x-empresa-id'] as string;
    if (header) return header;
    if (req.params?.empresa_id) return req.params.empresa_id;
    if (req.query?.empresa_id) return String(req.query.empresa_id);
    if (req.body?.empresa_id) return req.body.empresa_id;
    if (responseBody?.empresa_id) return responseBody.empresa_id;
    if (ruta.includes('/empresas') && responseBody?.id) return responseBody.id;
    if (usuario?.empresas?.[0]?.empresa_id) return usuario.empresas[0].empresa_id;
    return null;
  }

  private resolverRolActor(usuario: any, empresaId: string | null): string | null {
    if (!usuario) return null;
    if (usuario.es_super_admin) return 'SUPER_ADMIN';
    if (empresaId && Array.isArray(usuario.empresas)) {
      const m = usuario.empresas.find((e: any) => e.empresa_id === empresaId);
      if (m?.rol) return m.rol;
    }
    return usuario.empresas?.[0]?.rol || null;
  }

  private async capturarSnapshotAnterior(metodo: string, ruta: string, req: any): Promise<Record<string, any> | null> {
    if (!this.dataSource || typeof this.dataSource.query !== 'function') return null;
    const id = req.params?.id || req.params?.gastoId || req.params?.turnoId;
    if (!id || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(id))) {
      return null;
    }
    const requiereBefore =
      metodo === 'PATCH' ||
      metodo === 'PUT' ||
      metodo === 'DELETE' ||
      ruta.includes('/anular') ||
      ruta.includes('/aprobar') ||
      ruta.includes('/rechazar') ||
      ruta.includes('/cerrar') ||
      ruta.includes('/pagar') ||
      ruta.includes('/baja') ||
      ruta.includes('/cruzar');
    if (!requiereBefore) return null;

    const rLower = ruta.toLowerCase();
    const mapping = MAPA_TABLAS_SNAPSHOT.find((m) => rLower.includes(m.match));
    if (!mapping) return null;

    try {
      const rows = await this.dataSource.query(`SELECT * FROM ${mapping.tabla} WHERE id = $1 LIMIT 1`, [id]);
      return rows?.[0] || null;
    } catch {
      return null;
    }
  }

  private deducirModulo(ruta: string): string {
    const r = ruta.toLowerCase();
    if (r.includes('/auth')) return 'AUTH';
    if (r.includes('/compras')) return 'COMPRAS';
    if (r.includes('/inventarios')) return 'INVENTARIOS';
    if (r.includes('/ventas')) return 'VENTAS';
    if (r.includes('/asientos')) return 'ASIENTOS';
    if (r.includes('/puc')) return 'PUC';
    if (r.includes('/terceros')) return 'TERCEROS';
    if (r.includes('/cxp')) return 'CXP';
    if (r.includes('/cxc')) return 'CXC';
    if (r.includes('/cajas-mayores')) return 'CAJAS_MAYORES';
    if (r.includes('/programador')) return 'PROGRAMADOR_PAGOS';
    if (r.includes('/tesoreria')) return 'TESORERIA';
    if (r.includes('/pasivos')) return 'PASIVOS';
    if (r.includes('/cierres')) return 'CIERRES';
    if (r.includes('/nomina')) return 'NOMINA';
    if (r.includes('/activos-fijos')) return 'ACTIVOS_FIJOS';
    if (r.includes('/tributario')) return 'TRIBUTARIO';
    if (r.includes('/centros-costo')) return 'CENTROS_COSTO';
    if (r.includes('/parametros')) return 'PARAMETROS';
    if (r.includes('/auditoria-enterprise')) return 'AUDITORIA_ENTERPRISE';
    if (r.includes('/usuarios')) return 'USUARIOS';
    if (r.includes('/empresas')) return 'EMPRESAS';
    if (r.includes('/impuestos')) return 'IMPUESTOS';
    if (r.includes('/mapeo')) return 'MAPEO';
    if (r.includes('/integracion') || r.includes('/borradores')) return 'INTEGRACION';
    if (r.includes('/webhooks')) return 'WEBHOOKS';
    return 'CORE';
  }

  private deducirAccion(metodo: string, ruta: string): string {
    const r = ruta.toLowerCase();
    if (r.includes('/login')) return 'LOGIN';
    if (r.includes('/anular')) return 'ANULAR';
    if (r.includes('/aprobar')) return 'APROBAR';
    if (r.includes('/rechazar')) return 'RECHAZAR';
    if (r.includes('/reversar')) return 'REVERSAR';
    if (r.includes('/causar')) return 'CAUSAR';
    if (r.includes('/pagar')) return 'PAGAR';
    if (r.includes('/liquidar')) return 'LIQUIDAR';
    if (r.includes('/transmitir-dian')) return 'TRANSMITIR_DIAN';
    if (r.includes('/cruzar')) return 'CRUZAR';
    if (r.includes('/depreciar')) return 'DEPRECIAR';
    if (r.includes('/cerrar-mensual')) return 'CERRAR_PERIODO';
    if (r.includes('/turnos/abrir')) return 'ABRIR_TURNO';
    if (r.includes('/cerrar')) return 'CERRAR_TURNO';
    if (r.includes('/reembolso')) return 'REEMBOLSAR';
    if (r.includes('/arqueo')) return 'ARQUEO';
    if (r.includes('/traslados')) return 'TRASLADO';
    if (r.includes('/importar')) return 'IMPORTAR';

    switch (metodo) {
      case 'POST':
        return 'CREATE';
      case 'PUT':
      case 'PATCH':
        return 'UPDATE';
      case 'DELETE':
        return 'DELETE';
      default:
        return 'OPERACION';
    }
  }
}
