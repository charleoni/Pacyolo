import { Injectable, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between } from 'typeorm';
import { PeriodoContable, EstadoPeriodo } from './entities/periodo-contable.entity.js';
import { CambiarEstadoPeriodoDto } from './dto/periodo-contable.dto.js';
import { AuditoriaService } from '../auditoria/auditoria.service.js';
import { Asiento, EstadoAsiento } from '../asientos/entities/asiento.entity.js';
import {
  BorradorIntegracion,
  EstadoBorradorIntegracion,
} from '../integracion/entities/borrador-integracion.entity.js';

export interface PreCierreMensualResult {
  empresa_id: string;
  anio: number;
  mes: number;
  estado_actual: EstadoPeriodo;
  puede_cerrar: boolean;
  alertas: string[];
  checklist: {
    comprobantes_contabilizados: number;
    total_debitos: number;
    total_creditos: number;
    descuadre_total: number;
    asientos_en_borrador: number;
    borradores_integracion_pendientes: number;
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
  ) {}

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
      periodo.motivo_cierre_reapertura = dto.motivo;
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
        motivo: dto.motivo ?? null,
      },
    });

    return guardado;
  }

  /**
   * Verifica que el período correspondiente a fechaContable se encuentre ABIERTO.
   */
  async validarPeriodoAbierto(empresaId: string, fechaContable: string | Date): Promise<void> {
    const fechaStr =
      fechaContable instanceof Date
        ? fechaContable.toISOString().split('T')[0]
        : String(fechaContable).split('T')[0];

    const partes = fechaStr.split('-');
    if (partes.length < 2) return;

    const anio = Number(partes[0]);
    const mes = Number(partes[1]);
    if (!Number.isInteger(anio) || !Number.isInteger(mes)) return;

    const periodo = await this.periodoRepo.findOne({
      where: { empresa_id: empresaId, anio, mes },
    });

    if (periodo && periodo.estado !== EstadoPeriodo.ABIERTO) {
      throw new BadRequestException(
        `Operación bloqueada: El período contable ${anio}-${String(mes).padStart(2, '0')} se encuentra en estado [${periodo.estado}]. No se permiten nuevos asientos ni anulaciones en períodos cerrados.`,
      );
    }
  }

  /**
   * Ejecuta el checklist de pre-cierre mensual antes de sellar el candado CERRADO_MENSUAL.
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
    const fechaInicio = `${anio}-${String(mes).padStart(2, '0')}-01`;
    const fechaFin = `${anio}-${String(mes).padStart(2, '0')}-${String(ultimoDia).padStart(2, '0')}`;

    const asientosMes = await this.asientoRepo.find({
      where: {
        empresa_id: empresaId,
        fecha_contable: Between(new Date(fechaInicio), new Date(fechaFin)),
      },
      relations: { lineas: { cuenta: true } },
    });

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

    const borradoresPendientes = await this.borradorRepo.count({
      where: {
        empresa_id: empresaId,
        estado: EstadoBorradorIntegracion.PENDIENTE_REVISION,
      },
    });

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

    const puedeCerrar = descuadreTotal <= 0.01 && enBorrador.length === 0;

    return {
      empresa_id: empresaId,
      anio,
      mes,
      estado_actual: estadoActual,
      puede_cerrar: puedeCerrar,
      alertas,
      checklist: {
        comprobantes_contabilizados: contabilizados.length,
        total_debitos: totalDebitos,
        total_creditos: totalCreditos,
        descuadre_total: descuadreTotal,
        asientos_en_borrador: enBorrador.length,
        borradores_integracion_pendientes: borradoresPendientes,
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
