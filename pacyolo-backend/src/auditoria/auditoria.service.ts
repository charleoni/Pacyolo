import { Injectable, Logger, OnModuleInit, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash } from 'crypto';
import { DataSource, Repository } from 'typeorm';
import { AuditoriaLog } from './entities/auditoria-log.entity.js';
import { ConsultaAuditoriaDto } from './dto/consulta-auditoria.dto.js';

@Injectable()
export class AuditoriaService implements OnModuleInit {
  private readonly logger = new Logger(AuditoriaService.name);

  constructor(
    @InjectRepository(AuditoriaLog)
    private readonly auditRepo: Repository<AuditoriaLog>,
    @Optional()
    private readonly dataSource?: DataSource,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.asegurarProteccionWormDb();
  }

  /**
   * Instala triggers PostgreSQL WORM (Write-Once-Read-Many) sobre core.core_audit_logs
   * para impedir cualquier UPDATE, DELETE o TRUNCATE incluso por SUPER_ADMIN o SQL directo.
   */
  async asegurarProteccionWormDb(): Promise<boolean> {
    if (!this.dataSource || typeof this.dataSource.query !== 'function') {
      return false;
    }
    try {
      await this.dataSource.query(`
        CREATE OR REPLACE FUNCTION core.fn_bloquear_modificacion_auditoria()
        RETURNS trigger AS $$
        BEGIN
          RAISE EXCEPTION 'WORM AUDIT GUARD: Las pistas de auditoria son estrictamente inmutables incluso para SUPER_ADMIN o DBA.';
        END;
        $$ LANGUAGE plpgsql;

        DROP TRIGGER IF EXISTS trg_core_audit_logs_worm ON core.core_audit_logs;
        CREATE TRIGGER trg_core_audit_logs_worm
        BEFORE UPDATE OR DELETE ON core.core_audit_logs
        FOR EACH ROW EXECUTE FUNCTION core.fn_bloquear_modificacion_auditoria();

        DROP TRIGGER IF EXISTS trg_core_audit_logs_worm_truncate ON core.core_audit_logs;
        CREATE TRIGGER trg_core_audit_logs_worm_truncate
        BEFORE TRUNCATE ON core.core_audit_logs
        FOR EACH STATEMENT EXECUTE FUNCTION core.fn_bloquear_modificacion_auditoria();
      `);
      return true;
    } catch (err: any) {
      this.logger.warn(`No se pudo verificar/instalar trigger WORM en BD: ${err?.message}`);
      return false;
    }
  }

  canonicalizarJson(value: any): string {
    if (value === null || value === undefined) return 'null';
    if (Array.isArray(value)) {
      return `[${value.map((v) => this.canonicalizarJson(v)).join(',')}]`;
    }
    if (typeof value === 'object') {
      if (value instanceof Date) return JSON.stringify(value.toISOString());
      const keys = Object.keys(value).sort();
      return `{${keys.map((k) => `${JSON.stringify(k)}:${this.canonicalizarJson(value[k])}`).join(',')}}`;
    }
    return JSON.stringify(value);
  }

  /**
   * Sanitiza objetos antes de almacenarlos en JSONB para evitar persistir credenciales o tokens.
   */
  private sanitizarPayload(data: any): any {
    if (!data || typeof data !== 'object') return data;
    const copia = JSON.parse(JSON.stringify(data));

    const clavesSensibles = ['password', 'password_hash', 'token', 'access_token', 'refresh_token', 'secret', 'api_key'];

    const limpiar = (obj: any) => {
      if (!obj || typeof obj !== 'object') return;
      for (const key of Object.keys(obj)) {
        if (clavesSensibles.includes(key.toLowerCase())) {
          obj[key] = '***REDACTED***';
        } else if (typeof obj[key] === 'object') {
          limpiar(obj[key]);
        }
      }
    };

    limpiar(copia);
    return copia;
  }

  /**
   * Calcula el sello SHA-256 determinístico encadenado de una pista de auditoría.
   */
  calcularHashPista(
    payload: {
      empresa_id: string | null;
      usuario_id: string | null;
      accion: string;
      modulo: string;
      entidad_id: string | null;
      ruta: string;
      secuencia_cadena: string;
      hash_anterior: string;
    },
  ): string {
    const base = [
      payload.secuencia_cadena,
      payload.hash_anterior,
      payload.empresa_id || 'GLOBAL',
      payload.usuario_id || 'ANONIMO',
      payload.accion || '',
      payload.modulo || '',
      payload.entidad_id || '',
      payload.ruta || '',
    ].join('|');
    return createHash('sha256').update(base).digest('hex');
  }

  /**
   * Hash V2 tamper-evident: sella cadena, actor, ruta, estado HTTP y payload completo (antes/después).
   */
  calcularHashPistaV2(payload: {
    empresa_id: string | null;
    usuario_id: string | null;
    usuario_email: string;
    rol_actor: string | null;
    ip_address: string;
    metodo_http: string;
    accion: string;
    modulo: string;
    entidad_id: string | null;
    ruta: string;
    status_code: number | null;
    datos_anteriores: any;
    datos_nuevos: any;
    secuencia_cadena: string;
    hash_anterior: string;
  }): string {
    const base = [
      'V2',
      payload.secuencia_cadena,
      payload.hash_anterior,
      payload.empresa_id || 'GLOBAL',
      payload.usuario_id || 'ANONIMO',
      payload.usuario_email || 'ANONIMO',
      payload.rol_actor || 'SIN_ROL',
      payload.ip_address || 'UNKNOWN',
      payload.metodo_http || 'INTERNAL',
      payload.accion || '',
      payload.modulo || '',
      payload.entidad_id || '',
      payload.ruta || '',
      payload.status_code !== null && payload.status_code !== undefined ? String(payload.status_code) : '',
      this.canonicalizarJson(payload.datos_anteriores),
      this.canonicalizarJson(payload.datos_nuevos),
    ].join('|');
    return createHash('sha256').update(base).digest('hex');
  }

  /**
   * Registra una pista de auditoría inmutable encadenada con SHA-256 V2 y lock atómico en BD.
   */
  async registrarLog(logData: Partial<AuditoriaLog>): Promise<AuditoriaLog | null> {
    try {
      const rutaFinal = logData.ruta || '/internal';
      const metodoFinal = logData.metodo_http || 'INTERNAL';
      const emailFinal = logData.usuario_email || 'ANONIMO';
      const ipFinal = logData.ip_address || 'UNKNOWN';
      const rolFinal = logData.rol_actor || null;
      const datosAnt = this.sanitizarPayload(logData.datos_anteriores ?? null);
      const datosNuev = this.sanitizarPayload(logData.datos_nuevos ?? null);

      const construirYGuardar = async (repo: Repository<AuditoriaLog>) => {
        let ultimo: AuditoriaLog | null = null;
        try {
          ultimo =
            (await repo.findOne?.({
              where: {},
              order: { created_at: 'DESC', id: 'DESC' },
            })) ?? null;
        } catch {
          ultimo = null;
        }

        const secuencia = String((Number(ultimo?.secuencia_cadena || 0) || 0) + 1);
        const hashAnterior = ultimo?.hash_registro || 'GENESIS_PACYOLO_AUDIT_V1';

        const nuevoLog = repo.create({
          ...logData,
          usuario_email: emailFinal,
          rol_actor: rolFinal,
          ip_address: ipFinal,
          metodo_http: metodoFinal,
          ruta: rutaFinal,
          datos_anteriores: datosAnt,
          datos_nuevos: datosNuev,
          secuencia_cadena: secuencia,
          hash_anterior: hashAnterior,
          hash_version: 'V2',
          hash_registro: this.calcularHashPistaV2({
            empresa_id: logData.empresa_id ?? null,
            usuario_id: logData.usuario_id ?? null,
            usuario_email: emailFinal,
            rol_actor: rolFinal,
            ip_address: ipFinal,
            metodo_http: metodoFinal,
            accion: logData.accion || '',
            modulo: logData.modulo || '',
            entidad_id: logData.entidad_id ?? null,
            ruta: rutaFinal,
            status_code: logData.status_code ?? null,
            datos_anteriores: datosAnt,
            datos_nuevos: datosNuev,
            secuencia_cadena: secuencia,
            hash_anterior: hashAnterior,
          }),
        });

        return await repo.save(nuevoLog);
      };

      if (this.dataSource && typeof this.dataSource.transaction === 'function') {
        return await this.dataSource.transaction(async (manager) => {
          await manager.query("SELECT pg_advisory_xact_lock(hashtext('pacyolo_audit_chain_v2'))");
          const repo = manager.getRepository(AuditoriaLog);
          return await construirYGuardar(repo);
        });
      }

      return await construirYGuardar(this.auditRepo);
    } catch (error: any) {
      this.logger.error(`Error persistiendo pista de auditoría: ${error.message}`, error.stack);
      return null;
    }
  }

  /**
   * Consulta pistas de auditoría aplicando filtros de seguridad multi-tenant.
   */
  async consultarLogs(
    empresaIdFiltro: string | null,
    filtros: ConsultaAuditoriaDto,
  ): Promise<{ data: AuditoriaLog[]; total: number; limit: number; offset: number }> {
    const qb = this.auditRepo.createQueryBuilder('log');

    // Restricción por tenant si aplica
    if (empresaIdFiltro) {
      qb.andWhere('(log.empresa_id = :empresaId OR log.empresa_id IS NULL)', {
        empresaId: empresaIdFiltro,
      });
    } else if (filtros.empresa_id) {
      qb.andWhere('log.empresa_id = :empresaId', { empresaId: filtros.empresa_id });
    }

    if (filtros.usuario_email) {
      qb.andWhere('LOWER(log.usuario_email) LIKE LOWER(:email)', {
        email: `%${filtros.usuario_email}%`,
      });
    }

    if (filtros.modulo) {
      qb.andWhere('log.modulo = :modulo', { modulo: filtros.modulo.toUpperCase() });
    }

    if (filtros.accion) {
      qb.andWhere('log.accion = :accion', { accion: filtros.accion.toUpperCase() });
    }

    if (filtros.desde && filtros.hasta) {
      qb.andWhere('log.created_at BETWEEN :desde AND :hasta', {
        desde: new Date(filtros.desde),
        hasta: new Date(filtros.hasta),
      });
    } else if (filtros.desde) {
      qb.andWhere('log.created_at >= :desde', { desde: new Date(filtros.desde) });
    } else if (filtros.hasta) {
      qb.andWhere('log.created_at <= :hasta', { hasta: new Date(filtros.hasta) });
    }

    qb.orderBy('log.created_at', 'DESC')
      .skip(filtros.offset || 0)
      .take(filtros.limit || 50);

    const [data, total] = await qb.getManyAndCount();

    return {
      data,
      total,
      limit: filtros.limit || 50,
      offset: filtros.offset || 0,
    };
  }

  /**
   * Obtiene una pista específica por ID
   */
  async obtenerDetalle(id: string): Promise<AuditoriaLog | null> {
    return await this.auditRepo.findOne({ where: { id } });
  }

  /**
   * Resumen de actividades recientes (para tarjetas de auditoría y métricas del dashboard)
   */
  async obtenerResumenReciente(empresaId?: string): Promise<{ total24h: number; porModulo: Record<string, number> }> {
    const hace24h = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const qb = this.auditRepo.createQueryBuilder('log')
      .where('log.created_at >= :hace24h', { hace24h });

    if (empresaId) {
      qb.andWhere('(log.empresa_id = :empresaId OR log.empresa_id IS NULL)', { empresaId });
    }

    const logs = await qb.select(['log.modulo']).getMany();
    const porModulo: Record<string, number> = {};
    for (const l of logs) {
      porModulo[l.modulo] = (porModulo[l.modulo] || 0) + 1;
    }

    return {
      total24h: logs.length,
      porModulo,
    };
  }

  /**
   * Verifica la integridad criptográfica completa (SHA-256 V1/V2 + continuidad + triggers WORM).
   */
  async verificarCadenaIntegridad(empresaId?: string): Promise<{
    worm_db_protegido: boolean;
    worm_truncate_protegido: boolean;
    total_registros_evaluados: number;
    registros_v2_payload_completo: number;
    registros_v1_legacy: number;
    rupturas_detectadas: number;
    integridad_intacta: boolean;
    hash_ultimo: string | null;
    detalles_ruptura: Array<{ id: string; secuencia: string | null; motivo: string }>;
  }> {
    let wormDb = false;
    let wormTrunc = false;

    if (this.dataSource && typeof this.dataSource.query === 'function') {
      try {
        const trgRows: Array<{ tgname: string }> = await this.dataSource.query(
          `SELECT tgname
           FROM pg_trigger
           WHERE tgrelid = 'core.core_audit_logs'::regclass
             AND NOT tgisinternal`,
        );
        const names = (trgRows || []).map((t) => t.tgname);
        wormDb = names.includes('trg_core_audit_logs_worm');
        wormTrunc = names.includes('trg_core_audit_logs_worm_truncate');
      } catch {
        wormDb = false;
      }
    }

    const todos = await this.auditRepo.find({
      order: { created_at: 'ASC', id: 'ASC' },
    });

    const rupturas: Array<{ id: string; secuencia: string | null; motivo: string }> = [];
    let countV2 = 0;
    let countV1 = 0;
    let evaluados = 0;
    let hashPrevioGlobal: string | null = null;
    let seqPrevGlobal: number | null = null;

    for (const log of todos) {
      const enScopeEmpresa = !empresaId || log.empresa_id === empresaId || log.empresa_id === null;

      if (!log.hash_registro || !log.secuencia_cadena || !log.hash_anterior) {
        if (enScopeEmpresa) evaluados++;
        continue;
      }

      const seqActual = Number(log.secuencia_cadena);
      if (hashPrevioGlobal !== null && log.hash_anterior !== hashPrevioGlobal && seqPrevGlobal !== null && seqActual === seqPrevGlobal + 1) {
        if (enScopeEmpresa) {
          rupturas.push({
            id: log.id,
            secuencia: log.secuencia_cadena,
            motivo: 'El hash_anterior no coincide con el hash_registro del eslabón inmediatamente anterior.',
          });
        }
      }

      const version = (log as any).hash_version === 'V2' ? 'V2' : 'V1';
      if (version === 'V2') countV2++;
      else countV1++;

      const hashEsperado: string =
        version === 'V2'
          ? this.calcularHashPistaV2({
              empresa_id: log.empresa_id,
              usuario_id: log.usuario_id,
              usuario_email: log.usuario_email,
              rol_actor: (log as any).rol_actor ?? null,
              ip_address: log.ip_address,
              metodo_http: log.metodo_http,
              accion: log.accion,
              modulo: log.modulo,
              entidad_id: log.entidad_id,
              ruta: log.ruta,
              status_code: log.status_code,
              datos_anteriores: log.datos_anteriores ?? null,
              datos_nuevos: log.datos_nuevos ?? null,
              secuencia_cadena: log.secuencia_cadena,
              hash_anterior: log.hash_anterior,
            })
          : this.calcularHashPista({
              empresa_id: log.empresa_id,
              usuario_id: log.usuario_id,
              accion: log.accion,
              modulo: log.modulo,
              entidad_id: log.entidad_id,
              ruta: log.ruta,
              secuencia_cadena: log.secuencia_cadena,
              hash_anterior: log.hash_anterior,
            });

      if (hashEsperado !== log.hash_registro && enScopeEmpresa) {
        rupturas.push({
          id: log.id,
          secuencia: log.secuencia_cadena,
          motivo: `Hash SHA-256 (${version}) alterado o inconsistente con el contenido de la pista.`,
        });
      }

      if (enScopeEmpresa) evaluados++;
      hashPrevioGlobal = log.hash_registro;
      seqPrevGlobal = seqActual;
    }

    return {
      worm_db_protegido: wormDb,
      worm_truncate_protegido: wormTrunc,
      total_registros_evaluados: evaluados,
      registros_v2_payload_completo: countV2,
      registros_v1_legacy: countV1,
      rupturas_detectadas: rupturas.length,
      integridad_intacta: rupturas.length === 0,
      hash_ultimo: hashPrevioGlobal,
      detalles_ruptura: rupturas.slice(0, 50),
    };
  }
}
