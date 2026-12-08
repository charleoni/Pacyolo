import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ConflictException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import {
  AsientoRecurrente,
  AsientoRecurrenteLinea,
  FrecuenciaAsientoRecurrente,
} from './entities/asiento-recurrente.entity.js';
import { TipoComprobante } from './entities/asiento.entity.js';
import { PucCuenta } from '../puc/entities/puc.entity.js';
import { AsientosService } from './asientos.service.js';
import { AuditoriaService } from '../auditoria/auditoria.service.js';
import {
  CreateAsientoRecurrenteDto,
  UpdateAsientoRecurrenteDto,
  RecurrenteLineaDto,
} from './dto/asiento-recurrente.dto.js';

@Injectable()
export class AsientosRecurrentesService {
  constructor(
    @InjectRepository(AsientoRecurrente)
    private readonly recurrenteRepo: Repository<AsientoRecurrente>,
    @InjectRepository(AsientoRecurrenteLinea)
    private readonly lineaRecurrenteRepo: Repository<AsientoRecurrenteLinea>,
    @InjectRepository(PucCuenta)
    private readonly pucRepo: Repository<PucCuenta>,
    private readonly asientosService: AsientosService,
    @Optional()
    private readonly auditoriaService?: AuditoriaService,
  ) {}

  private validarBalanceLineas(lineas: RecurrenteLineaDto[]): void {
    const sumDeb = Number(lineas.reduce((s, l) => s + Number(l.debito || 0), 0).toFixed(2));
    const sumCred = Number(lineas.reduce((s, l) => s + Number(l.credito || 0), 0).toFixed(2));
    if (sumDeb <= 0) {
      throw new BadRequestException('La plantilla recurrente debe tener valores mayores a cero.');
    }
    if (Math.abs(sumDeb - sumCred) > 0.01) {
      throw new BadRequestException(
        `Descuadre en plantilla recurrente: Débitos ($${sumDeb}) ≠ Créditos ($${sumCred}).`,
      );
    }
  }

  private async validarCuentas(empresaId: string, lineas: RecurrenteLineaDto[]): Promise<void> {
    const ids = [...new Set(lineas.map((l) => l.cuenta_id))];
    const cuentas = await this.pucRepo.find({ where: { empresa_id: empresaId, id: In(ids) } });
    const mapa = new Map(cuentas.map((c) => [c.id, c]));
    for (const l of lineas) {
      const cta = mapa.get(l.cuenta_id);
      if (!cta || !cta.permite_movimiento) {
        throw new BadRequestException(
          `La cuenta PUC ${l.cuenta_id} no existe para esta empresa o no permite movimiento auxiliar.`,
        );
      }
      if (cta.exige_tercero && !l.tercero_id) {
        throw new BadRequestException(`La cuenta ${cta.codigo} (${cta.nombre}) exige tercero.`);
      }
    }
  }

  private calcularProximaFecha(
    fechaActual: string,
    frecuencia: FrecuenciaAsientoRecurrente,
    diaPreferido: number,
  ): string {
    const [yStr, mStr, dStr] = fechaActual.split('-');
    let anio = Number(yStr);
    let mes = Number(mStr); // 1-12
    const dia = Number(dStr);

    if (frecuencia === FrecuenciaAsientoRecurrente.QUINCENAL) {
      const dt = new Date(Date.UTC(anio, mes - 1, dia + 15));
      return dt.toISOString().slice(0, 10);
    }

    const sumaMeses: Record<FrecuenciaAsientoRecurrente, number> = {
      [FrecuenciaAsientoRecurrente.QUINCENAL]: 0,
      [FrecuenciaAsientoRecurrente.MENSUAL]: 1,
      [FrecuenciaAsientoRecurrente.BIMESTRAL]: 2,
      [FrecuenciaAsientoRecurrente.TRIMESTRAL]: 3,
      [FrecuenciaAsientoRecurrente.SEMESTRAL]: 6,
      [FrecuenciaAsientoRecurrente.ANUAL]: 12,
    };

    mes += sumaMeses[frecuencia] || 1;
    while (mes > 12) {
      mes -= 12;
      anio += 1;
    }
    const maxDia = new Date(anio, mes, 0).getDate();
    const diaFinal = Math.min(Math.max(1, diaPreferido || dia), maxDia);
    return `${anio}-${String(mes).padStart(2, '0')}-${String(diaFinal).padStart(2, '0')}`;
  }

  async listar(empresaId: string): Promise<AsientoRecurrente[]> {
    return await this.recurrenteRepo.find({
      where: { empresa_id: empresaId },
      relations: {
        lineas: {
          cuenta: true,
          tercero: true,
          centro_costo: true,
        },
      },
      order: { activo: 'DESC', proxima_fecha: 'ASC' },
    });
  }

  async obtener(empresaId: string, id: string): Promise<AsientoRecurrente> {
    const rec = await this.recurrenteRepo.findOne({
      where: { id, empresa_id: empresaId },
      relations: {
        lineas: {
          cuenta: true,
          tercero: true,
          centro_costo: true,
        },
      },
    });
    if (!rec) throw new NotFoundException('Plantilla de asiento recurrente no encontrada.');
    return rec;
  }

  async crear(
    empresaId: string,
    dto: CreateAsientoRecurrenteDto,
    usuario?: any,
  ): Promise<AsientoRecurrente> {
    const codigo = dto.codigo.trim().toUpperCase();
    const dup = await this.recurrenteRepo.findOne({ where: { empresa_id: empresaId, codigo } });
    if (dup) {
      throw new ConflictException(`Ya existe una plantilla recurrente con código '${codigo}'.`);
    }

    this.validarBalanceLineas(dto.lineas);
    await this.validarCuentas(empresaId, dto.lineas);

    const plantilla = this.recurrenteRepo.create({
      empresa_id: empresaId,
      codigo,
      nombre: dto.nombre.trim(),
      tipo_comprobante: dto.tipo_comprobante || TipoComprobante.DIA,
      glosa_plantilla: dto.glosa_plantilla.trim(),
      frecuencia: dto.frecuencia || FrecuenciaAsientoRecurrente.MENSUAL,
      dia_ejecucion: dto.dia_ejecucion || Number(dto.proxima_fecha.split('-')[2]) || 1,
      proxima_fecha: dto.proxima_fecha,
      fecha_fin: dto.fecha_fin || null,
      activo: true,
      en_uso: false,
      total_ejecuciones: 0,
      creado_por: usuario?.email || 'SISTEMA',
      lineas: dto.lineas.map((l) =>
        this.lineaRecurrenteRepo.create({
          cuenta_id: l.cuenta_id,
          tercero_id: l.tercero_id || null,
          centro_costo_id: l.centro_costo_id || null,
          debito: Number(Number(l.debito || 0).toFixed(2)),
          credito: Number(Number(l.credito || 0).toFixed(2)),
          glosa_detalle: l.glosa_detalle.trim(),
        }),
      ),
    });

    const guardada = await this.recurrenteRepo.save(plantilla);
    await this.auditoriaService?.registrarLog({
      empresa_id: empresaId,
      usuario_id: usuario?.id || usuario?.userId || null,
      usuario_email: usuario?.email || 'sistema@pacyolo.com',
      metodo_http: 'POST',
      ruta: '/api/v1/asientos/recurrentes',
      modulo: 'ASIENTOS',
      accion: 'CREAR_ASIENTO_RECURRENTE',
      entidad_id: guardada.id,
      datos_nuevos: { codigo: guardada.codigo, frecuencia: guardada.frecuencia },
    });

    return await this.obtener(empresaId, guardada.id);
  }

  async actualizar(
    empresaId: string,
    id: string,
    dto: UpdateAsientoRecurrenteDto,
    usuario?: any,
  ): Promise<AsientoRecurrente> {
    const rec = await this.obtener(empresaId, id);
    if (dto.nombre !== undefined) rec.nombre = dto.nombre.trim();
    if (dto.glosa_plantilla !== undefined) rec.glosa_plantilla = dto.glosa_plantilla.trim();
    if (dto.frecuencia !== undefined) rec.frecuencia = dto.frecuencia;
    if (dto.dia_ejecucion !== undefined) rec.dia_ejecucion = dto.dia_ejecucion;
    if (dto.proxima_fecha !== undefined) rec.proxima_fecha = dto.proxima_fecha;
    if (dto.fecha_fin !== undefined) rec.fecha_fin = dto.fecha_fin;
    if (dto.activo !== undefined) rec.activo = dto.activo;

    if (dto.lineas) {
      this.validarBalanceLineas(dto.lineas);
      await this.validarCuentas(empresaId, dto.lineas);
      await this.lineaRecurrenteRepo.delete({ plantilla_id: rec.id });
      rec.lineas = dto.lineas.map((l) =>
        this.lineaRecurrenteRepo.create({
          plantilla_id: rec.id,
          cuenta_id: l.cuenta_id,
          tercero_id: l.tercero_id || null,
          centro_costo_id: l.centro_costo_id || null,
          debito: Number(Number(l.debito || 0).toFixed(2)),
          credito: Number(Number(l.credito || 0).toFixed(2)),
          glosa_detalle: l.glosa_detalle.trim(),
        }),
      );
    }

    await this.recurrenteRepo.save(rec);
    await this.auditoriaService?.registrarLog({
      empresa_id: empresaId,
      usuario_id: usuario?.id || usuario?.userId || null,
      usuario_email: usuario?.email || 'sistema@pacyolo.com',
      metodo_http: 'PATCH',
      ruta: `/api/v1/asientos/recurrentes/${rec.id}`,
      modulo: 'ASIENTOS',
      accion: 'ACTUALIZAR_ASIENTO_RECURRENTE',
      entidad_id: rec.id,
      datos_nuevos: { codigo: rec.codigo, activo: rec.activo, proxima_fecha: rec.proxima_fecha },
    });
    return await this.obtener(empresaId, rec.id);
  }

  async ejecutarPlantilla(
    empresaId: string,
    id: string,
    fechaContable?: string,
    usuario?: any,
  ) {
    const rec = await this.obtener(empresaId, id);
    if (!rec.activo) {
      throw new BadRequestException(`La plantilla ${rec.codigo} está inactiva.`);
    }
    const fecha = fechaContable || rec.proxima_fecha || new Date().toISOString().slice(0, 10);
    if (rec.fecha_fin && fecha > String(rec.fecha_fin)) {
      throw new BadRequestException(`La plantilla ${rec.codigo} venció el ${rec.fecha_fin}.`);
    }

    const consecutivoEjec = Number(rec.total_ejecuciones || 0) + 1;
    const docId = `${rec.id}_${fecha}_${consecutivoEjec}`;

    const asiento = await this.asientosService.create({
      empresa_id: empresaId,
      tipo_comprobante: rec.tipo_comprobante,
      fecha_contable: fecha,
      glosa_general: `${rec.glosa_plantilla} [Recurrente ${rec.codigo} #${consecutivoEjec}]`,
      origen_sistema: 'ASIENTO_RECURRENTE',
      origen_documento_tipo: 'ASIENTO_RECURRENTE',
      origen_documento_id: docId,
      created_by: usuario?.id || usuario?.userId,
      lineas: (rec.lineas || []).map((l) => ({
        cuenta_id: l.cuenta_id,
        tercero_id: l.tercero_id || undefined,
        centro_costo_id: l.centro_costo_id || undefined,
        debito: Number(l.debito || 0),
        credito: Number(l.credito || 0),
        glosa_detalle: l.glosa_detalle,
        documento_referencia: `${rec.codigo}-${consecutivoEjec}`,
      })),
    });

    const siguienteFecha = this.calcularProximaFecha(fecha, rec.frecuencia, rec.dia_ejecucion);
    rec.ultima_fecha_ejecucion = fecha;
    rec.proxima_fecha = siguienteFecha;
    rec.total_ejecuciones = consecutivoEjec;
    rec.en_uso = true;
    if (rec.fecha_fin && siguienteFecha > String(rec.fecha_fin)) {
      rec.activo = false;
    }
    await this.recurrenteRepo.save(rec);

    await this.auditoriaService?.registrarLog({
      empresa_id: empresaId,
      usuario_id: usuario?.id || usuario?.userId || null,
      usuario_email: usuario?.email || 'sistema@pacyolo.com',
      metodo_http: 'POST',
      ruta: `/api/v1/asientos/recurrentes/${rec.id}/ejecutar`,
      modulo: 'ASIENTOS',
      accion: 'EJECUTAR_ASIENTO_RECURRENTE',
      entidad_id: asiento.id,
      datos_nuevos: {
        plantilla: rec.codigo,
        ejecucion: consecutivoEjec,
        comprobante: `${asiento.tipo_comprobante}-${asiento.consecutivo}`,
      },
    });

    return { plantilla: rec, asiento };
  }

  async ejecutarVencidos(empresaId: string, fechaCorte?: string, usuario?: any) {
    const corte = fechaCorte || new Date().toISOString().slice(0, 10);
    const activas = await this.recurrenteRepo.find({
      where: { empresa_id: empresaId, activo: true },
      order: { proxima_fecha: 'ASC' },
    });

    const ejecutadas: Array<{ codigo: string; asiento_consecutivo: string; fecha: string }> = [];
    const omitidas: Array<{ codigo: string; motivo: string }> = [];

    for (const rec of activas) {
      if (String(rec.proxima_fecha) > corte) continue;
      if (rec.fecha_fin && String(rec.proxima_fecha) > String(rec.fecha_fin)) continue;
      try {
        const res = await this.ejecutarPlantilla(empresaId, rec.id, String(rec.proxima_fecha), usuario);
        ejecutadas.push({
          codigo: rec.codigo,
          asiento_consecutivo: `${res.asiento.tipo_comprobante}-${res.asiento.consecutivo}`,
          fecha: String(rec.proxima_fecha),
        });
      } catch (err: any) {
        omitidas.push({ codigo: rec.codigo, motivo: err?.message || 'Error al ejecutar' });
      }
    }

    return { fecha_corte: corte, total_ejecutadas: ejecutadas.length, ejecutadas, omitidas };
  }

  async eliminar(empresaId: string, id: string, usuario?: any): Promise<{ ok: boolean }> {
    const rec = await this.obtener(empresaId, id);
    if (rec.en_uso || Number(rec.total_ejecuciones || 0) > 0) {
      throw new ConflictException(
        `La plantilla ${rec.codigo} ya generó ${rec.total_ejecuciones} asiento(s) y no puede eliminarse; desactívela en su lugar.`,
      );
    }
    await this.recurrenteRepo.remove(rec);
    await this.auditoriaService?.registrarLog({
      empresa_id: empresaId,
      usuario_id: usuario?.id || usuario?.userId || null,
      usuario_email: usuario?.email || 'sistema@pacyolo.com',
      metodo_http: 'DELETE',
      ruta: `/api/v1/asientos/recurrentes/${id}`,
      modulo: 'ASIENTOS',
      accion: 'ELIMINAR_ASIENTO_RECURRENTE',
      entidad_id: id,
      datos_anteriores: { codigo: rec.codigo },
    });
    return { ok: true };
  }
}
