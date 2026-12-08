import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ConflictException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Like, IsNull, LessThanOrEqual, Not } from 'typeorm';
import {
  NominaParametroAnual,
  NominaContrato,
  EstadoContratoLaboral,
} from './entities/nomina-maestros.entity.js';
import {
  NominaPeriodo,
  NominaDetalle,
  NominaDetalleConcepto,
  EstadoNominaPeriodo,
} from './entities/nomina-liquidacion.entity.js';
import {
  NominaContratoHistorial,
  NominaLibranzaPrestamo,
  EstadoLibranzaPrestamo,
} from './entities/nomina-novedades-contratos.entity.js';
import { Tercero } from '../terceros/entities/tercero.entity.js';
import { NominaConcepto } from '../parametros/entities/nomina-concepto.entity.js';
import { NominaTipoContratoConfig } from '../parametros/entities/nomina-tipo-contrato-config.entity.js';
import { PucCuenta } from '../puc/entities/puc.entity.js';
import { Empresa } from '../empresas/entities/empresa.entity.js';
import { AsientosService } from '../asientos/asientos.service.js';
import { TipoComprobante } from '../asientos/entities/asiento.entity.js';
import { AuditoriaService } from '../auditoria/auditoria.service.js';
import { PeriodosService } from '../cierres/periodos.service.js';
import { MailService } from '../auth/mail.service.js';
import {
  UpsertParametroNominaDto,
  CreateNominaContratoDto,
  UpdateNominaContratoDto,
  LiquidarNominaDto,
  PagarNominaDto,
  LiquidarDefinitivaContratoDto,
  LiquidarPrimaSemestralDto,
  CreateLibranzaPrestamoDto,
  ImportarContratosMasivoDto,
  ImportarNovedadesMasivoDto,
  NovedadConceptoInputDto,
  NotaAjusteDianDto,
  TransmitirNominaDianDto,
  EnviarDesprendiblesMasivoDto,
} from './dto/nomina.dto.js';
import {
  liquidarDetalleEmpleado,
  generarXmlYCuneNominaDian,
} from './nomina-calculo.helper.js';
import {
  calcularLiquidacionDefinitivaExacta,
  calcularPrimaSemestralContrato,
  formatIsoDate,
} from './nomina-liquidacion-contratos.helper.js';
import {
  generarArchivoPilaRes2388,
  generarArchivoDispersionAch,
  FormatoDispersionAch,
} from './nomina-export.helper.js';
import {
  consolidarDetallesMensualesDian,
  generarXmlNominaIndividual102,
  generarXmlNominaAjuste103,
  construirZipArchivosDian,
  construirSobreSoapDian,
  DianSoftwareConfig,
} from './nomina-dian.helper.js';

@Injectable()
export class NominaService {
  constructor(
    @InjectRepository(NominaParametroAnual)
    private readonly paramRepo: Repository<NominaParametroAnual>,
    @InjectRepository(NominaContrato)
    private readonly contratoRepo: Repository<NominaContrato>,
    @InjectRepository(NominaPeriodo)
    private readonly periodoRepo: Repository<NominaPeriodo>,
    @InjectRepository(NominaDetalle)
    private readonly detalleRepo: Repository<NominaDetalle>,
    @InjectRepository(PucCuenta)
    private readonly pucRepo: Repository<PucCuenta>,
    @InjectRepository(Empresa)
    private readonly empresaRepo: Repository<Empresa>,
    private readonly asientosService: AsientosService,
    private readonly auditoriaService: AuditoriaService,
    @Optional()
    @InjectRepository(NominaDetalleConcepto)
    private readonly detalleConceptoRepo?: Repository<NominaDetalleConcepto>,
    @Optional()
    @InjectRepository(NominaConcepto)
    private readonly conceptoRepo?: Repository<NominaConcepto>,
    @Optional()
    @InjectRepository(NominaTipoContratoConfig)
    private readonly tipoContratoRepo?: Repository<NominaTipoContratoConfig>,
    @Optional()
    @InjectRepository(NominaContratoHistorial)
    private readonly historialRepo?: Repository<NominaContratoHistorial>,
    @Optional()
    @InjectRepository(NominaLibranzaPrestamo)
    private readonly libranzaRepo?: Repository<NominaLibranzaPrestamo>,
    @Optional()
    @InjectRepository(Tercero)
    private readonly terceroRepo?: Repository<Tercero>,
    @Optional()
    private readonly periodosService?: PeriodosService,
    @Optional()
    private readonly mailService?: MailService,
  ) {}

  private async resolverCuentaOpcional(
    empresaId: string,
    idExplicito: string | null | undefined,
    codigosFallback: string[],
    prefijoFallback: string,
    fallbackCuentaId: string,
  ): Promise<string> {
    if (idExplicito) return idExplicito;
    for (const cod of codigosFallback) {
      const exacta = await this.pucRepo.findOne({
        where: { empresa_id: empresaId, codigo: cod, permite_movimiento: true },
      });
      if (exacta) return exacta.id;
    }
    const porPrefijo = await this.pucRepo.findOne({
      where: {
        empresa_id: empresaId,
        codigo: Like(`${prefijoFallback}%`),
        permite_movimiento: true,
      },
      order: { codigo: 'ASC' },
    });
    return porPrefijo?.id || fallbackCuentaId;
  }

  private async registrarHistorialContrato(params: {
    empresaId: string;
    contratoId: string;
    tipoEvento: 'ALTA' | 'MODIFICACION' | 'RETIRO';
    tipoAnterior?: string | null;
    tipoNuevo?: string | null;
    cargoAnterior?: string | null;
    cargoNuevo?: string | null;
    salarioAnterior?: number | null;
    salarioNuevo?: number | null;
    areaAnterior?: string | null;
    areaNueva?: string | null;
    motivo?: string | null;
    usuarioId?: string | null;
  }) {
    if (!this.historialRepo) return;
    const reg = this.historialRepo.create({
      empresa_id: params.empresaId,
      contrato_id: params.contratoId,
      tipo_evento: params.tipoEvento,
      tipo_contrato_anterior: params.tipoAnterior ?? null,
      tipo_contrato_nuevo: params.tipoNuevo ?? null,
      cargo_anterior: params.cargoAnterior ?? null,
      cargo_nuevo: params.cargoNuevo ?? null,
      salario_anterior: params.salarioAnterior ?? null,
      salario_nuevo: params.salarioNuevo ?? null,
      area_anterior: params.areaAnterior ?? null,
      area_nueva: params.areaNueva ?? null,
      motivo: params.motivo ?? null,
      usuario_id: params.usuarioId ?? null,
    });
    await this.historialRepo.save(reg);
  }

  private async resolverCuenta(
    empresaId: string,
    idExplicito: string | null | undefined,
    codigosFallback: string[],
    prefijoFallback: string,
    etiqueta: string,
  ): Promise<string> {
    if (idExplicito) return idExplicito;
    for (const cod of codigosFallback) {
      const exacta = await this.pucRepo.findOne({
        where: { empresa_id: empresaId, codigo: cod, permite_movimiento: true },
      });
      if (exacta) return exacta.id;
    }
    const porPrefijo = await this.pucRepo.findOne({
      where: {
        empresa_id: empresaId,
        codigo: Like(`${prefijoFallback}%`),
        permite_movimiento: true,
      },
      order: { codigo: 'ASC' },
    });
    if (!porPrefijo) {
      throw new BadRequestException(
        `No se encontró cuenta PUC auxiliar para [${etiqueta}] (${codigosFallback.join(' / ')}). Configúrela en Parámetros de Nómina.`,
      );
    }
    return porPrefijo.id;
  }

  async obtenerParametros(empresaId: string, anio: number): Promise<NominaParametroAnual> {
    let param = await this.paramRepo.findOne({ where: { empresa_id: empresaId, anio } });
    if (!param) {
      param = this.paramRepo.create({
        empresa_id: empresaId,
        anio,
        smmlv: 1423500,
        auxilio_transporte: 200000,
        uvt: 49799,
        aplica_exoneracion_art_114_1: true,
        horas_mensuales_jornada: 220,
        porcentaje_limite_no_salarial: 40,
        tope_ibc_smmlv: 25,
        dias_mes_comercial: 30,
        porcentaje_salud_empleado: 4,
        porcentaje_pension_empleado: 4,
        porcentaje_pension_empleador: 12,
        porcentaje_caja: 4,
        porcentaje_sena: 2,
        porcentaje_icbf: 3,
      });
    }
    return param;
  }

  private async obtenerTiposContratoCatalogo(empresaId: string): Promise<NominaTipoContratoConfig[]> {
    if (!this.tipoContratoRepo) return [];
    const items = await this.tipoContratoRepo
      .createQueryBuilder('tc')
      .where('(tc.empresa_id = :empresaId OR tc.empresa_id IS NULL) AND tc.activo = true', { empresaId })
      .orderBy('tc.empresa_id', 'DESC', 'NULLS LAST')
      .getMany();
    const porCodigo = new Map<string, NominaTipoContratoConfig>();
    for (const tc of items) {
      const k = tc.codigo.toUpperCase();
      if (!porCodigo.has(k)) porCodigo.set(k, tc);
    }
    return Array.from(porCodigo.values());
  }

  private async obtenerConceptosCatalogo(empresaId: string): Promise<NominaConcepto[]> {
    if (!this.conceptoRepo) return [];
    const items = await this.conceptoRepo
      .createQueryBuilder('c')
      .where('(c.empresa_id = :empresaId OR c.empresa_id IS NULL) AND c.activo = true', { empresaId })
      .orderBy('c.empresa_id', 'DESC', 'NULLS LAST')
      .getMany();
    const porCodigo = new Map<string, NominaConcepto>();
    for (const c of items) {
      const k = c.codigo.toUpperCase();
      if (!porCodigo.has(k)) porCodigo.set(k, c);
    }
    return Array.from(porCodigo.values());
  }

  private async resolverTipoContratoConfig(
    empresaId: string,
    codigoTipo?: string,
    configId?: string | null,
  ): Promise<NominaTipoContratoConfig | null> {
    if (!this.tipoContratoRepo) return null;
    if (configId) {
      const byId = await this.tipoContratoRepo.findOne({ where: { id: configId } });
      if (byId) return byId;
    }
    if (!codigoTipo) return null;
    const norm = codigoTipo.trim().toUpperCase();
    const deEmpresa = await this.tipoContratoRepo.findOne({
      where: { empresa_id: empresaId, codigo: norm },
    });
    if (deEmpresa) return deEmpresa;
    return await this.tipoContratoRepo.findOne({
      where: { empresa_id: IsNull(), codigo: norm },
    });
  }

  async guardarParametros(dto: UpsertParametroNominaDto): Promise<NominaParametroAnual> {
    let param = await this.paramRepo.findOne({
      where: { empresa_id: dto.empresa_id, anio: dto.anio },
    });
    if (!param) {
      param = this.paramRepo.create({ ...dto });
    } else {
      Object.assign(param, dto);
    }
    return await this.paramRepo.save(param);
  }

  async listarContratos(empresaId: string): Promise<NominaContrato[]> {
    return await this.contratoRepo.find({
      where: { empresa_id: empresaId },
      relations: { empleado: true },
      order: { codigo_contrato: 'ASC' },
    });
  }

  async crearContrato(dto: CreateNominaContratoDto, usuario?: any): Promise<NominaContrato> {
    const existente = await this.contratoRepo.findOne({
      where: { empresa_id: dto.empresa_id, codigo_contrato: dto.codigo_contrato.trim() },
    });
    if (existente) {
      throw new ConflictException(`Ya existe un contrato con el código ${dto.codigo_contrato}.`);
    }

    const tipoConfig = await this.resolverTipoContratoConfig(
      dto.empresa_id,
      dto.tipo_contrato,
      dto.tipo_contrato_config_id,
    );
    const param = await this.obtenerParametros(
      dto.empresa_id,
      new Date(dto.fecha_ingreso).getFullYear(),
    );

    const esIntegral = Boolean(
      dto.es_salario_integral ?? tipoConfig?.es_salario_integral_defecto ?? false,
    );
    const pisoSmmlv = Math.max(
      Number(tipoConfig?.salario_minimo_smmlv || 0),
      esIntegral ? 13 : 0,
    );
    if (pisoSmmlv > 0 && Number(dto.salario_basico) < pisoSmmlv * Number(param.smmlv)) {
      throw new BadRequestException(
        `El salario básico ($${Number(dto.salario_basico).toLocaleString()}) es inferior al mínimo legal de ${pisoSmmlv} SMMLV ($${(pisoSmmlv * Number(param.smmlv)).toLocaleString()}) para este tipo de contrato.`,
      );
    }

    const contrato = this.contratoRepo.create({
      ...dto,
      codigo_contrato: dto.codigo_contrato.trim(),
      tipo_contrato: dto.tipo_contrato.trim().toUpperCase(),
      tipo_contrato_config_id: tipoConfig?.id ?? dto.tipo_contrato_config_id ?? null,
      es_salario_integral: esIntegral,
      aplica_auxilio_transporte:
        dto.aplica_auxilio_transporte ?? tipoConfig?.aplica_auxilio_transporte ?? true,
      fecha_ingreso: new Date(dto.fecha_ingreso),
      fecha_fin_contrato: dto.fecha_fin_contrato ? new Date(dto.fecha_fin_contrato) : null,
      ultimo_corte_cesantias: dto.ultimo_corte_cesantias ? new Date(dto.ultimo_corte_cesantias) : null,
      ultimo_corte_prima: dto.ultimo_corte_prima ? new Date(dto.ultimo_corte_prima) : null,
      area_contable: dto.area_contable?.trim().toUpperCase() || 'ADMIN',
      estado: EstadoContratoLaboral.ACTIVO,
    });
    const guardado = await this.contratoRepo.save(contrato);

    await this.registrarHistorialContrato({
      empresaId: dto.empresa_id,
      contratoId: guardado.id,
      tipoEvento: 'ALTA',
      tipoNuevo: guardado.tipo_contrato,
      cargoNuevo: guardado.cargo,
      salarioNuevo: Number(guardado.salario_basico),
      areaNueva: guardado.area_contable,
      motivo: 'Creación inicial de contrato laboral',
      usuarioId: usuario?.id || usuario?.sub || null,
    });

    await this.auditoriaService.registrarLog({
      empresa_id: dto.empresa_id,
      usuario_id: usuario?.id || usuario?.sub || null,
      usuario_email: usuario?.email || 'sistema@pacyolo.com',
      metodo_http: 'POST',
      ruta: '/api/v1/nomina/contratos',
      accion: 'CREAR_CONTRATO_NOMINA',
      modulo: 'NOMINA',
      entidad_id: guardado.id,
      datos_nuevos: {
        codigo_contrato: guardado.codigo_contrato,
        tipo_contrato: guardado.tipo_contrato,
        salario_basico: guardado.salario_basico,
      },
    });

    return guardado;
  }

  async actualizarContrato(
    empresaId: string,
    contratoId: string,
    dto: UpdateNominaContratoDto,
    usuario?: any,
  ): Promise<NominaContrato> {
    const contrato = await this.contratoRepo.findOne({
      where: { id: contratoId, empresa_id: empresaId },
      relations: { empleado: true },
    });
    if (!contrato) {
      throw new NotFoundException(`Contrato laboral ${contratoId} no encontrado.`);
    }
    if (contrato.estado === EstadoContratoLaboral.RETIRADO) {
      throw new BadRequestException('No se puede editar un contrato en estado RETIRADO.');
    }

    const anterior = {
      tipo_contrato: contrato.tipo_contrato,
      cargo: contrato.cargo,
      salario_basico: Number(contrato.salario_basico),
      es_salario_integral: contrato.es_salario_integral,
      area_contable: contrato.area_contable,
    };

    const nuevoTipo = dto.tipo_contrato ? dto.tipo_contrato.trim().toUpperCase() : contrato.tipo_contrato;
    const tipoConfig = await this.resolverTipoContratoConfig(
      empresaId,
      nuevoTipo,
      dto.tipo_contrato_config_id ?? contrato.tipo_contrato_config_id,
    );
    const param = await this.obtenerParametros(empresaId, new Date().getFullYear());

    const nuevoSalario = dto.salario_basico !== undefined ? Number(dto.salario_basico) : Number(contrato.salario_basico);
    const nuevoIntegral =
      dto.es_salario_integral !== undefined
        ? dto.es_salario_integral
        : dto.tipo_contrato
          ? Boolean(tipoConfig?.es_salario_integral_defecto ?? contrato.es_salario_integral)
          : contrato.es_salario_integral;

    const pisoSmmlv = Math.max(
      Number(tipoConfig?.salario_minimo_smmlv || 0),
      nuevoIntegral ? 13 : 0,
    );
    if (pisoSmmlv > 0 && nuevoSalario < pisoSmmlv * Number(param.smmlv)) {
      throw new BadRequestException(
        `El salario básico ($${nuevoSalario.toLocaleString()}) no cumple el mínimo legal de ${pisoSmmlv} SMMLV ($${(pisoSmmlv * Number(param.smmlv)).toLocaleString()}).`,
      );
    }

    Object.assign(contrato, {
      ...(dto.cargo !== undefined ? { cargo: dto.cargo.trim() } : {}),
      tipo_contrato: nuevoTipo,
      tipo_contrato_config_id: tipoConfig?.id ?? dto.tipo_contrato_config_id ?? contrato.tipo_contrato_config_id,
      salario_basico: nuevoSalario,
      es_salario_integral: nuevoIntegral,
      ...(dto.aplica_auxilio_transporte !== undefined
        ? { aplica_auxilio_transporte: dto.aplica_auxilio_transporte }
        : {}),
      ...(dto.nivel_riesgo_arl !== undefined ? { nivel_riesgo_arl: dto.nivel_riesgo_arl } : {}),
      ...(dto.eps_nombre !== undefined ? { eps_nombre: dto.eps_nombre || null } : {}),
      ...(dto.afp_nombre !== undefined ? { afp_nombre: dto.afp_nombre || null } : {}),
      ...(dto.arl_nombre !== undefined ? { arl_nombre: dto.arl_nombre || null } : {}),
      ...(dto.caja_compensacion_nombre !== undefined
        ? { caja_compensacion_nombre: dto.caja_compensacion_nombre || null }
        : {}),
      ...(dto.fecha_fin_contrato !== undefined
        ? { fecha_fin_contrato: dto.fecha_fin_contrato ? new Date(dto.fecha_fin_contrato) : null }
        : {}),
      ...(dto.centro_costo_id !== undefined ? { centro_costo_id: dto.centro_costo_id || null } : {}),
      ...(dto.area_contable !== undefined ? { area_contable: dto.area_contable.trim().toUpperCase() } : {}),
      ...(dto.etapa_aprendizaje !== undefined ? { etapa_aprendizaje: dto.etapa_aprendizaje || null } : {}),
      ...(dto.procedimiento_retefuente !== undefined ? { procedimiento_retefuente: dto.procedimiento_retefuente } : {}),
      ...(dto.porcentaje_retefuente_proc2 !== undefined
        ? { porcentaje_retefuente_proc2: dto.porcentaje_retefuente_proc2 }
        : {}),
      ...(dto.dependientes_economicos !== undefined ? { dependientes_economicos: dto.dependientes_economicos } : {}),
      ...(dto.deduccion_medicina_prepagada !== undefined
        ? { deduccion_medicina_prepagada: dto.deduccion_medicina_prepagada }
        : {}),
      ...(dto.deduccion_intereses_vivienda !== undefined
        ? { deduccion_intereses_vivienda: dto.deduccion_intereses_vivienda }
        : {}),
      ...(dto.aporte_voluntario_afc !== undefined ? { aporte_voluntario_afc: dto.aporte_voluntario_afc } : {}),
      ...(dto.dias_vacaciones_disfrutados !== undefined
        ? { dias_vacaciones_disfrutados: dto.dias_vacaciones_disfrutados }
        : {}),
      ...(dto.ultimo_corte_cesantias !== undefined
        ? { ultimo_corte_cesantias: dto.ultimo_corte_cesantias ? new Date(dto.ultimo_corte_cesantias) : null }
        : {}),
      ...(dto.ultimo_corte_prima !== undefined
        ? { ultimo_corte_prima: dto.ultimo_corte_prima ? new Date(dto.ultimo_corte_prima) : null }
        : {}),
      ...(dto.banco_pago_nombre !== undefined ? { banco_pago_nombre: dto.banco_pago_nombre || null } : {}),
      ...(dto.tipo_cuenta_pago !== undefined ? { tipo_cuenta_pago: dto.tipo_cuenta_pago || null } : {}),
      ...(dto.numero_cuenta_pago !== undefined ? { numero_cuenta_pago: dto.numero_cuenta_pago || null } : {}),
      ...(dto.codigo_banco_ach !== undefined ? { codigo_banco_ach: dto.codigo_banco_ach || null } : {}),
    });

    const guardado = await this.contratoRepo.save(contrato);

    const huboCambioRelevante =
      anterior.salario_basico !== Number(guardado.salario_basico) ||
      anterior.cargo !== guardado.cargo ||
      anterior.tipo_contrato !== guardado.tipo_contrato ||
      anterior.area_contable !== guardado.area_contable;

    if (huboCambioRelevante) {
      await this.registrarHistorialContrato({
        empresaId,
        contratoId: guardado.id,
        tipoEvento: 'MODIFICACION',
        tipoAnterior: anterior.tipo_contrato,
        tipoNuevo: guardado.tipo_contrato,
        cargoAnterior: anterior.cargo,
        cargoNuevo: guardado.cargo,
        salarioAnterior: anterior.salario_basico,
        salarioNuevo: Number(guardado.salario_basico),
        areaAnterior: anterior.area_contable,
        areaNueva: guardado.area_contable,
        motivo: dto.motivo_cambio || 'Actualización de condiciones contractuales (Otrosí)',
        usuarioId: usuario?.id || usuario?.sub || null,
      });
    }

    await this.auditoriaService.registrarLog({
      empresa_id: empresaId,
      usuario_id: usuario?.id || usuario?.sub || null,
      usuario_email: usuario?.email || 'sistema@pacyolo.com',
      metodo_http: 'PATCH',
      ruta: `/api/v1/nomina/contratos/${contratoId}`,
      accion: 'ACTUALIZAR_CONTRATO_NOMINA',
      modulo: 'NOMINA',
      entidad_id: guardado.id,
      datos_anteriores: anterior,
      datos_nuevos: {
        tipo_contrato: guardado.tipo_contrato,
        cargo: guardado.cargo,
        salario_basico: guardado.salario_basico,
        es_salario_integral: guardado.es_salario_integral,
        area_contable: guardado.area_contable,
      },
    });

    return guardado;
  }

  async obtenerHistorialContrato(empresaId: string, contratoId: string): Promise<NominaContratoHistorial[]> {
    if (!this.historialRepo) return [];
    return await this.historialRepo.find({
      where: { empresa_id: empresaId, contrato_id: contratoId },
      order: { created_at: 'DESC' },
    });
  }

  async obtenerAlertasVencimiento(empresaId: string, diasHorizonte = 35) {
    const contratos = await this.contratoRepo.find({
      where: { empresa_id: empresaId, estado: EstadoContratoLaboral.ACTIVO },
      relations: { empleado: true },
      order: { fecha_fin_contrato: 'ASC' },
    });
    const hoyIso = new Date().toISOString().split('T')[0];
    const limiteDate = new Date();
    limiteDate.setDate(limiteDate.getDate() + diasHorizonte);
    const limiteIso = limiteDate.toISOString().split('T')[0];

    return contratos
      .filter((c) => c.fecha_fin_contrato !== null && c.fecha_fin_contrato !== undefined)
      .map((c) => {
        const finIso = formatIsoDate(c.fecha_fin_contrato!);
        const diffMs = new Date(finIso).getTime() - new Date(hoyIso).getTime();
        const diasRestantes = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
        return {
          contrato_id: c.id,
          codigo_contrato: c.codigo_contrato,
          tipo_contrato: c.tipo_contrato,
          empleado_nombre: c.empleado?.nombre_completo || 'Empleado',
          empleado_identificacion: c.empleado?.numero_identificacion || '',
          fecha_fin_contrato: finIso,
          dias_restantes: diasRestantes,
          requiere_preaviso_30_dias: diasRestantes <= 30 && diasRestantes >= 0,
          vencido: diasRestantes < 0,
        };
      })
      .filter((a) => a.fecha_fin_contrato <= limiteIso);
  }

  async importarContratosMasivo(dto: ImportarContratosMasivoDto, usuario?: any) {
    const creados: NominaContrato[] = [];
    const errores: Array<{ fila: number; codigo_contrato: string; numero_identificacion: string; error: string }> = [];

    for (let i = 0; i < dto.contratos.length; i++) {
      const fila = dto.contratos[i];
      try {
        if (!this.terceroRepo) {
          throw new BadRequestException('Repositorio de terceros no disponible.');
        }
        const nitNorm = fila.numero_identificacion.trim();
        const tercero = await this.terceroRepo.findOne({
          where: { empresa_id: dto.empresa_id, numero_identificacion: nitNorm },
        });
        if (!tercero) {
          throw new NotFoundException(`No existe tercero con identificación ${nitNorm} en la empresa.`);
        }
        const creado = await this.crearContrato(
          {
            empresa_id: dto.empresa_id,
            tercero_id: tercero.id,
            codigo_contrato: fila.codigo_contrato,
            tipo_contrato: fila.tipo_contrato,
            cargo: fila.cargo,
            salario_basico: Number(fila.salario_basico),
            fecha_ingreso: fila.fecha_ingreso,
            fecha_fin_contrato: fila.fecha_fin_contrato,
            area_contable: fila.area_contable || 'ADMIN',
            nivel_riesgo_arl: fila.nivel_riesgo_arl,
          },
          usuario,
        );
        creados.push(creado);
      } catch (err: any) {
        errores.push({
          fila: i + 1,
          codigo_contrato: fila.codigo_contrato,
          numero_identificacion: fila.numero_identificacion,
          error: err?.message || 'Error inesperado al crear contrato.',
        });
      }
    }

    return {
      total_recibidos: dto.contratos.length,
      creados: creados.length,
      fallidos: errores.length,
      contratos_creados: creados,
      errores,
    };
  }

  async listarLibranzas(empresaId: string, contratoId?: string): Promise<NominaLibranzaPrestamo[]> {
    if (!this.libranzaRepo) return [];
    const where: any = { empresa_id: empresaId };
    if (contratoId) where.contrato_id = contratoId;
    return await this.libranzaRepo.find({
      where,
      relations: { contrato: { empleado: true } },
      order: { created_at: 'DESC' },
    });
  }

  async crearLibranza(dto: CreateLibranzaPrestamoDto, usuario?: any): Promise<NominaLibranzaPrestamo> {
    if (!this.libranzaRepo) {
      throw new BadRequestException('Módulo de libranzas no habilitado.');
    }
    const contrato = await this.contratoRepo.findOne({
      where: { id: dto.contrato_id, empresa_id: dto.empresa_id },
    });
    if (!contrato) {
      throw new NotFoundException(`Contrato ${dto.contrato_id} no encontrado.`);
    }
    if (dto.valor_cuota > dto.valor_total) {
      throw new BadRequestException('El valor de la cuota no puede superar el valor total de la libranza/préstamo.');
    }

    const entity = this.libranzaRepo.create({
      empresa_id: dto.empresa_id,
      contrato_id: dto.contrato_id,
      codigo_concepto: (dto.codigo_concepto || 'LIBRANZA').trim().toUpperCase(),
      descripcion: dto.descripcion.trim(),
      valor_total: Number(dto.valor_total),
      valor_cuota: Number(dto.valor_cuota),
      saldo_pendiente: Number(dto.valor_total),
      cuotas_totales: dto.cuotas_totales,
      cuotas_pagadas: 0,
      fecha_inicio: new Date(dto.fecha_inicio),
      estado: EstadoLibranzaPrestamo.ACTIVO,
      created_by: usuario?.id || usuario?.sub || null,
    });
    return await this.libranzaRepo.save(entity);
  }

  async cambiarEstadoLibranza(
    empresaId: string,
    libranzaId: string,
    estado: EstadoLibranzaPrestamo,
  ): Promise<NominaLibranzaPrestamo> {
    if (!this.libranzaRepo) {
      throw new BadRequestException('Módulo de libranzas no habilitado.');
    }
    const lib = await this.libranzaRepo.findOne({ where: { id: libranzaId, empresa_id: empresaId } });
    if (!lib) throw new NotFoundException(`Libranza ${libranzaId} no encontrada.`);
    lib.estado = estado;
    return await this.libranzaRepo.save(lib);
  }

  async listarPeriodos(empresaId: string): Promise<NominaPeriodo[]> {
    return await this.periodoRepo.find({
      where: { empresa_id: empresaId },
      relations: { detalles: { contrato: { empleado: true }, conceptos: true } },
      order: { anio: 'DESC', mes: 'DESC', numero_periodo: 'DESC' },
    });
  }

  async liquidarPeriodo(dto: LiquidarNominaDto, usuario?: any): Promise<NominaPeriodo> {
    const contratos = await this.contratoRepo.find({
      where: { empresa_id: dto.empresa_id, estado: EstadoContratoLaboral.ACTIVO },
      relations: { empleado: true },
    });

    if (contratos.length === 0) {
      throw new BadRequestException('No hay contratos laborales activos para liquidar.');
    }

    if (this.periodosService) {
      await this.periodosService.validarPeriodoAbierto(dto.empresa_id, dto.fecha_fin);
    }

    const param = await this.obtenerParametros(dto.empresa_id, dto.anio);
    let periodo = await this.periodoRepo.findOne({
      where: {
        empresa_id: dto.empresa_id,
        anio: dto.anio,
        mes: dto.mes,
        numero_periodo: dto.numero_periodo,
      },
      relations: { detalles: true },
    });

    if (
      periodo &&
      periodo.estado !== EstadoNominaPeriodo.BORRADOR &&
      periodo.estado !== EstadoNominaPeriodo.ANULADA
    ) {
      throw new BadRequestException(
        `El período de nómina ${dto.anio}-${dto.mes} (${dto.numero_periodo}) ya está en estado ${periodo.estado} y no puede recalcularse.`,
      );
    }

    if (!periodo) {
      periodo = this.periodoRepo.create({
        empresa_id: dto.empresa_id,
        anio: dto.anio,
        mes: dto.mes,
        numero_periodo: dto.numero_periodo,
        frecuencia: dto.frecuencia,
        fecha_inicio: new Date(dto.fecha_inicio),
        fecha_fin: new Date(dto.fecha_fin),
        fecha_pago: new Date(dto.fecha_pago),
        estado: EstadoNominaPeriodo.BORRADOR,
        created_by: usuario?.id || usuario?.sub || null,
      });
      periodo = await this.periodoRepo.save(periodo);
    } else {
      await this.detalleRepo.delete({ nomina_periodo_id: periodo.id });
      if (periodo.estado === EstadoNominaPeriodo.ANULADA) {
        periodo.estado = EstadoNominaPeriodo.BORRADOR;
        periodo.asiento_causacion_id = null;
        periodo.asiento_pago_id = null;
        periodo.motivo_anulacion = null;
        periodo.anulado_at = null;
        periodo.frecuencia = dto.frecuencia;
        periodo.fecha_inicio = new Date(dto.fecha_inicio);
        periodo.fecha_fin = new Date(dto.fecha_fin);
        periodo.fecha_pago = new Date(dto.fecha_pago);
        periodo = await this.periodoRepo.save(periodo);
      }
    }

    const [tiposContrato, conceptosCatalogo, libranzasActivas] = await Promise.all([
      this.obtenerTiposContratoCatalogo(dto.empresa_id),
      this.obtenerConceptosCatalogo(dto.empresa_id),
      this.libranzaRepo
        ? this.libranzaRepo.find({
            where: {
              empresa_id: dto.empresa_id,
              estado: EstadoLibranzaPrestamo.ACTIVO,
              fecha_inicio: LessThanOrEqual(new Date(dto.fecha_fin)),
            },
          })
        : Promise.resolve([] as NominaLibranzaPrestamo[]),
    ]);
    const tiposMap = new Map(tiposContrato.map((tc) => [tc.codigo.toUpperCase(), tc]));
    const libranzasPorContrato = new Map<string, NominaLibranzaPrestamo[]>();
    for (const lib of libranzasActivas) {
      if (Number(lib.saldo_pendiente) <= 0) continue;
      const arr = libranzasPorContrato.get(lib.contrato_id) || [];
      arr.push(lib);
      libranzasPorContrato.set(lib.contrato_id, arr);
    }

    const novedadesMap = new Map((dto.novedades || []).map((n) => [n.contrato_id, n]));
    let totalDevengado = 0;
    let totalDeducido = 0;
    let totalNeto = 0;
    let totalAportes = 0;
    let totalProvisiones = 0;

    const detallesGuardados: NominaDetalle[] = [];
    for (const c of contratos) {
      const novRaw = novedadesMap.get(c.id);
      const libsContrato = libranzasPorContrato.get(c.id) || [];
      let novEfectiva = novRaw ? { ...novRaw } : undefined;

      if (libsContrato.length > 0) {
        const items: NovedadConceptoInputDto[] = [...(novRaw?.novedades_conceptos || [])];
        if (items.length === 0 && novRaw) {
          if (Number(novRaw.horas_extras_diurnas_valor || 0) > 0) {
            items.push({ codigo_concepto: 'HED', valor: Number(novRaw.horas_extras_diurnas_valor) });
          }
          if (Number(novRaw.horas_extras_nocturnas_valor || 0) > 0) {
            items.push({ codigo_concepto: 'HEN', valor: Number(novRaw.horas_extras_nocturnas_valor) });
          }
          if (Number(novRaw.recargos_nocturnos_festivos_valor || 0) > 0) {
            items.push({ codigo_concepto: 'RN', valor: Number(novRaw.recargos_nocturnos_festivos_valor) });
          }
          if (Number(novRaw.comisiones_bonificaciones || 0) > 0) {
            items.push({ codigo_concepto: 'COMISION', valor: Number(novRaw.comisiones_bonificaciones) });
          }
          if (Number(novRaw.otras_deducciones || 0) > 0) {
            items.push({ codigo_concepto: 'OTRAS_DED', valor: Number(novRaw.otras_deducciones) });
          }
        }
        for (const lib of libsContrato) {
          const cuotaAplicar = Math.min(Number(lib.valor_cuota), Number(lib.saldo_pendiente));
          if (cuotaAplicar > 0) {
            items.push({
              codigo_concepto: lib.codigo_concepto || 'LIBRANZA',
              cantidad: 1,
              valor: cuotaAplicar,
            });
          }
        }
        novEfectiva = {
          ...(novRaw || { contrato_id: c.id, dias_trabajados: 30 }),
          novedades_conceptos: items,
        };
      }

      const tc =
        (c.tipo_contrato_config_id
          ? tiposContrato.find((x) => x.id === c.tipo_contrato_config_id)
          : undefined) || tiposMap.get(String(c.tipo_contrato || '').toUpperCase());

      const calc = liquidarDetalleEmpleado(c, param, novEfectiva, {
        tipoContratoConfig: tc,
        conceptosCatalogo,
      });
      const { conceptos_calculados, ...camposDetalle } = calc;

      const det = this.detalleRepo.create({
        nomina_periodo_id: periodo.id,
        contrato_id: c.id,
        ...camposDetalle,
        estado_dian: 'PENDIENTE',
      });
      const savedDet = await this.detalleRepo.save(det);

      if (this.detalleConceptoRepo && conceptos_calculados.length > 0) {
        const entidadesConceptos = conceptos_calculados.map((item) =>
          this.detalleConceptoRepo!.create({
            nomina_detalle_id: savedDet.id,
            ...item,
          }),
        );
        savedDet.conceptos = await this.detalleConceptoRepo.save(entidadesConceptos);
      }

      detallesGuardados.push(savedDet);

      totalDevengado += calc.total_devengado;
      totalDeducido += calc.total_deducido;
      totalNeto += calc.neto_pagar;
      totalAportes += calc.total_aportes_patronales;
      totalProvisiones += calc.total_provisiones;
    }

    periodo.total_devengado = Number(totalDevengado.toFixed(2));
    periodo.total_deducido = Number(totalDeducido.toFixed(2));
    periodo.total_neto_pagar = Number(totalNeto.toFixed(2));
    periodo.total_aportes_patronales = Number(totalAportes.toFixed(2));
    periodo.total_provisiones = Number(totalProvisiones.toFixed(2));
    periodo.detalles = detallesGuardados;

    return await this.periodoRepo.save(periodo);
  }

  /**
   * Causa contablemente la nómina (CAU) y genera XML + CUNE DIAN por cada empleado
   */
  async causarPeriodo(empresaId: string, periodoId: string, usuario?: any) {
    const periodo = await this.periodoRepo.findOne({
      where: { id: periodoId, empresa_id: empresaId },
      relations: { detalles: { contrato: { empleado: true } } },
    });
    if (!periodo) throw new NotFoundException(`Período de nómina ${periodoId} no encontrado.`);
    if (periodo.estado !== EstadoNominaPeriodo.BORRADOR) {
      throw new BadRequestException(`Solo se pueden causar nóminas en estado BORRADOR.`);
    }

    const fechaContable = new Date(periodo.fecha_fin).toISOString().split('T')[0];
    if (this.periodosService) {
      await this.periodosService.validarPeriodoAbierto(empresaId, fechaContable);
    }

    const param = await this.obtenerParametros(empresaId, periodo.anio);
    const empresa = await this.empresaRepo?.findOne
      ? await this.empresaRepo.findOne({ where: { id: empresaId } })
      : null;

    const ctaSueldos = await this.resolverCuenta(empresaId, param.cuenta_sueldos_gasto_id, ['510506', '5105'], '5105', 'Gasto Sueldos');
    const ctaVentas = await this.resolverCuentaOpcional(empresaId, param.cuenta_gasto_ventas_id, ['520506', '5205'], '5205', ctaSueldos);
    const ctaOperacion = await this.resolverCuentaOpcional(empresaId, param.cuenta_costo_operacion_id, ['720506', '7205'], '7205', ctaSueldos);
    const ctaAuxTransp = await this.resolverCuenta(empresaId, param.cuenta_aux_transporte_gasto_id, ['510527', '5105'], '5105', 'Gasto Auxilio Transporte');
    const ctaAportesGasto = await this.resolverCuenta(empresaId, param.cuenta_aportes_gasto_id, ['510568', '510570', '5105'], '5105', 'Gasto Aportes');
    const ctaProvGasto = await this.resolverCuenta(empresaId, param.cuenta_provisiones_gasto_id, ['510530', '5105'], '5105', 'Gasto Provisiones');
    const ctaSalariosPagar = await this.resolverCuenta(empresaId, param.cuenta_salarios_por_pagar_id, ['250505', '2505'], '2505', 'Salarios por Pagar');
    const ctaAportesPagar = await this.resolverCuenta(empresaId, param.cuenta_aportes_por_pagar_id, ['237005', '2370', '2380'], '2370', 'Aportes por Pagar');
    const ctaRetefuente = await this.resolverCuenta(empresaId, param.cuenta_retefuente_laboral_id, ['236505', '2365'], '2365', 'Retefuente Laboral');
    const ctaProvPasivo = await this.resolverCuenta(empresaId, param.cuenta_provisiones_pasivo_id, ['261005', '2610'], '2610', 'Provisiones Prestaciones');

    const refNom = `NOM-${periodo.anio}${String(periodo.mes).padStart(2, '0')}-${periodo.numero_periodo}`;
    const lineas: any[] = [];

    for (const det of periodo.detalles) {
      const terceroEmp = det.contrato?.tercero_id || null;
      const ccEmp = det.contrato?.centro_costo_id || null;
      const empNombre = det.contrato?.empleado?.nombre_completo || det.contrato?.codigo_contrato || 'Empleado';
      const area = String(det.contrato?.area_contable || 'ADMIN').toUpperCase();
      const ctaArea = area === 'VENTAS' ? ctaVentas : area === 'OPERACION' ? ctaOperacion : ctaSueldos;

      const auxDet = Number(det.auxilio_transporte_periodo || 0);
      const sueldosDet = Number((Number(det.total_devengado) - auxDet).toFixed(2));
      const aportesPatDet = Number(det.total_aportes_patronales || 0);
      const provDet = Number(det.total_provisiones || 0);
      const reteDet = Number(det.deduccion_retefuente || 0);
      const dedSinReteDet = Number((Number(det.total_deducido) - reteDet).toFixed(2));
      const pasivoSsDet = Number((dedSinReteDet + aportesPatDet).toFixed(2));
      const netoDet = Number(det.neto_pagar || 0);

      if (sueldosDet > 0) {
        lineas.push({
          cuenta_id: ctaArea,
          tercero_id: terceroEmp,
          centro_costo_id: ccEmp,
          debito: sueldosDet,
          credito: 0,
          glosa_detalle: `Sueldos y devengos ${refNom} - ${empNombre}`,
          documento_referencia: refNom,
        });
      }
      if (auxDet > 0) {
        lineas.push({
          cuenta_id: ctaAuxTransp,
          tercero_id: terceroEmp,
          centro_costo_id: ccEmp,
          debito: auxDet,
          credito: 0,
          glosa_detalle: `Auxilio de transporte ${refNom} - ${empNombre}`,
          documento_referencia: refNom,
        });
      }
      if (aportesPatDet > 0) {
        lineas.push({
          cuenta_id: ctaAportesGasto,
          tercero_id: terceroEmp,
          centro_costo_id: ccEmp,
          debito: aportesPatDet,
          credito: 0,
          glosa_detalle: `Seguridad social y parafiscales ${refNom} - ${empNombre}`,
          documento_referencia: refNom,
        });
      }
      if (provDet > 0) {
        lineas.push({
          cuenta_id: ctaProvGasto,
          tercero_id: terceroEmp,
          centro_costo_id: ccEmp,
          debito: provDet,
          credito: 0,
          glosa_detalle: `Provisiones prestaciones ${refNom} - ${empNombre}`,
          documento_referencia: refNom,
        });
      }
      if (netoDet > 0) {
        lineas.push({
          cuenta_id: ctaSalariosPagar,
          tercero_id: terceroEmp,
          centro_costo_id: ccEmp,
          debito: 0,
          credito: netoDet,
          glosa_detalle: `Salario neto por pagar ${refNom} - ${empNombre}`,
          documento_referencia: refNom,
        });
      }
      if (pasivoSsDet > 0) {
        lineas.push({
          cuenta_id: ctaAportesPagar,
          tercero_id: terceroEmp,
          centro_costo_id: ccEmp,
          debito: 0,
          credito: pasivoSsDet,
          glosa_detalle: `SS, parafiscales y deducciones ${refNom} - ${empNombre}`,
          documento_referencia: refNom,
        });
      }
      if (reteDet > 0) {
        lineas.push({
          cuenta_id: ctaRetefuente,
          tercero_id: terceroEmp,
          centro_costo_id: ccEmp,
          debito: 0,
          credito: reteDet,
          glosa_detalle: `Retefuente laboral ${refNom} - ${empNombre}`,
          documento_referencia: refNom,
        });
      }
      if (provDet > 0) {
        lineas.push({
          cuenta_id: ctaProvPasivo,
          tercero_id: terceroEmp,
          centro_costo_id: ccEmp,
          debito: 0,
          credito: provDet,
          glosa_detalle: `Pasivo provisiones prestaciones ${refNom} - ${empNombre}`,
          documento_referencia: refNom,
        });
      }
    }
    const asiento = await this.asientosService.create({
      empresa_id: empresaId,
      tipo_comprobante: TipoComprobante.CAU,
      fecha_contable: fechaContable,
      glosa_general: `Causación Nómina Electrónica ${refNom} (${periodo.detalles.length} empleados)`,
      origen_sistema: 'NOMINA',
      origen_documento_tipo: 'CAUSACION_NOMINA',
      origen_documento_id: periodo.id,
      created_by: usuario?.id || usuario?.sub,
      lineas,
    });

    // Generar XML DIAN <NominaIndividual TipoXML="102"> completo + CUNE oficial Res. 000013 para cada empleado
    const dianCfg: DianSoftwareConfig = {
      ambiente: param.dian_ambiente || '2',
      prefijoNe: param.dian_prefijo_ne || 'NE',
      prefijoNa: param.dian_prefijo_na || 'NA',
      softwareId: param.dian_software_id || null,
      softwarePin: param.dian_software_pin || '12345',
      testsetId: param.dian_testset_id || null,
    };
    let seqIndex = 1;
    for (const det of periodo.detalles) {
      const consecutivo = `${periodo.anio}${String(periodo.mes).padStart(2, '0')}${periodo.numero_periodo}${String(seqIndex++).padStart(4, '0')}`;
      const { cune, xml } = generarXmlNominaIndividual102({
        empresa,
        periodo,
        detalle: {
          contrato: det.contrato,
          dias_trabajados: Number(det.dias_trabajados || 30),
          sueldo_basico_periodo: Number(det.sueldo_basico_periodo || 0),
          auxilio_transporte_periodo: Number(det.auxilio_transporte_periodo || 0),
          horas_extras_diurnas_valor: Number(det.horas_extras_diurnas_valor || 0),
          horas_extras_nocturnas_valor: Number(det.horas_extras_nocturnas_valor || 0),
          recargos_nocturnos_festivos_valor: Number(det.recargos_nocturnos_festivos_valor || 0),
          comisiones_bonificaciones: Number(det.comisiones_bonificaciones || 0),
          otros_devengos_no_salariales: Number(det.otros_devengos_no_salariales || 0),
          valor_incapacidades_licencias: Number(det.valor_incapacidades_licencias || 0),
          valor_vacaciones: Number(det.valor_vacaciones || 0),
          total_devengado: Number(det.total_devengado || 0),
          deduccion_salud: Number(det.deduccion_salud || 0),
          deduccion_pension: Number(det.deduccion_pension || 0),
          deduccion_fsp: Number(det.deduccion_fsp || 0),
          deduccion_retefuente: Number(det.deduccion_retefuente || 0),
          otras_deducciones: Number(det.otras_deducciones || 0),
          total_deducido: Number(det.total_deducido || 0),
          neto_pagar: Number(det.neto_pagar || 0),
        },
        consecutivo,
        fechaGen: fechaContable,
        config: dianCfg,
      });
      det.cune = cune;
      det.xml_dian = xml;
      det.tipo_xml_dian = '102';
      det.estado_dian = 'GENERADO';
      await this.detalleRepo.save(det);
    }

    periodo.asiento_causacion_id = asiento.id;
    periodo.estado = EstadoNominaPeriodo.CAUSADA;
    const guardado = await this.periodoRepo.save(periodo);

    // Actualizar saldo de libranzas y días de vacaciones disfrutados en contrato
    for (const det of periodo.detalles) {
      if (Number(det.dias_vacaciones || 0) > 0 && det.contrato && this.contratoRepo?.save) {
        det.contrato.dias_vacaciones_disfrutados = Number(
          (Number(det.contrato.dias_vacaciones_disfrutados || 0) + Number(det.dias_vacaciones)).toFixed(2),
        );
        await this.contratoRepo.save(det.contrato);
      }
    }

    if (this.libranzaRepo) {
      const contratoIds = periodo.detalles.map((d) => d.contrato_id);
      if (contratoIds.length > 0) {
        const libs = await this.libranzaRepo.find({
          where: {
            empresa_id: empresaId,
            estado: EstadoLibranzaPrestamo.ACTIVO,
            fecha_inicio: LessThanOrEqual(new Date(periodo.fecha_fin)),
          },
        });
        for (const lib of libs) {
          if (!contratoIds.includes(lib.contrato_id) || Number(lib.saldo_pendiente) <= 0) continue;
          const cuota = Math.min(Number(lib.valor_cuota), Number(lib.saldo_pendiente));
          lib.saldo_pendiente = Number(Math.max(0, Number(lib.saldo_pendiente) - cuota).toFixed(2));
          lib.cuotas_pagadas = Number(lib.cuotas_pagadas || 0) + 1;
          if (lib.saldo_pendiente <= 0.01) {
            lib.saldo_pendiente = 0;
            lib.estado = EstadoLibranzaPrestamo.PAGADO;
          }
          await this.libranzaRepo.save(lib);
        }
      }
    }

    await this.auditoriaService.registrarLog({
      empresa_id: empresaId,
      usuario_id: usuario?.id || usuario?.sub || null,
      usuario_email: usuario?.email || 'sistema@pacyolo.com',
      metodo_http: 'POST',
      ruta: `/api/v1/nomina/periodos/${periodoId}/causar`,
      accion: 'CAUSAR_NOMINA_ELECTRONICA',
      modulo: 'NOMINA',
      entidad_id: periodo.id,
      datos_nuevos: {
        numero_comprobante: asiento.numero_comprobante,
        total_neto_pagar: periodo.total_neto_pagar,
      },
    });

    return { periodo: guardado, asiento };
  }

  /**
   * Paga la nómina causada mediante Comprobante de Egreso (EGR) bancario con detalle analítico por empleado
   */
  async pagarPeriodo(periodoId: string, dto: PagarNominaDto, usuario?: any) {
    const periodo = await this.periodoRepo.findOne({
      where: { id: periodoId, empresa_id: dto.empresa_id },
      relations: { detalles: { contrato: { empleado: true } } },
    });
    if (!periodo) throw new NotFoundException(`Período de nómina ${periodoId} no encontrado.`);
    if (periodo.estado !== EstadoNominaPeriodo.CAUSADA) {
      throw new BadRequestException('La nómina debe estar en estado CAUSADA antes de emitir el pago.');
    }
    if (this.periodosService) {
      await this.periodosService.validarPeriodoAbierto(dto.empresa_id, dto.fecha_egreso);
    }

    const param = await this.obtenerParametros(dto.empresa_id, periodo.anio);
    const ctaSalariosPagar = await this.resolverCuenta(dto.empresa_id, param.cuenta_salarios_por_pagar_id, ['250505', '2505'], '2505', 'Salarios por Pagar');
    const neto = Number(periodo.total_neto_pagar);
    const refNom = `NOM-${periodo.anio}${String(periodo.mes).padStart(2, '0')}-${periodo.numero_periodo}`;

    const lineasPago: any[] = [];
    const detallesPositivos = (periodo.detalles || []).filter((d) => Number(d.neto_pagar) > 0);
    if (detallesPositivos.length > 0) {
      for (const det of detallesPositivos) {
        lineasPago.push({
          cuenta_id: ctaSalariosPagar,
          tercero_id: det.contrato?.tercero_id || null,
          centro_costo_id: det.contrato?.centro_costo_id || null,
          debito: Number(det.neto_pagar),
          credito: 0,
          glosa_detalle: `Pago salario ${refNom} - ${det.contrato?.empleado?.nombre_completo || det.contrato?.codigo_contrato || 'Empleado'}`,
          documento_referencia: refNom,
        });
      }
    } else {
      lineasPago.push({
        cuenta_id: ctaSalariosPagar,
        debito: neto,
        credito: 0,
        glosa_detalle: `Cancelación salarios por pagar ${refNom}`,
        documento_referencia: refNom,
      });
    }
    lineasPago.push({
      cuenta_id: dto.cuenta_banco_pago_id,
      debito: 0,
      credito: neto,
      glosa_detalle: `Giro bancario pago nómina ${refNom}`,
      documento_referencia: refNom,
    });

    const asientoPago = await this.asientosService.create({
      empresa_id: dto.empresa_id,
      tipo_comprobante: TipoComprobante.EGR,
      fecha_contable: dto.fecha_egreso,
      glosa_general: `Pago de Nómina ${refNom}`,
      origen_sistema: 'NOMINA',
      origen_documento_tipo: 'PAGO_NOMINA',
      origen_documento_id: `PAGO-${periodo.id}`,
      created_by: usuario?.id || usuario?.sub,
      lineas: lineasPago,
    });

    periodo.asiento_pago_id = asientoPago.id;
    periodo.estado = EstadoNominaPeriodo.PAGADA;
    const guardado = await this.periodoRepo.save(periodo);

    return { periodo: guardado, asiento: asientoPago };
  }

  /**
   * Reversa el pago (EGR) siguiendo orden LIFO (Pilar 5), devolviendo la nómina a estado CAUSADA
   */
  async anularPagoPeriodo(empresaId: string, periodoId: string, motivo: string, usuario?: any) {
    const periodo = await this.periodoRepo.findOne({
      where: { id: periodoId, empresa_id: empresaId },
    });
    if (!periodo) throw new NotFoundException(`Período de nómina ${periodoId} no encontrado.`);
    if (periodo.estado !== EstadoNominaPeriodo.PAGADA || !periodo.asiento_pago_id) {
      throw new BadRequestException('Solo se puede anular el pago de una nómina en estado PAGADA.');
    }

    await this.asientosService.anular(
      periodo.asiento_pago_id,
      `Reversión LIFO pago de nómina: ${motivo}`,
      usuario?.id || usuario?.sub,
      true,
    );

    periodo.asiento_pago_id = null;
    periodo.estado = EstadoNominaPeriodo.CAUSADA;
    const guardado = await this.periodoRepo.save(periodo);

    await this.auditoriaService.registrarLog({
      empresa_id: empresaId,
      usuario_id: usuario?.id || usuario?.sub || null,
      usuario_email: usuario?.email || 'sistema@pacyolo.com',
      metodo_http: 'POST',
      ruta: `/api/v1/nomina/periodos/${periodoId}/anular-pago`,
      accion: 'ANULAR_PAGO_NOMINA_LIFO',
      modulo: 'NOMINA',
      entidad_id: periodo.id,
      datos_nuevos: { motivo },
    });

    return { periodo: guardado };
  }

  /**
   * Anulación auditable LIFO de período de nómina (Pilar 5): exige anular el pago previo si fue PAGADA
   */
  async anularPeriodo(empresaId: string, periodoId: string, motivo: string, usuario?: any) {
    const periodo = await this.periodoRepo.findOne({
      where: { id: periodoId, empresa_id: empresaId },
      relations: { detalles: { contrato: true } },
    });
    if (!periodo) throw new NotFoundException(`Período de nómina ${periodoId} no encontrado.`);
    if (periodo.estado === EstadoNominaPeriodo.ANULADA) {
      throw new BadRequestException('El período de nómina ya se encuentra ANULADO.');
    }
    if (periodo.estado === EstadoNominaPeriodo.PAGADA) {
      throw new BadRequestException(
        'Pilar 5 (Orden LIFO): No se puede anular una nómina PAGADA. Debe anular primero el pago (EGR) para retornarla a CAUSADA.',
      );
    }

    if (periodo.estado === EstadoNominaPeriodo.CAUSADA) {
      if (periodo.asiento_causacion_id) {
        await this.asientosService.anular(
          periodo.asiento_causacion_id,
          `Anulación Nómina ${periodo.anio}-${periodo.mes} (${periodo.numero_periodo}): ${motivo}`,
          usuario?.id || usuario?.sub,
          true,
        );
      }

      // Revertir días de vacaciones disfrutadas e historial de libranzas descontadas en este período
      for (const det of periodo.detalles || []) {
        if (Number(det.dias_vacaciones || 0) > 0 && det.contrato && this.contratoRepo?.save) {
          det.contrato.dias_vacaciones_disfrutados = Math.max(
            0,
            Number((Number(det.contrato.dias_vacaciones_disfrutados || 0) - Number(det.dias_vacaciones)).toFixed(2)),
          );
          await this.contratoRepo.save(det.contrato);
        }
        if (det.estado_dian && this.detalleRepo?.save) {
          det.estado_dian = 'ANULADO';
          await this.detalleRepo.save(det);
        }
      }

      if (this.libranzaRepo) {
        const contratoIds = (periodo.detalles || []).map((d) => d.contrato_id);
        if (contratoIds.length > 0) {
          const libs = await this.libranzaRepo.find({
            where: {
              empresa_id: empresaId,
              fecha_inicio: LessThanOrEqual(new Date(periodo.fecha_fin)),
            },
          });
          for (const lib of libs) {
            if (!contratoIds.includes(lib.contrato_id) || Number(lib.cuotas_pagadas || 0) <= 0) continue;
            const nuevoSaldo = Math.min(
              Number(lib.valor_total),
              Number((Number(lib.saldo_pendiente) + Number(lib.valor_cuota)).toFixed(2)),
            );
            lib.saldo_pendiente = nuevoSaldo;
            lib.cuotas_pagadas = Math.max(0, Number(lib.cuotas_pagadas) - 1);
            lib.estado = EstadoLibranzaPrestamo.ACTIVO;
            await this.libranzaRepo.save(lib);
          }
        }
      }
    }

    periodo.estado = EstadoNominaPeriodo.ANULADA;
    periodo.motivo_anulacion = motivo;
    periodo.anulado_at = new Date();
    const guardado = await this.periodoRepo.save(periodo);

    await this.auditoriaService.registrarLog({
      empresa_id: empresaId,
      usuario_id: usuario?.id || usuario?.sub || null,
      usuario_email: usuario?.email || 'sistema@pacyolo.com',
      metodo_http: 'POST',
      ruta: `/api/v1/nomina/periodos/${periodoId}/anular`,
      accion: 'ANULAR_NOMINA_LIFO',
      modulo: 'NOMINA',
      entidad_id: periodo.id,
      datos_nuevos: { motivo },
    });

    return { periodo: guardado };
  }

  /**
   * Importación masiva de novedades (Mega Empresas: 100-10.000+ empleados por identificación o código de contrato)
   */
  async importarNovedadesMasivo(dto: ImportarNovedadesMasivoDto, usuario?: any) {
    const contratos = await this.contratoRepo.find({
      where: { empresa_id: dto.empresa_id, estado: EstadoContratoLaboral.ACTIVO },
      relations: { empleado: true },
    });
    const porCodigo = new Map(contratos.map((c) => [c.codigo_contrato.trim().toUpperCase(), c]));
    const porNit = new Map(
      contratos
        .filter((c) => c.empleado?.numero_identificacion)
        .map((c) => [c.empleado.numero_identificacion.trim(), c]),
    );

    const novedadesMap = new Map<string, any>();
    const noEncontrados: Array<{ fila: number; referencia: string }> = [];

    dto.filas.forEach((f, idx) => {
      const codKey = (f.codigo_contrato || '').trim().toUpperCase();
      const nitKey = (f.numero_identificacion || '').trim();
      const ctr = (codKey ? porCodigo.get(codKey) : undefined) || (nitKey ? porNit.get(nitKey) : undefined);
      if (!ctr) {
        noEncontrados.push({ fila: idx + 1, referencia: f.codigo_contrato || f.numero_identificacion || 'vacía' });
        return;
      }

      const conceptos: NovedadConceptoInputDto[] = [];
      if (Number(f.horas_hed || 0) > 0) conceptos.push({ codigo_concepto: 'HED', cantidad: Number(f.horas_hed) });
      if (Number(f.horas_hen || 0) > 0) conceptos.push({ codigo_concepto: 'HEN', cantidad: Number(f.horas_hen) });
      if (Number(f.horas_rn || 0) > 0) conceptos.push({ codigo_concepto: 'RN', cantidad: Number(f.horas_rn) });
      if (Number(f.comisiones || 0) > 0) conceptos.push({ codigo_concepto: 'COMISION', valor: Number(f.comisiones) });
      if (Number(f.bono_no_salarial || 0) > 0) conceptos.push({ codigo_concepto: 'BONO_NO_SALARIAL', valor: Number(f.bono_no_salarial) });
      if (Number(f.otras_deducciones || 0) > 0) conceptos.push({ codigo_concepto: 'OTRAS_DED', valor: Number(f.otras_deducciones) });

      novedadesMap.set(ctr.id, {
        contrato_id: ctr.id,
        dias_trabajados: Number(f.dias_trabajados),
        dias_incapacidad_eps: Number(f.dias_incapacidad_eps || 0),
        dias_incapacidad_arl: Number(f.dias_incapacidad_arl || 0),
        dias_licencia_remunerada: Number(f.dias_licencia_remunerada || 0),
        dias_licencia_no_remunerada: Number(f.dias_licencia_no_remunerada || 0),
        dias_vacaciones_disfrutados: Number(f.dias_vacaciones_disfrutados || 0),
        novedades_conceptos: conceptos,
      });
    });

    const periodo = await this.liquidarPeriodo(
      {
        empresa_id: dto.empresa_id,
        anio: dto.anio,
        mes: dto.mes,
        numero_periodo: dto.numero_periodo,
        frecuencia: dto.frecuencia,
        fecha_inicio: dto.fecha_inicio,
        fecha_fin: dto.fecha_fin,
        fecha_pago: dto.fecha_pago,
        novedades: Array.from(novedadesMap.values()),
      },
      usuario,
    );

    return {
      periodo,
      filas_recibidas: dto.filas.length,
      contratos_emparejados: novedadesMap.size,
      advertencias_no_encontrados: noEncontrados,
    };
  }

  /**
   * Genera archivo plano PILA (Resolución 2388 de 2016) para SOI / MiPlanilla / Simple / Aportes en Línea
   */
  async generarPilaPeriodo(empresaId: string, periodoId: string, codigoOperador?: string) {
    const periodo = await this.periodoRepo.findOne({
      where: { id: periodoId, empresa_id: empresaId },
      relations: { detalles: { contrato: { empleado: true } } },
    });
    if (!periodo) throw new NotFoundException(`Período de nómina ${periodoId} no encontrado.`);

    const empresa = await this.empresaRepo?.findOne
      ? await this.empresaRepo.findOne({ where: { id: empresaId } })
      : null;

    return generarArchivoPilaRes2388({
      empresa,
      periodo,
      detalles: periodo.detalles || [],
      codigoOperador,
    });
  }

  /**
   * Genera archivo plano de Dispersión Bancaria Masiva (ACH Colombia / Bancolombia PAB / CSV Tesorería)
   */
  async generarDispersionBancariaPeriodo(
    empresaId: string,
    periodoId: string,
    formato?: FormatoDispersionAch,
    cuentaOrigen?: string,
  ) {
    const periodo = await this.periodoRepo.findOne({
      where: { id: periodoId, empresa_id: empresaId },
      relations: { detalles: { contrato: { empleado: true } } },
    });
    if (!periodo) throw new NotFoundException(`Período de nómina ${periodoId} no encontrado.`);

    const empresa = await this.empresaRepo?.findOne
      ? await this.empresaRepo.findOne({ where: { id: empresaId } })
      : null;

    return generarArchivoDispersionAch({
      empresa,
      periodo,
      detalles: periodo.detalles || [],
      formato,
      cuentaOrigen,
    });
  }

  async obtenerXmlDetalle(empresaId: string, detalleId: string) {
    const det = await this.detalleRepo.findOne({
      where: { id: detalleId },
      relations: { periodo: true, contrato: { empleado: true } },
    });
    if (!det || det.periodo?.empresa_id !== empresaId) {
      throw new NotFoundException(`Detalle de nómina ${detalleId} no encontrado.`);
    }
    return {
      id: det.id,
      cune: det.cune,
      tipo_xml_dian: det.tipo_xml_dian || '102',
      tipo_nota_ajuste: det.tipo_nota_ajuste ?? null,
      cune_predecesor: det.cune_predecesor ?? null,
      dian_track_id: det.dian_track_id ?? null,
      dian_application_response: det.dian_application_response ?? null,
      dian_enviado_at: det.dian_enviado_at ?? null,
      estado_dian: det.estado_dian,
      xml_dian: det.xml_dian,
    };
  }

  /**
   * Consolida todas las quincenas/períodos del mismo mes (Q1+Q2) generando XML <NominaIndividual TipoXML="102"> + ZIP DIAN
   */
  async consolidarDianMensual(empresaId: string, periodoId: string, privateKeyPem?: string) {
    const refPeriodo = await this.periodoRepo.findOne({
      where: { id: periodoId, empresa_id: empresaId },
    });
    if (!refPeriodo) throw new NotFoundException(`Período de nómina ${periodoId} no encontrado.`);

    const periodosMes = await this.periodoRepo.find({
      where: {
        empresa_id: empresaId,
        anio: refPeriodo.anio,
        mes: refPeriodo.mes,
        estado: Not(EstadoNominaPeriodo.ANULADA),
      },
      relations: { detalles: { contrato: { empleado: true } } },
      order: { numero_periodo: 'ASC' },
    });

    const todosDetalles = periodosMes.flatMap((p) => p.detalles || []);
    const consolidados = consolidarDetallesMensualesDian(todosDetalles);
    if (consolidados.length === 0) {
      throw new BadRequestException('No hay detalles de nómina activos para consolidar en el mes.');
    }

    const [param, empresa] = await Promise.all([
      this.obtenerParametros(empresaId, refPeriodo.anio),
      this.empresaRepo?.findOne ? this.empresaRepo.findOne({ where: { id: empresaId } }) : Promise.resolve(null),
    ]);

    const dianCfg: DianSoftwareConfig = {
      ambiente: param.dian_ambiente || '2',
      prefijoNe: param.dian_prefijo_ne || 'NE',
      prefijoNa: param.dian_prefijo_na || 'NA',
      softwareId: param.dian_software_id || null,
      softwarePin: param.dian_software_pin || '12345',
      testsetId: param.dian_testset_id || null,
      privateKeyPem: privateKeyPem || null,
    };

    const documentos = consolidados.map((item, idx) => {
      const consecutivo = `${refPeriodo.anio}${String(refPeriodo.mes).padStart(2, '0')}${String(idx + 1).padStart(4, '0')}`;
      const gen = generarXmlNominaIndividual102({
        empresa,
        periodo: {
          anio: refPeriodo.anio,
          mes: refPeriodo.mes,
          fecha_inicio: periodosMes[0].fecha_inicio,
          fecha_fin: periodosMes[periodosMes.length - 1].fecha_fin,
          fecha_pago: periodosMes[periodosMes.length - 1].fecha_pago,
          frecuencia: refPeriodo.frecuencia,
        },
        detalle: item,
        consecutivo,
        config: dianCfg,
      });
      return {
        codigo_contrato: item.contrato?.codigo_contrato || '',
        empleado_nombre: item.contrato?.empleado?.nombre_completo || 'Empleado',
        empleado_identificacion: item.contrato?.empleado?.numero_identificacion || '',
        numero_documento: gen.numeroDocumento,
        cune: gen.cune,
        qr_url: gen.qrUrl,
        modo_firma: gen.modoFirma,
        total_devengado: item.total_devengado,
        total_deducido: item.total_deducido,
        neto_pagar: item.neto_pagar,
        xml: gen.xml,
      };
    });

    const nombreZip = `NOMINA_${empresa?.nit || '900000000'}_${refPeriodo.anio}${String(refPeriodo.mes).padStart(2, '0')}.zip`;
    const zipBuffer = construirZipArchivosDian(
      documentos.map((d) => ({ nombre: `${d.numero_documento}.xml`, contenido: d.xml })),
    );

    return {
      anio: refPeriodo.anio,
      mes: refPeriodo.mes,
      periodos_consolidados: periodosMes.length,
      empleados_consolidados: documentos.length,
      nombre_zip: nombreZip,
      zip_base64: zipBuffer.toString('base64'),
      documentos,
      dian_config: {
        ambiente: dianCfg.ambiente,
        software_id_configurado: Boolean(dianCfg.softwareId),
        testset_id_configurado: Boolean(dianCfg.testsetId),
      },
    };
  }

  /**
   * Genera Nota de Ajuste <NominaIndividualDeAjuste TipoXML="103"> (1 = Reemplazar, 2 = Eliminar)
   */
  async generarNotaAjusteDian(empresaId: string, detalleId: string, dto: NotaAjusteDianDto, usuario?: any) {
    const det = await this.detalleRepo.findOne({
      where: { id: detalleId },
      relations: { periodo: true, contrato: { empleado: true } },
    });
    if (!det || det.periodo?.empresa_id !== empresaId) {
      throw new NotFoundException(`Detalle de nómina ${detalleId} no encontrado.`);
    }
    if (!det.cune) {
      throw new BadRequestException('El documento predecesor aún no posee CUNE generado.');
    }

    const [param, empresa] = await Promise.all([
      this.obtenerParametros(empresaId, det.periodo.anio),
      this.empresaRepo?.findOne ? this.empresaRepo.findOne({ where: { id: empresaId } }) : Promise.resolve(null),
    ]);

    const cunePredecesor = det.cune;
    const numeroPred = `${param.dian_prefijo_ne || 'NE'}${det.periodo.anio}${String(det.periodo.mes).padStart(2, '0')}0001`;
    const fechaGenPred = new Date(det.periodo.fecha_fin).toISOString().split('T')[0];

    const nuevoDev = dto.devengado_nuevo !== undefined ? Number(dto.devengado_nuevo) : Number(det.total_devengado);
    const nuevoDed = dto.deducido_nuevo !== undefined ? Number(dto.deducido_nuevo) : Number(det.total_deducido);
    const nuevoNeto = Number(Math.max(0, nuevoDev - nuevoDed).toFixed(2));

    const consecutivo = `${det.periodo.anio}${String(det.periodo.mes).padStart(2, '0')}${Math.floor(1000 + Math.random() * 8999)}`;
    const ajuste = generarXmlNominaAjuste103({
      empresa,
      periodo: det.periodo,
      detalle: {
        contrato: det.contrato,
        dias_trabajados: Number(det.dias_trabajados || 30),
        sueldo_basico_periodo: Number(det.sueldo_basico_periodo || 0),
        auxilio_transporte_periodo: Number(det.auxilio_transporte_periodo || 0),
        horas_extras_diurnas_valor: Number(det.horas_extras_diurnas_valor || 0),
        horas_extras_nocturnas_valor: Number(det.horas_extras_nocturnas_valor || 0),
        recargos_nocturnos_festivos_valor: Number(det.recargos_nocturnos_festivos_valor || 0),
        comisiones_bonificaciones: Number(det.comisiones_bonificaciones || 0),
        otros_devengos_no_salariales: Number(det.otros_devengos_no_salariales || 0),
        valor_incapacidades_licencias: Number(det.valor_incapacidades_licencias || 0),
        valor_vacaciones: Number(det.valor_vacaciones || 0),
        total_devengado: nuevoDev,
        deduccion_salud: Number(det.deduccion_salud || 0),
        deduccion_pension: Number(det.deduccion_pension || 0),
        deduccion_fsp: Number(det.deduccion_fsp || 0),
        deduccion_retefuente: Number(det.deduccion_retefuente || 0),
        otras_deducciones: Number(det.otras_deducciones || 0),
        total_deducido: nuevoDed,
        neto_pagar: nuevoNeto,
      },
      tipoNota: dto.tipo_nota === 2 ? 2 : 1,
      numeroPred,
      cunePred: cunePredecesor,
      fechaGenPred,
      consecutivo,
      motivo: dto.motivo,
      config: {
        ambiente: param.dian_ambiente || '2',
        prefijoNe: param.dian_prefijo_ne || 'NE',
        prefijoNa: param.dian_prefijo_na || 'NA',
        softwareId: param.dian_software_id || null,
        softwarePin: param.dian_software_pin || '12345',
      },
    });

    det.cune_predecesor = cunePredecesor;
    det.cune = ajuste.cune;
    det.xml_dian = ajuste.xml;
    det.tipo_xml_dian = '103';
    det.tipo_nota_ajuste = dto.tipo_nota === 2 ? 2 : 1;
    det.estado_dian = dto.tipo_nota === 2 ? 'AJUSTE_ELIMINACION' : 'AJUSTE_REEMPLAZO';
    await this.detalleRepo.save(det);

    await this.auditoriaService.registrarLog({
      empresa_id: empresaId,
      usuario_id: usuario?.id || usuario?.sub || null,
      usuario_email: usuario?.email || 'sistema@pacyolo.com',
      metodo_http: 'POST',
      ruta: `/api/v1/nomina/detalles/${detalleId}/nota-ajuste-dian`,
      accion: 'NOTA_AJUSTE_NOMINA_DIAN_103',
      modulo: 'NOMINA',
      entidad_id: det.id,
      datos_nuevos: {
        tipo_nota: det.tipo_nota_ajuste,
        cune_nuevo: det.cune,
        cune_predecesor: cunePredecesor,
        motivo: dto.motivo || null,
      },
    });

    return {
      id: det.id,
      tipo_xml_dian: '103',
      tipo_nota_ajuste: det.tipo_nota_ajuste,
      cune: det.cune,
      cune_predecesor: cunePredecesor,
      estado_dian: det.estado_dian,
      xml_dian: det.xml_dian,
    };
  }

  /**
   * Empaqueta ZIP + Sobre SOAP (SendTestSetAsync / SendNominaSync) y transmite o valida respuesta DIAN
   */
  async transmitirDianPeriodo(
    empresaId: string,
    periodoId: string,
    dto: TransmitirNominaDianDto,
    usuario?: any,
  ) {
    const consolidado = await this.consolidarDianMensual(empresaId, periodoId, dto.private_key_pem);
    const param = await this.obtenerParametros(empresaId, consolidado.anio);
    const ambiente = param.dian_ambiente || '2';

    const soap = construirSobreSoapDian({
      zipBase64: consolidado.zip_base64,
      nombreZip: consolidado.nombre_zip,
      ambiente,
      testsetId: param.dian_testset_id,
    });

    const esReal = dto.modo_transmision === 'DIAN_REAL';
    let trackId = `HAB-${consolidado.anio}${String(consolidado.mes).padStart(2, '0')}-${Date.now().toString(36).toUpperCase()}`;
    let estadoFinal = 'VALIDADO_LOCAL_PRUEBAS';
    let appResponse = `<ApplicationResponse><Status>Simulacion Habilitacion PACYOLO (${soap.accion}) - Configure certificado .p12 y TestSetId para transmisión productiva DIAN</Status></ApplicationResponse>`;
    let respuestaHttpStatus: number | null = null;

    if (esReal) {
      if (!param.dian_software_id || (ambiente === '2' && !param.dian_testset_id)) {
        throw new BadRequestException(
          'Para transmisión DIAN_REAL debe configurar SoftwareID y TestSetId (en pruebas) dentro de Parámetros de Nómina.',
        );
      }
      try {
        const resp = await fetch(soap.endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/soap+xml;charset=UTF-8' },
          body: soap.soapEnvelope,
          signal: AbortSignal.timeout(15000),
        });
        respuestaHttpStatus = resp.status;
        appResponse = await resp.text();
        const matchZipKey = appResponse.match(/<[^>]*ZipKey[^>]*>([^<]+)</i);
        const matchTrack = appResponse.match(/<[^>]*TrackId[^>]*>([^<]+)</i);
        trackId = matchZipKey?.[1] || matchTrack?.[1] || trackId;
        estadoFinal = resp.ok ? 'TRANSMITIDO_DIAN' : 'RECHAZADO_DIAN';
      } catch (err: any) {
        estadoFinal = 'ERROR_CONEXION_DIAN';
        appResponse = `<ApplicationResponse><Error>${err?.message || 'Error de red/WS-Security al conectar con WebService DIAN'}</Error></ApplicationResponse>`;
      }
    }

    const periodo = await this.periodoRepo.findOne({
      where: { id: periodoId, empresa_id: empresaId },
      relations: { detalles: true },
    });
    if (periodo) {
      for (const det of periodo.detalles || []) {
        det.dian_track_id = trackId;
        det.dian_application_response = appResponse;
        det.dian_enviado_at = new Date();
        det.estado_dian = estadoFinal;
        await this.detalleRepo.save(det);
      }
    }

    await this.auditoriaService.registrarLog({
      empresa_id: empresaId,
      usuario_id: usuario?.id || usuario?.sub || null,
      usuario_email: usuario?.email || 'sistema@pacyolo.com',
      metodo_http: 'POST',
      ruta: `/api/v1/nomina/periodos/${periodoId}/transmitir-dian`,
      accion: 'TRANSMITIR_NOMINA_DIAN',
      modulo: 'NOMINA',
      entidad_id: periodoId,
      datos_nuevos: {
        modo: dto.modo_transmision || 'SIMULADO',
        soap_accion: soap.accion,
        track_id: trackId,
        estado_final: estadoFinal,
      },
    });

    return {
      modo: dto.modo_transmision || 'SIMULADO',
      ambiente,
      soap_accion: soap.accion,
      soap_endpoint: soap.endpoint,
      respuesta_http_status: respuestaHttpStatus,
      track_id: trackId,
      estado_dian: estadoFinal,
      nombre_zip: consolidado.nombre_zip,
      zip_base64: consolidado.zip_base64,
      empleados_consolidados: consolidado.empleados_consolidados,
      application_response: appResponse,
    };
  }

  /**
   * Previsualización de liquidación definitiva de contrato laboral (360 días comercial, corte Jan 1 / semestre e indemnización Art. 64 CST)
   */
  async previsualizarDefinitivaContrato(contratoId: string, dto: LiquidarDefinitivaContratoDto) {
    const contrato = await this.contratoRepo.findOne({
      where: { id: contratoId, empresa_id: dto.empresa_id },
      relations: { empleado: true },
    });
    if (!contrato) {
      throw new NotFoundException(`Contrato ${contratoId} no encontrado.`);
    }

    const ingresoIso = formatIsoDate(contrato.fecha_ingreso);
    const retiroIso = formatIsoDate(dto.fecha_retiro);
    if (retiroIso < ingresoIso) {
      throw new BadRequestException('La fecha de retiro no puede ser anterior a la fecha de ingreso.');
    }

    const [param, tipoConfig] = await Promise.all([
      this.obtenerParametros(dto.empresa_id, new Date(retiroIso).getFullYear()),
      this.resolverTipoContratoConfig(dto.empresa_id, contrato.tipo_contrato, contrato.tipo_contrato_config_id),
    ]);

    const calculo = calcularLiquidacionDefinitivaExacta({
      contrato,
      tipoContratoConfig: tipoConfig,
      smmlv: Number(param.smmlv),
      auxilioTransporte: Number(param.auxilio_transporte),
      fechaRetiro: retiroIso,
      causalRetiro: dto.causal_retiro || 'RENUNCIA_VOLUNTARIA',
      promedioVariable: dto.promedio_variable,
      diasSalarioPendiente: dto.dias_salario_pendiente,
      otrasDeducciones: dto.otras_deducciones,
      indemnizacionManual: dto.indemnizacion,
    });

    return {
      contrato: {
        id: contrato.id,
        codigo_contrato: contrato.codigo_contrato,
        tipo_contrato: contrato.tipo_contrato,
        cargo: contrato.cargo,
        salario_basico: Number(contrato.salario_basico),
        fecha_ingreso: ingresoIso,
        fecha_fin_contrato: contrato.fecha_fin_contrato ? formatIsoDate(contrato.fecha_fin_contrato) : null,
        dias_vacaciones_disfrutados: Number(contrato.dias_vacaciones_disfrutados || 0),
        empleado_nombre: contrato.empleado?.nombre_completo || 'Empleado',
        empleado_identificacion: contrato.empleado?.numero_identificacion || '',
      },
      resumen: calculo,
    };
  }

  /**
   * Liquidación definitiva de contrato laboral (Cesantías, Intereses, Prima, Vacaciones, Salario Pendiente e Indemnización)
   */
  async liquidarDefinitivaContrato(
    contratoId: string,
    dto: LiquidarDefinitivaContratoDto,
    usuario?: any,
  ) {
    const contrato = await this.contratoRepo.findOne({
      where: { id: contratoId, empresa_id: dto.empresa_id },
      relations: { empleado: true },
    });
    if (!contrato) {
      throw new NotFoundException(`Contrato ${contratoId} no encontrado.`);
    }
    if (contrato.estado === EstadoContratoLaboral.RETIRADO) {
      throw new BadRequestException('El contrato ya se encuentra en estado RETIRADO.');
    }

    const fechaIngresoIso = formatIsoDate(contrato.fecha_ingreso);
    const fechaRetiroIso = formatIsoDate(dto.fecha_retiro);
    if (fechaRetiroIso < fechaIngresoIso) {
      throw new BadRequestException('La fecha de retiro no puede ser anterior a la fecha de ingreso.');
    }

    const fechaRetiro = new Date(dto.fecha_retiro);
    const [param, tipoConfig, empresa] = await Promise.all([
      this.obtenerParametros(dto.empresa_id, fechaRetiro.getFullYear()),
      this.resolverTipoContratoConfig(dto.empresa_id, contrato.tipo_contrato, contrato.tipo_contrato_config_id),
      this.empresaRepo?.findOne ? this.empresaRepo.findOne({ where: { id: dto.empresa_id } }) : Promise.resolve(null),
    ]);

    const calc = calcularLiquidacionDefinitivaExacta({
      contrato,
      tipoContratoConfig: tipoConfig,
      smmlv: Number(param.smmlv),
      auxilioTransporte: Number(param.auxilio_transporte),
      fechaRetiro: fechaRetiroIso,
      causalRetiro: dto.causal_retiro || 'RENUNCIA_VOLUNTARIA',
      promedioVariable: dto.promedio_variable,
      diasSalarioPendiente: dto.dias_salario_pendiente,
      otrasDeducciones: dto.otras_deducciones,
      indemnizacionManual: dto.indemnizacion,
    });

    const ctaProvPasivo = await this.resolverCuenta(
      dto.empresa_id,
      param.cuenta_provisiones_pasivo_id,
      ['261005', '2610'],
      '2610',
      'Provisiones Prestaciones',
    );
    const ctaSueldosGasto = await this.resolverCuenta(
      dto.empresa_id,
      param.cuenta_sueldos_gasto_id,
      ['510506', '5105'],
      '5105',
      'Gasto Indemnización / Nómina',
    );
    const area = String(contrato.area_contable || 'ADMIN').toUpperCase();
    const ctaGastoArea =
      area === 'VENTAS'
        ? await this.resolverCuentaOpcional(dto.empresa_id, param.cuenta_gasto_ventas_id, ['520506', '5205'], '5205', ctaSueldosGasto)
        : area === 'OPERACION'
          ? await this.resolverCuentaOpcional(dto.empresa_id, param.cuenta_costo_operacion_id, ['720506', '7205'], '7205', ctaSueldosGasto)
          : ctaSueldosGasto;
    const ctaSalariosPagar = await this.resolverCuenta(
      dto.empresa_id,
      param.cuenta_salarios_por_pagar_id,
      ['250505', '2505'],
      '2505',
      'Salarios por Pagar',
    );
    const ctaAportesPagar = await this.resolverCuenta(
      dto.empresa_id,
      param.cuenta_aportes_por_pagar_id,
      ['237005', '2370', '2380'],
      '2370',
      'Descuentos y Deducciones por Pagar',
    );

    const prestaciones = calc.total_prestaciones;
    const gastoDirecto = Number((calc.indemnizacion + calc.salario_pendiente).toFixed(2));
    const lineas: any[] = [];
    if (prestaciones > 0) {
      lineas.push({
        cuenta_id: ctaProvPasivo,
        tercero_id: contrato.tercero_id,
        debito: prestaciones,
        credito: 0,
        glosa_detalle: `Liquidación prestaciones sociales ${contrato.codigo_contrato}`,
        documento_referencia: contrato.codigo_contrato,
      });
    }
    if (gastoDirecto > 0) {
      lineas.push({
        cuenta_id: ctaGastoArea,
        tercero_id: contrato.tercero_id,
        debito: gastoDirecto,
        credito: 0,
        glosa_detalle: `Salario pendiente e indemnización retiro ${contrato.codigo_contrato}`,
        documento_referencia: contrato.codigo_contrato,
      });
    }
    if (calc.deducciones > 0) {
      lineas.push({
        cuenta_id: ctaAportesPagar,
        tercero_id: contrato.tercero_id,
        debito: 0,
        credito: calc.deducciones,
        glosa_detalle: `Deducciones en liquidación definitiva ${contrato.codigo_contrato}`,
        documento_referencia: contrato.codigo_contrato,
      });
    }
    lineas.push({
      cuenta_id: ctaSalariosPagar,
      tercero_id: contrato.tercero_id,
      debito: 0,
      credito: calc.total_liquidacion,
      glosa_detalle: `Liquidación definitiva neta por pagar ${contrato.codigo_contrato}`,
      documento_referencia: contrato.codigo_contrato,
    });

    const asiento = await this.asientosService.create({
      empresa_id: dto.empresa_id,
      tipo_comprobante: TipoComprobante.CAU,
      fecha_contable: dto.fecha_retiro,
      glosa_general: `Liquidación Definitiva Contrato ${contrato.codigo_contrato} (${contrato.empleado?.nombre_completo || 'Empleado'})`,
      origen_sistema: 'NOMINA',
      origen_documento_tipo: 'LIQUIDACION_DEFINITIVA',
      origen_documento_id: `LIQDEF-${contrato.id}`,
      created_by: usuario?.id || usuario?.sub,
      lineas,
    });

    const { cune, xml } = generarXmlYCuneNominaDian({
      empresaNit: empresa?.nit || '900000000',
      empresaRazonSocial: empresa?.razon_social || 'EMPRESA',
      numeroDocumento: `LIQDEF-${contrato.codigo_contrato}`,
      fechaGen: fechaRetiroIso,
      empleadoDocumento: contrato.empleado?.numero_identificacion || '0',
      empleadoNombre: contrato.empleado?.nombre_completo || 'EMPLEADO',
      devengadoTotal: calc.total_bruto,
      deducidoTotal: calc.deducciones,
      comprobanteTotal: calc.total_liquidacion,
    });

    contrato.estado = EstadoContratoLaboral.RETIRADO;
    contrato.fecha_retiro = fechaRetiro;
    await this.contratoRepo.save(contrato);

    await this.registrarHistorialContrato({
      empresaId: dto.empresa_id,
      contratoId: contrato.id,
      tipoEvento: 'RETIRO',
      tipoAnterior: contrato.tipo_contrato,
      cargoAnterior: contrato.cargo,
      salarioAnterior: Number(contrato.salario_basico),
      areaAnterior: contrato.area_contable,
      motivo: `${dto.causal_retiro || 'RETIRO'}: ${dto.motivo_retiro || 'Liquidación definitiva de contrato'}`,
      usuarioId: usuario?.id || usuario?.sub || null,
    });

    await this.auditoriaService.registrarLog({
      empresa_id: dto.empresa_id,
      usuario_id: usuario?.id || usuario?.sub || null,
      usuario_email: usuario?.email || 'sistema@pacyolo.com',
      metodo_http: 'POST',
      ruta: `/api/v1/nomina/contratos/${contratoId}/liquidar-definitiva`,
      accion: 'LIQUIDACION_DEFINITIVA_CONTRATO',
      modulo: 'NOMINA',
      entidad_id: contrato.id,
      datos_nuevos: {
        codigo_contrato: contrato.codigo_contrato,
        causal_retiro: dto.causal_retiro || 'RENUNCIA_VOLUNTARIA',
        total_liquidacion: calc.total_liquidacion,
        cune,
        motivo_retiro: dto.motivo_retiro ?? null,
      },
    });

    return {
      contrato,
      asiento,
      cune,
      xml_dian: xml,
      resumen: {
        dias_liquidados: calc.dias_cesantias || calc.dias_totales_contrato,
        ...calc,
      },
    };
  }

  /**
   * Previsualización de Prima de Servicios Semestral prorrateada por días del semestre
   */
  async previsualizarPrimaSemestral(dto: LiquidarPrimaSemestralDto) {
    const [contratos, param, tiposContrato] = await Promise.all([
      this.contratoRepo.find({
        where: { empresa_id: dto.empresa_id, estado: EstadoContratoLaboral.ACTIVO },
        relations: { empleado: true },
        order: { codigo_contrato: 'ASC' },
      }),
      this.obtenerParametros(dto.empresa_id, dto.anio),
      this.obtenerTiposContratoCatalogo(dto.empresa_id),
    ]);
    const tiposMap = new Map(tiposContrato.map((tc) => [tc.codigo.toUpperCase(), tc]));

    const detalle = contratos
      .map((c) => {
        const tc =
          (c.tipo_contrato_config_id
            ? tiposContrato.find((x) => x.id === c.tipo_contrato_config_id)
            : undefined) || tiposMap.get(String(c.tipo_contrato || '').toUpperCase());
        const r = calcularPrimaSemestralContrato({
          contrato: c,
          tipoContratoConfig: tc,
          smmlv: Number(param.smmlv),
          auxilioTransporte: Number(param.auxilio_transporte),
          anio: dto.anio,
          semestre: dto.semestre,
        });
        return {
          contrato_id: c.id,
          codigo_contrato: c.codigo_contrato,
          empleado_nombre: c.empleado?.nombre_completo || 'Empleado',
          tipo_contrato: c.tipo_contrato,
          fecha_ingreso: formatIsoDate(c.fecha_ingreso),
          ...r,
        };
      })
      .filter((x) => x.valor_prima > 0);

    const totalPrima = Number(detalle.reduce((acc, d) => acc + d.valor_prima, 0).toFixed(2));
    return {
      anio: dto.anio,
      semestre: dto.semestre,
      empleados_elegibles: detalle.length,
      total_prima: totalPrima,
      detalle,
    };
  }

  /**
   * Liquidación y causación de Prima de Servicios Semestral (Junio / Diciembre) prorrateada según ingreso
   */
  async liquidarPrimaSemestral(dto: LiquidarPrimaSemestralDto, usuario?: any) {
    const preview = await this.previsualizarPrimaSemestral(dto);
    if (preview.empleados_elegibles === 0) {
      throw new BadRequestException('No hay contratos activos elegibles para prima semestral.');
    }

    const param = await this.obtenerParametros(dto.empresa_id, dto.anio);
    const totalPrima = preview.total_prima;

    const ctaProvPasivo = await this.resolverCuenta(
      dto.empresa_id,
      param.cuenta_provisiones_pasivo_id,
      ['261005', '2610'],
      '2610',
      'Provisiones Prestaciones',
    );
    const ctaSalariosPagar = await this.resolverCuenta(
      dto.empresa_id,
      param.cuenta_salarios_por_pagar_id,
      ['250505', '2505'],
      '2505',
      'Salarios por Pagar',
    );

    const refPrima = `PRIMA-${dto.anio}-S${dto.semestre}`;
    const asiento = await this.asientosService.create({
      empresa_id: dto.empresa_id,
      tipo_comprobante: TipoComprobante.CAU,
      fecha_contable: dto.fecha_causacion,
      glosa_general: `Causación Prima de Servicios Semestre ${dto.semestre}/${dto.anio} (${preview.empleados_elegibles} empleados)`,
      origen_sistema: 'NOMINA',
      origen_documento_tipo: 'PRIMA_SEMESTRAL',
      origen_documento_id: `${dto.empresa_id}-${refPrima}`,
      created_by: usuario?.id || usuario?.sub,
      lineas: [
        {
          cuenta_id: ctaProvPasivo,
          debito: totalPrima,
          credito: 0,
          glosa_detalle: `Aplicación provisión prima ${refPrima}`,
          documento_referencia: refPrima,
        },
        {
          cuenta_id: ctaSalariosPagar,
          debito: 0,
          credito: totalPrima,
          glosa_detalle: `Prima semestral por pagar ${refPrima}`,
          documento_referencia: refPrima,
        },
      ],
    });

    return {
      empleados_procesados: preview.empleados_elegibles,
      total_prima: totalPrima,
      detalle: preview.detalle,
      asiento,
    };
  }

  /**
   * Envío masivo por correo electrónico de desprendibles / comprobantes de pago de nómina del período
   */
  async enviarDesprendiblesPeriodo(
    empresaId: string,
    periodoId: string,
    dto?: EnviarDesprendiblesMasivoDto,
    usuario?: any,
  ) {
    const periodo = await this.periodoRepo.findOne({
      where: { id: periodoId, empresa_id: empresaId },
      relations: {
        detalles: {
          contrato: {
            empleado: true,
          },
        },
      },
    });
    if (!periodo) throw new NotFoundException('Período de nómina no encontrado.');
    const empresa = await this.empresaRepo.findOne({ where: { id: empresaId } });
    if (!empresa) throw new NotFoundException('Empresa no encontrada.');

    const periodoEtiqueta = `${periodo.anio}-${String(periodo.mes).padStart(2, '0')} (${periodo.frecuencia} #${periodo.numero_periodo})`;
    const filtroIds = dto?.detalle_ids && dto.detalle_ids.length > 0 ? new Set(dto.detalle_ids) : null;
    const detalles = (periodo.detalles || []).filter((d) => !filtroIds || filtroIds.has(d.id));

    const resultados: Array<{
      detalle_id: string;
      empleado: string;
      email: string | null;
      neto_pagar: number;
      estado: 'SMTP' | 'SIMULADO_SIN_SMTP' | 'SIN_EMAIL' | 'ERROR';
      detalle: string;
    }> = [];

    for (const det of detalles) {
      const emp = det.contrato?.empleado;
      const nombreEmp = emp?.nombre_completo || 'Empleado';
      const email = emp?.email || null;
      const neto = Number(det.neto_pagar || 0);

      if (!email || !email.includes('@')) {
        resultados.push({
          detalle_id: det.id,
          empleado: nombreEmp,
          email,
          neto_pagar: neto,
          estado: 'SIN_EMAIL',
          detalle: 'Empleado sin correo electrónico registrado en su ficha de tercero.',
        });
        continue;
      }

      const asunto = `Desprendible de Nómina (${periodoEtiqueta}) — ${empresa.razon_social}`;
      const texto = `Desprendible de Pago ${periodoEtiqueta}: Devengado $${Number(det.total_devengado || 0).toLocaleString('es-CO')} | Deducciones $${Number(det.total_deducido || 0).toLocaleString('es-CO')} | Neto a Pagar $${neto.toLocaleString('es-CO')}.`;
      const html = `<div style="font-family:Arial,sans-serif;max-width:620px;margin:0 auto;border:1px solid #cbd5e1;border-radius:10px;padding:24px;color:#0f172a;">
        <h2 style="margin:0 0 6px;color:#1e3a8a;">${empresa.razon_social} (NIT ${empresa.nit})</h2>
        <p style="margin:0 0 14px;font-size:13px;color:#475569;">Comprobante Individual de Pago de Nómina — ${periodoEtiqueta} (${periodo.fecha_inicio} al ${periodo.fecha_fin})</p>
        <p style="font-size:13px;"><strong>Trabajador:</strong> ${nombreEmp} | <strong>Doc:</strong> ${emp?.numero_identificacion || ''} | <strong>Cargo:</strong> ${det.contrato?.cargo || 'N/A'}</p>
        <table style="width:100%;border-collapse:collapse;font-size:13px;margin-top:12px;">
          <tr><td style="padding:6px;border-bottom:1px solid #e2e8f0;">Salario Base Período (${det.dias_trabajados} días)</td><td style="padding:6px;border-bottom:1px solid #e2e8f0;text-align:right;">$${Number(det.sueldo_basico_periodo || 0).toLocaleString('es-CO')}</td></tr>
          <tr><td style="padding:6px;border-bottom:1px solid #e2e8f0;">Auxilio de Transporte</td><td style="padding:6px;border-bottom:1px solid #e2e8f0;text-align:right;">$${Number(det.auxilio_transporte_periodo || 0).toLocaleString('es-CO')}</td></tr>
          <tr><td style="padding:6px;border-bottom:1px solid #e2e8f0;">Total Devengado</td><td style="padding:6px;border-bottom:1px solid #e2e8f0;text-align:right;font-weight:bold;color:#047857;">$${Number(det.total_devengado || 0).toLocaleString('es-CO')}</td></tr>
          <tr><td style="padding:6px;border-bottom:1px solid #e2e8f0;">Salud (4%) + Pensión (4%) + FSP</td><td style="padding:6px;border-bottom:1px solid #e2e8f0;text-align:right;">-$${(Number(det.deduccion_salud || 0) + Number(det.deduccion_pension || 0) + Number(det.deduccion_fsp || 0)).toLocaleString('es-CO')}</td></tr>
          <tr><td style="padding:6px;border-bottom:1px solid #e2e8f0;">Total Deducciones</td><td style="padding:6px;border-bottom:1px solid #e2e8f0;text-align:right;font-weight:bold;color:#b91c1c;">-$${Number(det.total_deducido || 0).toLocaleString('es-CO')}</td></tr>
          <tr><td style="padding:10px;background:#f1f5f9;font-weight:bold;">NETO PAGADO</td><td style="padding:10px;background:#f1f5f9;text-align:right;font-weight:bold;font-size:15px;color:#1d4ed8;">$${neto.toLocaleString('es-CO')}</td></tr>
        </table>
        <p style="margin-top:14px;font-size:11px;color:#64748b;">Estado período: ${periodo.estado}. Generado automáticamente por PACYOLO ERP.</p>
      </div>`;

      const envio = this.mailService
        ? await this.mailService.enviarCorreoCorporativo({
            emailDestino: email,
            asunto,
            textoPlano: texto,
            html,
            nombreRemitente: empresa.razon_social,
          })
        : { enviado: false, modo: 'SIMULADO_SIN_SMTP' as const, detalle: 'MailService no inyectado' };

      resultados.push({
        detalle_id: det.id,
        empleado: nombreEmp,
        email,
        neto_pagar: neto,
        estado: envio.modo,
        detalle: envio.detalle,
      });
    }

    await this.auditoriaService.registrarLog({
      empresa_id: empresaId,
      usuario_id: usuario?.id || usuario?.sub || null,
      usuario_email: usuario?.email || 'sistema@pacyolo.com',
      metodo_http: 'POST',
      ruta: `/api/v1/nomina/periodos/${periodoId}/enviar-desprendibles`,
      accion: 'ENVIO_MASIVO_DESPRENDIBLES_NOMINA',
      modulo: 'NOMINA',
      entidad_id: periodoId,
      datos_nuevos: { periodo: periodoEtiqueta, total_destinatarios: resultados.length },
    });

    return {
      periodo_id: periodo.id,
      periodo_nombre: periodoEtiqueta,
      smtp_configurado: this.mailService?.smtpConfigurado() ?? false,
      total_procesados: resultados.length,
      enviados_smtp: resultados.filter((r) => r.estado === 'SMTP').length,
      simulados_sin_smtp: resultados.filter((r) => r.estado === 'SIMULADO_SIN_SMTP').length,
      sin_email: resultados.filter((r) => r.estado === 'SIN_EMAIL').length,
      errores: resultados.filter((r) => r.estado === 'ERROR').length,
      detalle: resultados,
    };
  }
}
