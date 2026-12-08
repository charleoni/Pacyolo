import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ConflictException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  DiferidoAmortizable,
  AmortizacionDiferidoMov,
  EstadoDiferido,
  TipoDiferido,
} from './entities/diferido-amortizable.entity.js';
import { PucCuenta } from '../puc/entities/puc.entity.js';
import { AsientosService } from '../asientos/asientos.service.js';
import { TipoComprobante } from '../asientos/entities/asiento.entity.js';
import { AuditoriaService } from '../auditoria/auditoria.service.js';
import {
  CreateDiferidoDto,
  UpdateDiferidoDto,
  EjecutarAmortizacionMesDto,
  ReversarAmortizacionMesDto,
} from './dto/diferidos.dto.js';

@Injectable()
export class DiferidosService {
  constructor(
    @InjectRepository(DiferidoAmortizable)
    private readonly diferidoRepo: Repository<DiferidoAmortizable>,
    @InjectRepository(AmortizacionDiferidoMov)
    private readonly amortizacionRepo: Repository<AmortizacionDiferidoMov>,
    @InjectRepository(PucCuenta)
    private readonly pucRepo: Repository<PucCuenta>,
    private readonly asientosService: AsientosService,
    @Optional()
    private readonly auditoriaService?: AuditoriaService,
  ) {}

  private redondear(v: number): number {
    return Number((Number(v) || 0).toFixed(2));
  }

  async listar(empresaId: string): Promise<DiferidoAmortizable[]> {
    return await this.diferidoRepo.find({
      where: { empresa_id: empresaId },
      relations: {
        cuenta_diferido: true,
        cuenta_gasto: true,
        tercero: true,
        centro_costo: true,
      },
      order: { created_at: 'DESC' },
    });
  }

  async obtener(empresaId: string, id: string) {
    const diferido = await this.diferidoRepo.findOne({
      where: { id, empresa_id: empresaId },
      relations: {
        cuenta_diferido: true,
        cuenta_gasto: true,
        tercero: true,
        centro_costo: true,
      },
    });
    if (!diferido) throw new NotFoundException('Diferido amortizable no encontrado.');
    const movimientos = await this.amortizacionRepo.find({
      where: { diferido_id: id, empresa_id: empresaId },
      order: { anio: 'ASC', mes: 'ASC' },
    });
    return { diferido, movimientos };
  }

  async crear(empresaId: string, dto: CreateDiferidoDto, usuario?: any): Promise<DiferidoAmortizable> {
    const codigo = dto.codigo.trim().toUpperCase();
    const dup = await this.diferidoRepo.findOne({ where: { empresa_id: empresaId, codigo } });
    if (dup) {
      throw new ConflictException(`Ya existe un diferido con el código '${codigo}'.`);
    }

    const ctaDif = await this.pucRepo.findOne({ where: { id: dto.cuenta_diferido_id, empresa_id: empresaId } });
    if (!ctaDif || !ctaDif.permite_movimiento) {
      throw new BadRequestException('La cuenta de diferido (Grupo 17/16) debe existir y ser auxiliar.');
    }

    const ctaGasto = await this.pucRepo.findOne({ where: { id: dto.cuenta_gasto_id, empresa_id: empresaId } });
    if (!ctaGasto || !ctaGasto.permite_movimiento) {
      throw new BadRequestException('La cuenta de gasto por amortización debe existir y ser auxiliar.');
    }

    const valorTotal = this.redondear(dto.valor_total);
    const diferido = this.diferidoRepo.create({
      empresa_id: empresaId,
      codigo,
      nombre: dto.nombre.trim(),
      tipo_diferido: dto.tipo_diferido || TipoDiferido.GASTO_PAGADO_POR_ANTICIPADO,
      descripcion: dto.descripcion?.trim() || null,
      tercero_id: dto.tercero_id || null,
      centro_costo_id: dto.centro_costo_id || null,
      fecha_inicio_amortizacion: dto.fecha_inicio_amortizacion,
      valor_total: valorTotal,
      plazo_meses: dto.plazo_meses,
      cuotas_amortizadas: 0,
      amortizacion_acumulada: 0,
      saldo_por_amortizar: valorTotal,
      cuenta_diferido_id: ctaDif.id,
      cuenta_gasto_id: ctaGasto.id,
      cuenta_contrapartida_alta_id: dto.cuenta_contrapartida_alta_id || null,
      estado: EstadoDiferido.ACTIVO,
      en_uso: false,
      creado_por: usuario?.email || 'SISTEMA',
    });

    const guardado = await this.diferidoRepo.save(diferido);

    if (dto.contabilizar_alta) {
      if (!dto.cuenta_contrapartida_alta_id) {
        throw new BadRequestException(
          'Debe seleccionar cuenta_contrapartida_alta_id para contabilizar el alta del diferido.',
        );
      }
      const ctaContra = await this.pucRepo.findOne({
        where: { id: dto.cuenta_contrapartida_alta_id, empresa_id: empresaId },
      });
      if (!ctaContra || !ctaContra.permite_movimiento) {
        throw new BadRequestException('La cuenta contrapartida de alta debe ser una cuenta auxiliar.');
      }
      if ((ctaDif.exige_tercero || ctaContra.exige_tercero) && !dto.tercero_id) {
        throw new BadRequestException('La cuenta exige tercero; seleccione el proveedor o beneficiario.');
      }

      const asiento = await this.asientosService.create({
        empresa_id: empresaId,
        tipo_comprobante: TipoComprobante.CAU,
        fecha_contable: dto.fecha_inicio_amortizacion,
        glosa_general: `Alta de diferido ${guardado.codigo} - ${guardado.nombre}`,
        origen_sistema: 'DIFERIDOS_ALTA',
        origen_documento_tipo: 'DIFERIDO_ALTA',
        origen_documento_id: guardado.id,
        created_by: usuario?.id || usuario?.userId,
        lineas: [
          {
            cuenta_id: ctaDif.id,
            tercero_id: dto.tercero_id || undefined,
            centro_costo_id: dto.centro_costo_id || undefined,
            debito: valorTotal,
            credito: 0,
            glosa_detalle: `Constitución diferido ${guardado.codigo} (${guardado.plazo_meses} meses)`,
            documento_referencia: guardado.codigo,
          },
          {
            cuenta_id: ctaContra.id,
            tercero_id: dto.tercero_id || undefined,
            centro_costo_id: dto.centro_costo_id || undefined,
            debito: 0,
            credito: valorTotal,
            glosa_detalle: `Contrapartida alta diferido ${guardado.codigo}`,
            documento_referencia: guardado.codigo,
          },
        ],
      });

      guardado.asiento_alta_id = asiento.id;
      guardado.en_uso = true;
      await this.diferidoRepo.save(guardado);
    }

    await this.auditoriaService?.registrarLog({
      empresa_id: empresaId,
      usuario_id: usuario?.id || usuario?.userId || null,
      usuario_email: usuario?.email || 'sistema@pacyolo.com',
      metodo_http: 'POST',
      ruta: '/api/v1/diferidos',
      modulo: 'ACTIVOS_FIJOS',
      accion: 'CREAR_DIFERIDO',
      entidad_id: guardado.id,
      datos_nuevos: { codigo: guardado.codigo, valor_total: valorTotal, plazo_meses: guardado.plazo_meses },
    });

    return (await this.obtener(empresaId, guardado.id)).diferido;
  }

  async actualizar(empresaId: string, id: string, dto: UpdateDiferidoDto, usuario?: any) {
    const { diferido } = await this.obtener(empresaId, id);
    if (diferido.estado === EstadoDiferido.ANULADO) {
      throw new BadRequestException('No se puede editar un diferido anulado.');
    }
    if (dto.nombre !== undefined) diferido.nombre = dto.nombre.trim();
    if (dto.descripcion !== undefined) diferido.descripcion = dto.descripcion?.trim() || null;
    if (dto.centro_costo_id !== undefined) diferido.centro_costo_id = dto.centro_costo_id;
    if (dto.cuenta_gasto_id !== undefined) {
      const ctaG = await this.pucRepo.findOne({ where: { id: dto.cuenta_gasto_id, empresa_id: empresaId } });
      if (!ctaG || !ctaG.permite_movimiento) {
        throw new BadRequestException('Cuenta de gasto inválida.');
      }
      diferido.cuenta_gasto_id = ctaG.id;
    }

    await this.diferidoRepo.save(diferido);
    await this.auditoriaService?.registrarLog({
      empresa_id: empresaId,
      usuario_id: usuario?.id || usuario?.userId || null,
      usuario_email: usuario?.email || 'sistema@pacyolo.com',
      metodo_http: 'PATCH',
      ruta: `/api/v1/diferidos/${diferido.id}`,
      modulo: 'ACTIVOS_FIJOS',
      accion: 'ACTUALIZAR_DIFERIDO',
      entidad_id: diferido.id,
      datos_nuevos: { codigo: diferido.codigo, nombre: diferido.nombre },
    });
    return (await this.obtener(empresaId, id)).diferido;
  }

  async anular(empresaId: string, id: string, motivo: string, usuario?: any) {
    const { diferido } = await this.obtener(empresaId, id);
    if (diferido.estado === EstadoDiferido.ANULADO) {
      throw new BadRequestException('El diferido ya está anulado.');
    }
    if (Number(diferido.cuotas_amortizadas || 0) > 0) {
      throw new ConflictException(
        `El diferido ${diferido.codigo} ya tiene ${diferido.cuotas_amortizadas} amortización(es). Reverse primero las cuotas en orden LIFO.`,
      );
    }

    if (diferido.asiento_alta_id) {
      await this.asientosService.anular(
        diferido.asiento_alta_id,
        motivo || `Anulación diferido ${diferido.codigo}`,
        usuario?.id || usuario?.userId,
      );
    }

    diferido.estado = EstadoDiferido.ANULADO;
    diferido.saldo_por_amortizar = 0;
    await this.diferidoRepo.save(diferido);

    await this.auditoriaService?.registrarLog({
      empresa_id: empresaId,
      usuario_id: usuario?.id || usuario?.userId || null,
      usuario_email: usuario?.email || 'sistema@pacyolo.com',
      metodo_http: 'POST',
      ruta: `/api/v1/diferidos/${diferido.id}/anular`,
      modulo: 'ACTIVOS_FIJOS',
      accion: 'ANULAR_DIFERIDO',
      entidad_id: diferido.id,
      datos_nuevos: { codigo: diferido.codigo, motivo },
    });

    return { ok: true, id: diferido.id, estado: diferido.estado };
  }

  /**
   * Amortización mensual masiva de Diferidos Grupo 17 (Débito Gasto 51/52 <-> Crédito Diferido 17xx)
   */
  async ejecutarAmortizacionMensual(
    empresaId: string,
    dto: EjecutarAmortizacionMesDto,
    usuario?: any,
  ) {
    const ultimoDia = new Date(dto.anio, dto.mes, 0).getDate();
    const fechaCorte =
      dto.fecha_contabilizacion ||
      `${dto.anio}-${String(dto.mes).padStart(2, '0')}-${String(ultimoDia).padStart(2, '0')}`;

    const candidatos = await this.diferidoRepo.find({
      where: { empresa_id: empresaId, estado: EstadoDiferido.ACTIVO },
      order: { codigo: 'ASC' },
    });

    const resultados: Array<{
      diferido_id: string;
      codigo: string;
      nombre: string;
      cuota_numero: number;
      valor_amortizado: number;
      asiento_id: string;
    }> = [];

    for (const dif of candidatos) {
      if (String(dif.fecha_inicio_amortizacion) > fechaCorte) {
        continue;
      }
      const saldoActual = this.redondear(Number(dif.saldo_por_amortizar || 0));
      if (saldoActual <= 0) {
        continue;
      }

      const yaAmortizado = await this.amortizacionRepo.findOne({
        where: {
          empresa_id: empresaId,
          diferido_id: dif.id,
          anio: dto.anio,
          mes: dto.mes,
          anulada: false,
        },
      });
      if (yaAmortizado) {
        continue;
      }

      const cuotaSiguiente = Number(dif.cuotas_amortizadas || 0) + 1;
      const cuotaBase = this.redondear(Number(dif.valor_total) / Number(dif.plazo_meses));
      const valorCuota =
        cuotaSiguiente >= Number(dif.plazo_meses) || saldoActual <= cuotaBase
          ? saldoActual
          : cuotaBase;

      const saldoNuevo = this.redondear(Math.max(0, saldoActual - valorCuota));
      const docKey = `${dif.id}_${dto.anio}_${String(dto.mes).padStart(2, '0')}`;

      const asiento = await this.asientosService.create({
        empresa_id: empresaId,
        tipo_comprobante: TipoComprobante.CAU,
        fecha_contable: fechaCorte,
        glosa_general: `Amortización diferido ${dif.codigo} (${dif.nombre}) - Cuota ${cuotaSiguiente}/${dif.plazo_meses} (${dto.anio}-${String(dto.mes).padStart(2, '0')})`,
        origen_sistema: 'AMORTIZACION_DIFERIDOS',
        origen_documento_tipo: 'AMORTIZACION_DIFERIDO',
        origen_documento_id: docKey,
        created_by: usuario?.id || usuario?.userId,
        lineas: [
          {
            cuenta_id: dif.cuenta_gasto_id,
            tercero_id: dif.tercero_id || undefined,
            centro_costo_id: dif.centro_costo_id || undefined,
            debito: valorCuota,
            credito: 0,
            glosa_detalle: `Amortización cuota ${cuotaSiguiente}/${dif.plazo_meses} - ${dif.codigo}`,
            documento_referencia: dif.codigo,
          },
          {
            cuenta_id: dif.cuenta_diferido_id,
            tercero_id: dif.tercero_id || undefined,
            centro_costo_id: dif.centro_costo_id || undefined,
            debito: 0,
            credito: valorCuota,
            glosa_detalle: `Disminución diferido ${dif.codigo} (${dto.anio}-${String(dto.mes).padStart(2, '0')})`,
            documento_referencia: dif.codigo,
          },
        ],
      });

      const mov = this.amortizacionRepo.create({
        empresa_id: empresaId,
        diferido_id: dif.id,
        anio: dto.anio,
        mes: dto.mes,
        fecha_contabilizacion: fechaCorte,
        cuota_numero: cuotaSiguiente,
        valor_amortizado: valorCuota,
        saldo_anterior: saldoActual,
        saldo_nuevo: saldoNuevo,
        asiento_id: asiento.id,
        anulada: false,
      });
      await this.amortizacionRepo.save(mov);

      dif.cuotas_amortizadas = cuotaSiguiente;
      dif.amortizacion_acumulada = this.redondear(Number(dif.amortizacion_acumulada || 0) + valorCuota);
      dif.saldo_por_amortizar = saldoNuevo;
      dif.en_uso = true;
      if (saldoNuevo <= 0) {
        dif.estado = EstadoDiferido.TOTALMENTE_AMORTIZADO;
      }
      await this.diferidoRepo.save(dif);

      resultados.push({
        diferido_id: dif.id,
        codigo: dif.codigo,
        nombre: dif.nombre,
        cuota_numero: cuotaSiguiente,
        valor_amortizado: valorCuota,
        asiento_id: asiento.id,
      });
    }

    await this.auditoriaService?.registrarLog({
      empresa_id: empresaId,
      usuario_id: usuario?.id || usuario?.userId || null,
      usuario_email: usuario?.email || 'sistema@pacyolo.com',
      metodo_http: 'POST',
      ruta: '/api/v1/diferidos/amortizar-mes',
      modulo: 'ACTIVOS_FIJOS',
      accion: 'AMORTIZAR_DIFERIDOS_MES',
      entidad_id: empresaId,
      datos_nuevos: { anio: dto.anio, mes: dto.mes, total_amortizados: resultados.length },
    });

    return {
      anio: dto.anio,
      mes: dto.mes,
      fecha_contabilizacion: fechaCorte,
      total_amortizados: resultados.length,
      valor_total_amortizado: this.redondear(resultados.reduce((s, r) => s + r.valor_amortizado, 0)),
      detalle: resultados,
    };
  }

  /**
   * Reversa la amortización de un período verificando orden cronológico LIFO por diferido
   */
  async reversarAmortizacionMes(
    empresaId: string,
    dto: ReversarAmortizacionMesDto,
    usuario?: any,
  ) {
    const movs = await this.amortizacionRepo.find({
      where: { empresa_id: empresaId, anio: dto.anio, mes: dto.mes, anulada: false },
    });
    if (movs.length === 0) {
      throw new NotFoundException(
        `No existen amortizaciones activas en ${dto.anio}-${String(dto.mes).padStart(2, '0')}.`,
      );
    }

    const claveTarget = dto.anio * 100 + dto.mes;
    for (const m of movs) {
      const posteriores = await this.amortizacionRepo
        .createQueryBuilder('mov')
        .where('mov.diferido_id = :difId', { difId: m.diferido_id })
        .andWhere('mov.anulada = false')
        .andWhere('(mov.anio * 100 + mov.mes) > :clave', { clave: claveTarget })
        .getCount();
      if (posteriores > 0) {
        throw new ConflictException(
          'Regla LIFO: existen amortizaciones posteriores activas. Reverse primero los períodos más recientes.',
        );
      }
    }

    for (const m of movs) {
      if (m.asiento_id) {
        await this.asientosService.anular(
          m.asiento_id,
          dto.motivo,
          usuario?.id || usuario?.userId,
        );
      }
      m.anulada = true;
      await this.amortizacionRepo.save(m);

      const dif = await this.diferidoRepo.findOne({ where: { id: m.diferido_id, empresa_id: empresaId } });
      if (dif) {
        dif.cuotas_amortizadas = Math.max(0, Number(dif.cuotas_amortizadas || 0) - 1);
        dif.amortizacion_acumulada = this.redondear(
          Math.max(0, Number(dif.amortizacion_acumulada || 0) - Number(m.valor_amortizado || 0)),
        );
        dif.saldo_por_amortizar = this.redondear(
          Number(dif.saldo_por_amortizar || 0) + Number(m.valor_amortizado || 0),
        );
        if (dif.estado === EstadoDiferido.TOTALMENTE_AMORTIZADO && Number(dif.saldo_por_amortizar) > 0) {
          dif.estado = EstadoDiferido.ACTIVO;
        }
        await this.diferidoRepo.save(dif);
      }
    }

    await this.auditoriaService?.registrarLog({
      empresa_id: empresaId,
      usuario_id: usuario?.id || usuario?.userId || null,
      usuario_email: usuario?.email || 'sistema@pacyolo.com',
      metodo_http: 'POST',
      ruta: '/api/v1/diferidos/amortizar-mes/reversar',
      modulo: 'ACTIVOS_FIJOS',
      accion: 'REVERSAR_AMORTIZACION_MES',
      entidad_id: empresaId,
      datos_nuevos: { anio: dto.anio, mes: dto.mes, motivo: dto.motivo, reversados: movs.length },
    });

    return { ok: true, reversados: movs.length };
  }
}
