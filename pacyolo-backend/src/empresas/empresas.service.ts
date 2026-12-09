import {
  Injectable,
  ConflictException,
  NotFoundException,
  Optional,
  Logger,
} from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { randomBytes } from 'crypto';
import { Empresa, PerfilOperativo } from './entities/empresa.entity.js';
import { CreateEmpresaDto } from './dto/create-empresa.dto.js';
import { calcularDigitoVerificacion } from '../common/utils/dian-nit.util.js';
import { PucService } from '../puc/puc.service.js';
import { ImpuestosService } from '../impuestos/impuestos.service.js';
import { MapeoService } from '../mapeo/mapeo.service.js';
import { AuditoriaService } from '../auditoria/auditoria.service.js';
import { ExogenaCertificadosService } from '../tributario/exogena-certificados.service.js';
import { DeclaracionesService } from '../tributario/declaraciones.service.js';
import { NominaService } from '../nomina/nomina.service.js';

@Injectable()
export class EmpresasService {
  private readonly logger = new Logger(EmpresasService.name);

  constructor(
    @InjectRepository(Empresa)
    private readonly empresaRepo: Repository<Empresa>,
    @Optional()
    private readonly moduleRef?: ModuleRef,
    @Optional()
    private readonly dataSource?: DataSource,
    @Optional()
    private readonly auditoriaService?: AuditoriaService,
  ) {}

  async create(dto: CreateEmpresaDto): Promise<Empresa> {
    const nitLimpio = dto.nit.trim();
    const existe = await this.empresaRepo.findOne({ where: { nit: nitLimpio } });
    if (existe) {
      throw new ConflictException(`Ya existe una empresa con el NIT ${nitLimpio}`);
    }

    const dvCalculado = dto.dv ? dto.dv : String(calcularDigitoVerificacion(nitLimpio));
    const apiKey = `pcy_${randomBytes(24).toString('hex')}`;

    const nueva = this.empresaRepo.create({
      ...dto,
      nit: nitLimpio,
      dv: dvCalculado,
      api_key_integracion: apiKey,
    });

    const guardada = await this.empresaRepo.save(nueva);
    await this.sembrarPlantillasBaseTenant(guardada.id);
    if (this.auditoriaService) {
      await this.auditoriaService
        .registrarLog({
          empresa_id: guardada.id,
          accion: 'CREAR_EMPRESA',
          modulo: 'EMPRESAS',
          entidad_id: guardada.id,
          ruta: '/api/v1/empresas',
          datos_nuevos: {
            nit: guardada.nit,
            razon_social: guardada.razon_social,
            perfil_operativo: guardada.perfil_operativo,
          },
        })
        .catch(() => null);
    }
    return guardada;
  }

  /**
   * Bootstrap automático Multi-Tenant: siembra PUC NIIF, Impuestos y Plantillas de Mapeo
   * para que toda nueva empresa nazca 100% operativa.
   */
  private async sembrarPlantillasBaseTenant(empresaId: string): Promise<void> {
    if (!this.moduleRef) return;
    try {
      const pucService = this.moduleRef.get(PucService, { strict: false });
      if (pucService) await pucService.sembrarPucEmpresa(empresaId);

      const impuestosService = this.moduleRef.get(ImpuestosService, { strict: false });
      if (impuestosService) await impuestosService.sembrarReglasEstandar(empresaId);

      const mapeoService = this.moduleRef.get(MapeoService, { strict: false });
      if (mapeoService) await mapeoService.sembrarPlantillasEstandar(empresaId);

      const nominaService = this.moduleRef.get(NominaService, { strict: false });
      if (nominaService?.obtenerParametros && nominaService?.guardarParametros) {
        const anioActual = new Date().getFullYear();
        const def = await nominaService.obtenerParametros(empresaId, anioActual);
        if (!def.id) {
          await nominaService.guardarParametros({
            empresa_id: empresaId,
            anio: anioActual,
            smmlv: Number(def.smmlv),
            auxilio_transporte: Number(def.auxilio_transporte),
            uvt: Number(def.uvt),
            aplica_exoneracion_art_114_1: def.aplica_exoneracion_art_114_1,
            horas_mensuales_jornada: Number(def.horas_mensuales_jornada),
            porcentaje_limite_no_salarial: Number(def.porcentaje_limite_no_salarial),
            tope_ibc_smmlv: Number(def.tope_ibc_smmlv),
          });
        }
      }

      const exogenaService = this.moduleRef.get(ExogenaCertificadosService, { strict: false });
      if (exogenaService) await exogenaService.sembrarMapeosEstandar(empresaId);

      const declaracionesService = this.moduleRef.get(DeclaracionesService, { strict: false });
      if (declaracionesService?.sembrarTarifasRst) {
        await declaracionesService.sembrarTarifasRst(empresaId);
      }
    } catch (err: any) {
      this.logger.warn(`Bootstrap automático parcial para empresa ${empresaId}: ${err?.message}`);
    }
  }

  async findAll(): Promise<Empresa[]> {
    return await this.empresaRepo.find({
      order: { razon_social: 'ASC' },
    });
  }

  async findOne(id: string): Promise<Empresa> {
    const empresa = await this.empresaRepo.findOne({ where: { id } });
    if (!empresa) {
      throw new NotFoundException(`Empresa con ID ${id} no encontrada`);
    }
    return empresa;
  }

  async findByNit(nit: string): Promise<Empresa | null> {
    return await this.empresaRepo.findOne({ where: { nit: nit.trim() } });
  }

  async regenerarApiKey(id: string): Promise<{ api_key: string }> {
    const empresa = await this.findOne(id);
    const keyAnterior = empresa.api_key_integracion ? `${empresa.api_key_integracion.slice(0, 8)}...` : null;
    empresa.api_key_integracion = `pcy_${randomBytes(24).toString('hex')}`;
    await this.empresaRepo.save(empresa);
    if (this.auditoriaService) {
      await this.auditoriaService
        .registrarLog({
          empresa_id: empresa.id,
          accion: 'REGENERAR_API_KEY',
          modulo: 'EMPRESAS',
          entidad_id: empresa.id,
          ruta: `/api/v1/empresas/${id}/regenerar-api-key`,
          datos_anteriores: { api_key_prefijo: keyAnterior },
          datos_nuevos: { api_key_prefijo: `${empresa.api_key_integracion.slice(0, 8)}...` },
        })
        .catch(() => null);
    }
    return { api_key: empresa.api_key_integracion };
  }

  async toggleEstado(id: string, activo: boolean): Promise<Empresa> {
    const empresa = await this.findOne(id);
    const estadoPrev = empresa.activo;
    empresa.activo = activo;
    const saved = await this.empresaRepo.save(empresa);
    if (this.auditoriaService) {
      await this.auditoriaService
        .registrarLog({
          empresa_id: empresa.id,
          accion: 'CAMBIAR_ESTADO_EMPRESA',
          modulo: 'EMPRESAS',
          entidad_id: empresa.id,
          ruta: `/api/v1/empresas/${id}/estado`,
          datos_anteriores: { activo: estadoPrev },
          datos_nuevos: { activo },
        })
        .catch(() => null);
    }
    return saved;
  }

  async actualizarPerfilOperativo(id: string, perfilOperativo: PerfilOperativo): Promise<Empresa> {
    const empresa = await this.findOne(id);
    const anterior = empresa.perfil_operativo;
    empresa.perfil_operativo = perfilOperativo;
    const saved = await this.empresaRepo.save(empresa);
    if (this.auditoriaService) {
      await this.auditoriaService
        .registrarLog({
          empresa_id: empresa.id,
          accion: 'CAMBIAR_PERFIL_OPERATIVO',
          modulo: 'EMPRESAS',
          entidad_id: empresa.id,
          ruta: `/api/v1/empresas/${id}/perfil-operativo`,
          datos_anteriores: { perfil_operativo: anterior },
          datos_nuevos: { perfil_operativo: perfilOperativo },
        })
        .catch(() => null);
    }
    return saved;
  }

  async obtenerTableroEjecutivo(empresaId: string) {
    const empresa = await this.findOne(empresaId);
    const hoy = new Date().toISOString().slice(0, 10);
    const inicioMes = `${hoy.slice(0, 7)}-01`;

    const safeQuery = async <T = any>(sql: string, params: any[]): Promise<T[]> => {
      if (!this.dataSource || typeof this.dataSource.query !== 'function') return [];
      try {
        return await this.dataSource.query(sql, params);
      } catch {
        return [];
      }
    };

    const [
      ventasRows,
      efectivoRows,
      cxcRows,
      cxpRows,
      stockBajoRows,
      turnosRows,
      asientosRows,
      pistasRows,
    ] = await Promise.all([
      safeQuery(
        `SELECT
           COALESCE(SUM(CASE WHEN fecha_emision = $2 THEN total_factura ELSE 0 END), 0) AS ventas_hoy,
           COALESCE(SUM(CASE WHEN fecha_emision >= $3 THEN total_factura ELSE 0 END), 0) AS ventas_mes,
           COUNT(CASE WHEN fecha_emision >= $3 THEN 1 END)::int AS facturas_mes
         FROM core.ven_facturas_venta
         WHERE empresa_id = $1 AND estado != 'ANULADA'`,
        [empresaId, hoy, inicioMes],
      ),
      safeQuery(
        `SELECT COALESCE(SUM(l.debito - l.credito), 0) AS saldo_caja_bancos
         FROM contabilidad.cont_asientos_lineas l
         INNER JOIN contabilidad.cont_asientos a ON a.id = l.asiento_id
         INNER JOIN contabilidad.cont_puc_cuentas p ON p.id = l.cuenta_id
         WHERE a.empresa_id = $1 AND a.estado = 'CONTABILIZADO'
           AND (p.codigo LIKE '1105%' OR p.codigo LIKE '1110%')`,
        [empresaId],
      ),
      safeQuery(
        `SELECT
           COALESCE(SUM(saldo_pendiente), 0) AS cxc_pendiente,
           COALESCE(SUM(CASE WHEN fecha_vencimiento < $2 THEN saldo_pendiente ELSE 0 END), 0) AS cxc_vencida
         FROM contabilidad.cxc_cuentas_por_cobrar
         WHERE empresa_id = $1 AND estado IN ('PENDIENTE', 'COBRADA_PARCIAL')`,
        [empresaId, hoy],
      ),
      safeQuery(
        `SELECT
           COALESCE(SUM(saldo_pendiente), 0) AS cxp_pendiente,
           COALESCE(SUM(CASE WHEN fecha_vencimiento < $2 THEN saldo_pendiente ELSE 0 END), 0) AS cxp_vencida
         FROM contabilidad.cont_cuentas_por_pagar
         WHERE empresa_id = $1 AND estado IN ('PENDIENTE', 'PAGADA_PARCIAL')`,
        [empresaId, hoy],
      ),
      safeQuery(
        `SELECT id, codigo, nombre, stock_actual, stock_minimo
         FROM core.inv_articulos
         WHERE empresa_id = $1 AND activo = true AND tipo_articulo = 'INVENTARIABLE'
           AND stock_minimo > 0 AND stock_actual <= stock_minimo
         ORDER BY stock_actual ASC
         LIMIT 6`,
        [empresaId],
      ),
      safeQuery(
        `SELECT COUNT(*)::int AS abiertos
         FROM contabilidad.tes_cajas_turnos
         WHERE empresa_id = $1 AND estado = 'ABIERTO'`,
        [empresaId],
      ),
      safeQuery(
        `SELECT COUNT(*)::int AS total_mes
         FROM contabilidad.cont_asientos
         WHERE empresa_id = $1 AND estado = 'CONTABILIZADO' AND fecha_contable >= $2`,
        [empresaId, inicioMes],
      ),
      safeQuery(
        `SELECT id, usuario_email, rol_actor, modulo, accion, ruta, secuencia_cadena, hash_version, created_at
         FROM core.core_audit_logs
         WHERE empresa_id = $1
         ORDER BY created_at DESC
         LIMIT 6`,
        [empresaId],
      ),
    ]);

    return {
      empresa_id: empresa.id,
      perfil_operativo: empresa.perfil_operativo,
      fecha_corte: hoy,
      ventas_hoy: Number(ventasRows[0]?.ventas_hoy || 0),
      ventas_mes: Number(ventasRows[0]?.ventas_mes || 0),
      facturas_mes: Number(ventasRows[0]?.facturas_mes || 0),
      saldo_efectivo_bancos: Number(efectivoRows[0]?.saldo_caja_bancos || 0),
      cxc_pendiente: Number(cxcRows[0]?.cxc_pendiente || 0),
      cxc_vencida: Number(cxcRows[0]?.cxc_vencida || 0),
      cxp_pendiente: Number(cxpRows[0]?.cxp_pendiente || 0),
      cxp_vencida: Number(cxpRows[0]?.cxp_vencida || 0),
      articulos_stock_bajo_count: stockBajoRows.length,
      articulos_stock_bajo: stockBajoRows,
      turnos_pos_abiertos: Number(turnosRows[0]?.abiertos || 0),
      asientos_mes: Number(asientosRows[0]?.total_mes || 0),
      ultimas_pistas_auditoria: pistasRows,
    };
  }
}
