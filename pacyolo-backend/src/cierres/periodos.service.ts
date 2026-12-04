import { Injectable, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PeriodoContable, EstadoPeriodo } from './entities/periodo-contable.entity.js';
import { CambiarEstadoPeriodoDto } from './dto/periodo-contable.dto.js';
import { AuditoriaService } from '../auditoria/auditoria.service.js';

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
}
