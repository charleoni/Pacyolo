import { Injectable, BadRequestException, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between } from 'typeorm';
import { PeriodoContable, EstadoPeriodo } from './entities/periodo-contable.entity.js';
import { CierreEjercicio, EstadoCierreEjercicio } from './entities/cierre-ejercicio.entity.js';
import { CambiarEstadoPeriodoDto } from './dto/periodo-contable.dto.js';
import { AuditoriaService } from '../auditoria/auditoria.service.js';
import { Asiento, EstadoAsiento } from '../asientos/entities/asiento.entity.js';
import {
  BorradorIntegracion,
  EstadoBorradorIntegracion,
} from '../integracion/entities/borrador-integracion.entity.js';
import { ActivoFijo, EstadoActivoFijo } from '../activos-fijos/entities/activo-fijo.entity.js';
import { DepreciacionActivo } from '../activos-fijos/entities/depreciacion-movimiento.entity.js';
import { CuentaBancaria } from '../tesoreria/entities/cuenta-bancaria.entity.js';
import {
  ConciliacionBancaria,
  EstadoConciliacion,
} from '../tesoreria/entities/conciliacion-bancaria.entity.js';

export interface PreCierreMensualResult {
  empresa_id: string;
  anio: number;
  mes: number;
  estado_actual: EstadoPeriodo;
  puede_cerrar: boolean;
  alertas: string[];
  advertencias: string[];
  checklist: {
    comprobantes_contabilizados: number;
    total_debitos: number;
    total_creditos: number;
    descuadre_total: number;
    asientos_en_borrador: number;
    borradores_integracion_pendientes: number;
    activos_elegibles_depreciacion: number;
    activos_pendientes_depreciacion: number;
    depreciacion_nic16_al_dia: boolean;
    bancos_activos: number;
    bancos_sin_conciliar: number;
    conciliacion_bancaria_al_dia: boolean;
    ajuste_nic21_realizado: boolean;
    bancos_moneda_extranjera: number;
    meses_anteriores_abiertos: number[];
    orden_secuencial_ok: boolean;
    cierre_anual_ejecutado: boolean;
  };
  resumen_resultados_mes: {
    ingresos: number;
    gastos_costos: number;
    resultado_neto: number;
  };
}

export interface PeriodoResumenItem {
  id: string | null;
  empresa_id: string;
  anio: number;
  mes: number;
  estado: EstadoPeriodo;
  cerrado_por?: string | null;
  cerrado_at?: Date | null;
  motivo_cierre_reapertura?: string | null;
}

@Injectable()
export class PeriodosService {
  constructor(
    @InjectRepository(PeriodoContable)
    private readonly periodoRepo: Repository<PeriodoContable>,
    @InjectRepository(Asiento)
    private readonly asientoRepo: Repository<Asiento>,
    @InjectRepository(BorradorIntegracion)
    private readonly borradorRepo: Repository<BorradorIntegracion>,
    private readonly auditoriaService: AuditoriaService,
    @Optional()
    @InjectRepository(CierreEjercicio)
    private readonly cierreRepo?: Repository<CierreEjercicio>,
    @Optional()
    @InjectRepository(ActivoFijo)
    private readonly activoFijoRepo?: Repository<ActivoFijo>,
    @Optional()
    @InjectRepository(DepreciacionActivo)
    private readonly depreciacionRepo?: Repository<DepreciacionActivo>,
    @Optional()
    @InjectRepository(CuentaBancaria)
    private readonly cuentaBancariaRepo?: Repository<CuentaBancaria>,
    @Optional()
    @InjectRepository(ConciliacionBancaria)
    private readonly conciliacionRepo?: Repository<ConciliacionBancaria>,
  ) {}

  private async tieneCierreAnualEjecutado(empresaId: string, anio: number): Promise<boolean> {
    if (!this.cierreRepo) return false;
    const cierre = await this.cierreRepo.findOne({
      where: {
        empresa_id: empresaId,
        anio,
        estado: EstadoCierreEjercicio.EJECUTADO,
      },
    });
    return !!cierre;
  }

  private formatearFechaIso(fecha: string | Date): string {
    return fecha instanceof Date ? fecha.toISOString().split('T')[0] : String(fecha).split('T')[0];
  }

  /**
   * Lista los 12 períodos de un año fiscal para la empresa, asumiendo ABIERTO si aún no tiene registro.
   */
  async listarPeriodos(empresaId: string, anio: number): Promise<PeriodoResumenItem[]> {
    const existentes = await this.periodoRepo.find({
      where: { empresa_id: empresaId, anio },
      order: { mes: 'ASC' },
    });

    const mapa = new Map<number, PeriodoContable>();
    for (const p of existentes) {
      mapa.set(p.mes, p);
    }

    const resultado: PeriodoResumenItem[] = [];
    for (let mes = 1; mes <= 12; mes++) {
      const reg = mapa.get(mes);
      resultado.push({
        id: reg?.id ?? null,
        empresa_id: empresaId,
        anio,
        mes,
        estado: reg?.estado ?? EstadoPeriodo.ABIERTO,
        cerrado_por: reg?.cerrado_por ?? null,
        cerrado_at: reg?.cerrado_at ?? null,
        motivo_cierre_reapertura: reg?.motivo_cierre_reapertura ?? null,
      });
    }

    return resultado;
  }

  /**
   * Cambia el estado de un período contable (ABIERTO, CERRADO_MENSUAL, BLOQUEADO_AUDITORIA)
   */
  async cambiarEstadoPeriodo(
    dto: CambiarEstadoPeriodoDto,
    usuario?: any,
  ): Promise<PeriodoContable> {
    let periodo = await this.periodoRepo.findOne({
      where: { empresa_id: dto.empresa_id, anio: dto.anio, mes: dto.mes },
    });

    const estadoAnterior = periodo?.estado ?? EstadoPeriodo.ABIERTO;
    const cierreAnualEjecutado = await this.tieneCierreAnualEjecutado(dto.empresa_id, dto.anio);

    // Protección de ejercicio fiscal cerrado: impedir reapertura o degradación si ya hubo Cierre Anual (CIE)
    const estaReabriendoODegradando =
      (estadoAnterior !== EstadoPeriodo.ABIERTO && dto.estado === EstadoPeriodo.ABIERTO) ||
      (estadoAnterior === EstadoPeriodo.BLOQUEADO_AUDITORIA && dto.estado !== EstadoPeriodo.BLOQUEADO_AUDITORIA);

    if (estaReabriendoODegradando && cierreAnualEjecutado) {
      throw new BadRequestException(
        `Operación bloqueada: El año fiscal ${dto.anio} ya tiene un Cierre Anual NIIF (CIE) ejecutado y es inmutable.`,
      );
    }

    if (estaReabriendoODegradando) {
      const longitudMinima = estadoAnterior === EstadoPeriodo.BLOQUEADO_AUDITORIA ? 15 : 8;
      if (!dto.motivo || dto.motivo.trim().length < longitudMinima) {
        throw new BadRequestException(
          `Debe registrar una justificación auditada de al menos ${longitudMinima} caracteres para modificar un período en estado [${estadoAnterior}].`,
        );
      }
    }

    if (dto.estado === EstadoPeriodo.BLOQUEADO_AUDITORIA && estadoAnterior === EstadoPeriodo.ABIERTO) {
      const preCierre = await this.preCierreMensual(dto.empresa_id, dto.anio, dto.mes);
      if (!preCierre.puede_cerrar) {
        throw new BadRequestException(
          `No se puede sellar por auditoría un período abierto con bloqueos pendientes: ${preCierre.alertas.join(' | ')}`,
        );
      }
    }

    if (!periodo) {
      periodo = this.periodoRepo.create({
        empresa_id: dto.empresa_id,
        anio: dto.anio,
        mes: dto.mes,
        estado: dto.estado,
      });
    } else {
      periodo.estado = dto.estado;
    }

    if (dto.estado === EstadoPeriodo.ABIERTO) {
      periodo.cerrado_por = null;
      periodo.cerrado_at = null;
    } else {
      periodo.cerrado_por = usuario?.id || usuario?.sub || null;
      periodo.cerrado_at = new Date();
    }

    if (dto.motivo !== undefined) {
      periodo.motivo_cierre_reapertura = dto.motivo.trim();
    }

    const guardado = await this.periodoRepo.save(periodo);

    await this.auditoriaService.registrarLog({
      empresa_id: dto.empresa_id,
      usuario_id: usuario?.id || usuario?.sub || null,
      usuario_email: usuario?.email || 'sistema@pacyolo.com',
      metodo_http: 'POST',
      ruta: '/api/v1/periodos/estado',
      accion: 'CAMBIO_ESTADO_PERIODO',
      modulo: 'CIERRES',
      entidad_id: guardado.id,
      datos_anteriores: { anio: dto.anio, mes: dto.mes, estado: estadoAnterior },
      datos_nuevos: {
        anio: dto.anio,
        mes: dto.mes,
        estado: guardado.estado,
        motivo: guardado.motivo_cierre_reapertura ?? null,
      },
    });

    return guardado;
  }

  /**
   * Verifica que el período correspondiente a fechaContable se encuentre ABIERTO.
   */
  async validarPeriodoAbierto(
    empresaId: string,
    fechaContable: string | Date,
    permitirCierreAnual = false,
  ): Promise<void> {
    const fechaStr = this.formatearFechaIso(fechaContable);

    const partes = fechaStr.split('-');
    if (partes.length < 2) return;

    const anio = Number(partes[0]);
    const mes = Number(partes[1]);
    if (!Number.isInteger(anio) || !Number.isInteger(mes)) return;

    const cierreAnual = await this.tieneCierreAnualEjecutado(empresaId, anio);
    if (cierreAnual && !permitirCierreAnual) {
      throw new BadRequestException(
        `Operación bloqueada: El año fiscal ${anio} ya cuenta con Cierre Anual NIIF ejecutado. No se permiten nuevos asientos ni anulaciones en ese ejercicio.`,
      );
    }

    const periodo = await this.periodoRepo.findOne({
      where: { empresa_id: empresaId, anio, mes },
    });

    if (periodo && periodo.estado !== EstadoPeriodo.ABIERTO) {
      const puedeRegistrarCie =
        permitirCierreAnual && periodo.estado === EstadoPeriodo.CERRADO_MENSUAL;
      if (!puedeRegistrarCie) {
        throw new BadRequestException(
          `Operación bloqueada: El período contable ${anio}-${String(mes).padStart(2, '0')} se encuentra en estado [${periodo.estado}]. No se permiten nuevos asientos ni anulaciones en períodos cerrados.`,
        );
      }
    }
  }

  private async evaluarDepreciacionMensual(
    empresaId: string,
    anio: number,
    mes: number,
    fechaFin: string,
  ): Promise<{ elegibles: number; pendientes: number }> {
    if (!this.activoFijoRepo || !this.depreciacionRepo) {
      return { elegibles: 0, pendientes: 0 };
    }

    const activos = await this.activoFijoRepo.find({
      where: { empresa_id: empresaId, estado: EstadoActivoFijo.ACTIVO },
    });

    const elegibles = activos.filter((a) => {
      const inicioStr = this.formatearFechaIso(a.fecha_inicio_depreciacion);
      const remanente = Number(a.valor_en_libros) - Number(a.valor_salvamento);
      return inicioStr <= fechaFin && remanente > 0.01;
    });

    if (elegibles.length === 0) {
      return { elegibles: 0, pendientes: 0 };
    }

    const depsMes = await this.depreciacionRepo.find({
      where: { empresa_id: empresaId, anio, mes },
    });
    const yaDepreciados = new Set(depsMes.map((d) => d.activo_fijo_id));
    const pendientes = elegibles.filter((a) => !yaDepreciados.has(a.id)).length;

    return { elegibles: elegibles.length, pendientes };
  }

  private async evaluarConciliacionYMoneda(
    empresaId: string,
    anio: number,
    mes: number,
  ): Promise<{ bancosActivos: number; bancosSinConciliar: number; bancosMonedaExtranjera: number }> {
    if (!this.cuentaBancariaRepo || !this.conciliacionRepo) {
      return { bancosActivos: 0, bancosSinConciliar: 0, bancosMonedaExtranjera: 0 };
    }

    const bancos = await this.cuentaBancariaRepo.find({
      where: { empresa_id: empresaId, activa: true },
    });

    if (bancos.length === 0) {
      return { bancosActivos: 0, bancosSinConciliar: 0, bancosMonedaExtranjera: 0 };
    }

    const conciliaciones = await this.conciliacionRepo.find({
      where: {
        empresa_id: empresaId,
        periodo_anio: anio,
        periodo_mes: mes,
        estado: EstadoConciliacion.APROBADA,
      },
    });

    const conciliadasIds = new Set(conciliaciones.map((c) => c.cuenta_bancaria_id));
    const bancosSinConciliar = bancos.filter((b) => !conciliadasIds.has(b.id)).length;
    const bancosMonedaExtranjera = bancos.filter(
      (b) => !!b.moneda && b.moneda.toUpperCase() !== 'COP',
    ).length;

    return {
      bancosActivos: bancos.length,
      bancosSinConciliar,
      bancosMonedaExtranjera,
    };
  }

  private async evaluarOrdenCronologico(
    empresaId: string,
    anio: number,
    mes: number,
  ): Promise<number[]> {
    if (mes <= 1) return [];

    const ultimoDiaMesAnterior = new Date(anio, mes - 1, 0).getDate();
    const fechaInicioAnio = `${anio}-01-01`;
    const fechaFinMesAnterior = `${anio}-${String(mes - 1).padStart(2, '0')}-${String(ultimoDiaMesAnterior).padStart(2, '0')}`;

    const [asientosPrevios, periodosAnio] = await Promise.all([
      this.asientoRepo.find({
        where: {
          empresa_id: empresaId,
          estado: EstadoAsiento.CONTABILIZADO,
          fecha_contable: Between(new Date(fechaInicioAnio), new Date(fechaFinMesAnterior)),
        },
        select: {
          id: true,
          fecha_contable: true,
          origen_documento_tipo: true,
        },
      }),
      this.periodoRepo.find({
        where: { empresa_id: empresaId, anio },
      }),
    ]);

    const estadosPorMes = new Map<number, EstadoPeriodo>();
    for (const p of periodosAnio) {
      estadosPorMes.set(p.mes, p.estado);
    }

    const mesesConMovimiento = new Set<number>();
    for (const a of asientosPrevios) {
      if (a.origen_documento_tipo === 'REVERSION_NIIF' || !a.fecha_contable) continue;
      const partes = this.formatearFechaIso(a.fecha_contable).split('-');
      if (partes.length < 2) continue;
      const anioAsiento = Number(partes[0]);
      const mesAsiento = Number(partes[1]);
      if (anioAsiento === anio && mesAsiento >= 1 && mesAsiento < mes) {
        mesesConMovimiento.add(mesAsiento);
      }
    }

    const abiertos: number[] = [];
    for (const m of Array.from(mesesConMovimiento).sort((a, b) => a - b)) {
      const st = estadosPorMes.get(m) ?? EstadoPeriodo.ABIERTO;
      if (st === EstadoPeriodo.ABIERTO) {
        abiertos.push(m);
      }
    }

    return abiertos;
  }

  /**
   * Ejecuta el checklist integral de pre-cierre mensual antes de sellar el candado CERRADO_MENSUAL.
   */
  async preCierreMensual(
    empresaId: string,
    anio: number,
    mes: number,
  ): Promise<PreCierreMensualResult> {
    const periodo = await this.periodoRepo.findOne({
      where: { empresa_id: empresaId, anio, mes },
    });
    const estadoActual = periodo?.estado ?? EstadoPeriodo.ABIERTO;

    const ultimoDia = new Date(anio, mes, 0).getDate();
    const mesStr = String(mes).padStart(2, '0');
    const fechaInicio = `${anio}-${mesStr}-01`;
    const fechaFin = `${anio}-${mesStr}-${String(ultimoDia).padStart(2, '0')}`;

    const [
      asientosMes,
      borradoresPendientes,
      depreciacionStatus,
      bancosStatus,
      mesesAnterioresAbiertos,
      cierreAnualEjecutado,
    ] = await Promise.all([
      this.asientoRepo.find({
        where: {
          empresa_id: empresaId,
          fecha_contable: Between(new Date(fechaInicio), new Date(fechaFin)),
        },
        relations: { lineas: { cuenta: true } },
      }),
      this.borradorRepo.count({
        where: {
          empresa_id: empresaId,
          estado: EstadoBorradorIntegracion.PENDIENTE_REVISION,
        },
      }),
      this.evaluarDepreciacionMensual(empresaId, anio, mes, fechaFin),
      this.evaluarConciliacionYMoneda(empresaId, anio, mes),
      this.evaluarOrdenCronologico(empresaId, anio, mes),
      this.tieneCierreAnualEjecutado(empresaId, anio),
    ]);

    const contabilizados = asientosMes.filter(
      (a) => a.estado === EstadoAsiento.CONTABILIZADO && a.origen_documento_tipo !== 'REVERSION_NIIF',
    );
    const enBorrador = asientosMes.filter(
      (a) =>
        a.estado === EstadoAsiento.BORRADOR || a.estado === EstadoAsiento.REVISION_INTEGRACION,
    );

    const totalDebitos = Number(
      contabilizados.reduce((acc, a) => acc + Number(a.total_debito || 0), 0).toFixed(2),
    );
    const totalCreditos = Number(
      contabilizados.reduce((acc, a) => acc + Number(a.total_credito || 0), 0).toFixed(2),
    );
    const descuadreTotal = Number(Math.abs(totalDebitos - totalCreditos).toFixed(2));

    const ajusteNic21Realizado = asientosMes.some(
      (a) =>
        a.estado === EstadoAsiento.CONTABILIZADO &&
        a.origen_documento_tipo === 'AJUSTE_NIC21',
    );

    let ingresos = 0;
    let gastosCostos = 0;
    for (const asiento of contabilizados) {
      for (const l of asiento.lineas || []) {
        const codigo = l.cuenta?.codigo || '';
        if (codigo.startsWith('4')) {
          ingresos += Number(l.credito || 0) - Number(l.debito || 0);
        } else if (codigo.startsWith('5') || codigo.startsWith('6') || codigo.startsWith('7')) {
          gastosCostos += Number(l.debito || 0) - Number(l.credito || 0);
        }
      }
    }

    const alertas: string[] = [];
    const advertencias: string[] = [];

    if (descuadreTotal > 0.01) {
      alertas.push(
        `Existe un descuadre acumulado de $${descuadreTotal.toLocaleString()} en los comprobantes del mes.`,
      );
    }
    if (enBorrador.length > 0) {
      alertas.push(
        `Hay ${enBorrador.length} comprobante(s) en estado BORRADOR/REVISIÓN dentro del mes.`,
      );
    }
    if (borradoresPendientes > 0) {
      alertas.push(
        `Existen ${borradoresPendientes} borrador(es) de integración externa pendientes de aprobación.`,
      );
    }
    if (depreciacionStatus.pendientes > 0) {
      alertas.push(
        `Pendiente depreciación mensual NIC 16: faltan ${depreciacionStatus.pendientes} de ${depreciacionStatus.elegibles} activo(s) fijo(s) por depreciar en ${anio}-${mesStr}.`,
      );
    }
    if (mesesAnterioresAbiertos.length > 0) {
      alertas.push(
        `Orden cronológico: hay mes(es) previo(s) con movimientos aún en estado ABIERTO (${mesesAnterioresAbiertos.map((m) => String(m).padStart(2, '0')).join(', ')}/${anio}). Ciérrelos en secuencia.`,
      );
    }

    if (bancosStatus.bancosSinConciliar > 0) {
      advertencias.push(
        `Conciliación bancaria NIC 7: ${bancosStatus.bancosSinConciliar} de ${bancosStatus.bancosActivos} cuenta(s) bancaria(s) activa(s) no tiene(n) conciliación APROBADA en ${anio}-${mesStr}.`,
      );
    }
    if (bancosStatus.bancosMonedaExtranjera > 0 && !ajusteNic21Realizado) {
      advertencias.push(
        `NIC 21: existen ${bancosStatus.bancosMonedaExtranjera} cuenta(s) en moneda extranjera y aún no se ha contabilizado el ajuste de Diferencia en Cambio del mes.`,
      );
    }

    const puedeCerrar =
      descuadreTotal <= 0.01 &&
      enBorrador.length === 0 &&
      borradoresPendientes === 0 &&
      depreciacionStatus.pendientes === 0 &&
      mesesAnterioresAbiertos.length === 0;

    return {
      empresa_id: empresaId,
      anio,
      mes,
      estado_actual: estadoActual,
      puede_cerrar: puedeCerrar,
      alertas,
      advertencias,
      checklist: {
        comprobantes_contabilizados: contabilizados.length,
        total_debitos: totalDebitos,
        total_creditos: totalCreditos,
        descuadre_total: descuadreTotal,
        asientos_en_borrador: enBorrador.length,
        borradores_integracion_pendientes: borradoresPendientes,
        activos_elegibles_depreciacion: depreciacionStatus.elegibles,
        activos_pendientes_depreciacion: depreciacionStatus.pendientes,
        depreciacion_nic16_al_dia: depreciacionStatus.pendientes === 0,
        bancos_activos: bancosStatus.bancosActivos,
        bancos_sin_conciliar: bancosStatus.bancosSinConciliar,
        conciliacion_bancaria_al_dia: bancosStatus.bancosSinConciliar === 0,
        ajuste_nic21_realizado: ajusteNic21Realizado,
        bancos_moneda_extranjera: bancosStatus.bancosMonedaExtranjera,
        meses_anteriores_abiertos: mesesAnterioresAbiertos,
        orden_secuencial_ok: mesesAnterioresAbiertos.length === 0,
        cierre_anual_ejecutado: cierreAnualEjecutado,
      },
      resumen_resultados_mes: {
        ingresos: Number(ingresos.toFixed(2)),
        gastos_costos: Number(gastosCostos.toFixed(2)),
        resultado_neto: Number((ingresos - gastosCostos).toFixed(2)),
      },
    };
  }

  /**
   * Valida el checklist de pre-cierre mensual y sella el período como CERRADO_MENSUAL.
   */
  async cerrarMensual(
    empresaId: string,
    anio: number,
    mes: number,
    motivo?: string,
    usuario?: any,
  ): Promise<{ periodo: PeriodoContable; preCierre: PreCierreMensualResult }> {
    const preCierre = await this.preCierreMensual(empresaId, anio, mes);
    if (!preCierre.puede_cerrar) {
      throw new BadRequestException(
        `No es posible cerrar el período ${anio}-${String(mes).padStart(2, '0')}: ${preCierre.alertas.join(' | ')}`,
      );
    }

    const periodo = await this.cambiarEstadoPeriodo(
      {
        empresa_id: empresaId,
        anio,
        mes,
        estado: EstadoPeriodo.CERRADO_MENSUAL,
        motivo: motivo || `Cierre mensual validado (${preCierre.checklist.comprobantes_contabilizados} comprobantes)`,
      },
      usuario,
    );

    return { periodo, preCierre };
  }
}
