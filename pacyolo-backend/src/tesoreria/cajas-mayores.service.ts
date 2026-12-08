import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import {
  CajaMayor,
  TurnoCajaMayor,
  TrasladoFondo,
} from './entities/caja-mayor.entity.js';
import {
  CreateCajaMayorDto,
  UpdateCajaMayorDto,
  AbrirTurnoCajaDto,
  CerrarTurnoCajaDto,
  CreateTrasladoFondoDto,
} from './dto/cajas-mayores.dto.js';
import { PucCuenta } from '../puc/entities/puc.entity.js';
import { Asiento, TipoComprobante } from '../asientos/entities/asiento.entity.js';
import { AsientosService } from '../asientos/asientos.service.js';
import { AuditoriaService } from '../auditoria/auditoria.service.js';

@Injectable()
export class CajasMayoresService {
  constructor(
    @InjectRepository(CajaMayor)
    private readonly cajaRepo: Repository<CajaMayor>,
    @InjectRepository(TurnoCajaMayor)
    private readonly turnoRepo: Repository<TurnoCajaMayor>,
    @InjectRepository(TrasladoFondo)
    private readonly trasladoRepo: Repository<TrasladoFondo>,
    @InjectRepository(PucCuenta)
    private readonly pucRepo: Repository<PucCuenta>,
    private readonly asientosService: AsientosService,
    private readonly auditoriaService: AuditoriaService,
    private readonly dataSource: DataSource,
  ) {}

  // =========================================================================
  // 1. CRUD DE CAJAS MAYORES (POS / CAJA GENERAL) CON PROTECCIÓN en_uso
  // =========================================================================

  async listarCajas(empresaId: string) {
    const cajas = await this.cajaRepo.find({
      where: { empresa_id: empresaId },
      relations: { cuenta_puc: true, cajero_responsable: true, bodega: true },
      order: { codigo: 'ASC' },
    });

    const turnosCounts: Array<{ caja_id: string; conteo: number }> = await this.turnoRepo
      .createQueryBuilder('t')
      .where('t.empresa_id = :empresaId', { empresaId })
      .select('t.caja_mayor_id', 'caja_id')
      .addSelect('COUNT(*)::int', 'conteo')
      .groupBy('t.caja_mayor_id')
      .getRawMany();

    const mapUso = new Map<string, number>();
    for (const r of turnosCounts || []) {
      mapUso.set(String(r.caja_id), Number(r.conteo || 0));
    }

    return cajas.map((c) => {
      const conteo = mapUso.get(c.id) || 0;
      return { ...c, conteo_usos: conteo, en_uso: conteo > 0 };
    });
  }

  async crearCaja(empresaId: string, dto: CreateCajaMayorDto) {
    const existe = await this.cajaRepo.findOne({
      where: { empresa_id: empresaId, codigo: dto.codigo.trim().toUpperCase() },
    });
    if (existe) {
      throw new BadRequestException(`Ya existe una caja mayor con el código '${dto.codigo}'.`);
    }
    const cta = await this.pucRepo.findOne({
      where: { id: dto.cuenta_puc_id, empresa_id: empresaId, permite_movimiento: true },
    });
    if (!cta) throw new BadRequestException('La cuenta PUC seleccionada para Caja Mayor no es auxiliar válida.');

    const entity = this.cajaRepo.create({
      empresa_id: empresaId,
      codigo: dto.codigo.trim().toUpperCase(),
      nombre: dto.nombre.trim(),
      cuenta_puc_id: dto.cuenta_puc_id,
      cajero_responsable_id: dto.cajero_responsable_id || null,
      bodega_id: dto.bodega_id || null,
      base_sugerida: Number(dto.base_sugerida || 0),
      activa: dto.activa ?? true,
    });
    return await this.cajaRepo.save(entity);
  }

  async actualizarCaja(empresaId: string, id: string, dto: UpdateCajaMayorDto) {
    const caja = await this.cajaRepo.findOne({ where: { id, empresa_id: empresaId } });
    if (!caja) throw new NotFoundException('Caja mayor no encontrada.');
    if (dto.activa === false) {
      const abiertos = await this.turnoRepo.count({
        where: { empresa_id: empresaId, caja_mayor_id: id, estado: 'ABIERTO' },
      });
      if (abiertos > 0) {
        throw new BadRequestException('No se puede inactivar la caja porque tiene un turno abierto.');
      }
    }
    Object.assign(caja, dto);
    return await this.cajaRepo.save(caja);
  }

  async eliminarCaja(empresaId: string, id: string) {
    const caja = await this.cajaRepo.findOne({ where: { id, empresa_id: empresaId } });
    if (!caja) throw new NotFoundException('Caja mayor no encontrada.');
    const usos = await this.turnoRepo.count({ where: { empresa_id: empresaId, caja_mayor_id: id } });
    if (usos > 0) {
      throw new BadRequestException(
        `No es posible eliminar la caja '${caja.nombre}' porque tiene ${usos} turno(s) histórico(s). Inactívala en su lugar.`,
      );
    }
    await this.cajaRepo.remove(caja);
    return { mensaje: `Caja '${caja.nombre}' eliminada.` };
  }

  // =========================================================================
  // 2. TURNOS DE CAJA & ARQUEO / CUADRE Z DIARIO
  // =========================================================================

  async listarTurnos(empresaId: string) {
    return await this.turnoRepo.find({
      where: { empresa_id: empresaId },
      relations: { caja_mayor: { cuenta_puc: true }, asiento_cierre: true },
      order: { created_at: 'DESC' },
    });
  }

  async abrirTurno(empresaId: string, dto: AbrirTurnoCajaDto, usuario?: any) {
    const caja = await this.cajaRepo.findOne({
      where: { id: dto.caja_mayor_id, empresa_id: empresaId },
      relations: { cuenta_puc: true },
    });
    if (!caja) throw new NotFoundException('Caja mayor no encontrada.');
    if (!caja.activa) throw new BadRequestException('La caja mayor está inactiva.');

    const abierto = await this.turnoRepo.findOne({
      where: { empresa_id: empresaId, caja_mayor_id: caja.id, estado: 'ABIERTO' },
    });
    if (abierto) {
      throw new BadRequestException(
        `La caja '${caja.nombre}' ya tiene el turno ${abierto.codigo_turno} abierto desde ${abierto.fecha_apertura}.`,
      );
    }

    const seq = (await this.turnoRepo.count({ where: { empresa_id: empresaId } })) + 1;
    const codigo = `TUR-${String(seq).padStart(4, '0')}`;

    const turno = this.turnoRepo.create({
      empresa_id: empresaId,
      codigo_turno: codigo,
      caja_mayor_id: caja.id,
      cajero_id: usuario?.id || usuario?.sub || null,
      cajero_email: usuario?.email || 'cajero@pacyolo.com',
      fecha_apertura: dto.fecha_apertura,
      base_inicial: Number(dto.base_inicial),
      efectivo_esperado: Number(dto.base_inicial),
      estado: 'ABIERTO',
    });
    return await this.turnoRepo.save(turno);
  }

  async obtenerResumenTurno(empresaId: string, turnoId: string) {
    const turno = await this.turnoRepo.findOne({
      where: { id: turnoId, empresa_id: empresaId },
      relations: { caja_mayor: { cuenta_puc: true } },
    });
    if (!turno) throw new NotFoundException('Turno de caja no encontrado.');

    const fechaDesde = turno.fecha_apertura;
    const fechaHasta = turno.fecha_cierre || new Date().toISOString().slice(0, 10);

    // Ventas emitidas en este turno o en esta caja desde fecha_apertura (no anuladas)
    let ventasEfectivo = 0;
    let ventasTransf = 0;
    let ventasTarjeta = 0;
    try {
      const ventasRows: Array<{ medio_pago: string; total: string }> = await this.dataSource.query(
        `SELECT COALESCE(medio_pago, 'EFECTIVO') AS medio_pago, COALESCE(SUM(total_factura), 0) AS total
         FROM contabilidad.ventas_facturas
         WHERE empresa_id = $1
           AND estado != 'ANULADA'
           AND condicion_pago = 'CONTADO'
           AND (
             turno_caja_id = $2
             OR (turno_caja_id IS NULL AND (caja_mayor_id = $3 OR caja_mayor_id IS NULL) AND fecha_emision >= $4 AND fecha_emision <= $5)
           )
         GROUP BY COALESCE(medio_pago, 'EFECTIVO')`,
        [empresaId, turno.id, turno.caja_mayor_id, fechaDesde, fechaHasta],
      );
      for (const r of ventasRows || []) {
        const m = String(r.medio_pago).toUpperCase();
        const tot = Number(r.total || 0);
        if (m === 'EFECTIVO') ventasEfectivo += tot;
        else if (m === 'TARJETA') ventasTarjeta += tot;
        else if (m === 'TRANSFERENCIA') ventasTransf += tot;
      }
    } catch {
      // ignore if empty
    }

    // Recaudos CxC ingresados en efectivo a la cuenta de esta Caja Mayor durante el rango
    let recaudosEfectivoRc = 0;
    try {
      const rcRow: Array<{ total: string }> = await this.dataSource.query(
        `SELECT COALESCE(SUM(monto_recaudo), 0) AS total
         FROM contabilidad.cont_recaudos_cxc
         WHERE empresa_id = $1
           AND cuenta_banco_id = $2
           AND origen_sistema = 'CXC_PACYOLO'
           AND COALESCE(estado, 'APLICADO') != 'ANULADO'
           AND fecha_recaudo >= $3 AND fecha_recaudo <= $4`,
        [empresaId, turno.caja_mayor.cuenta_puc_id, fechaDesde, fechaHasta],
      );
      recaudosEfectivoRc = Number(rcRow?.[0]?.total || 0);
    } catch {
      recaudosEfectivoRc = 0;
    }

    // Traslados / Consignaciones salidas de esta cuenta PUC
    let trasladosSalida = 0;
    try {
      const trsRow: Array<{ total: string }> = await this.dataSource.query(
        `SELECT COALESCE(SUM(monto), 0) AS total
         FROM contabilidad.teso_traslados_fondos
         WHERE empresa_id = $1 AND cuenta_origen_id = $2 AND estado = 'CONTABILIZADO'
           AND fecha_traslado >= $3 AND fecha_traslado <= $4`,
        [empresaId, turno.caja_mayor.cuenta_puc_id, fechaDesde, fechaHasta],
      );
      trasladosSalida = Number(trsRow?.[0]?.total || 0);
    } catch {
      trasladosSalida = 0;
    }

    const efectivoEsperado = Number(
      (Number(turno.base_inicial || 0) + ventasEfectivo + recaudosEfectivoRc - trasladosSalida).toFixed(2),
    );

    return {
      turno,
      resumen_calculado: {
        base_inicial: Number(turno.base_inicial || 0),
        total_ventas_efectivo: Number(ventasEfectivo.toFixed(2)),
        total_ventas_transferencia: Number(ventasTransf.toFixed(2)),
        total_ventas_tarjeta: Number(ventasTarjeta.toFixed(2)),
        total_recaudos_rc: Number(recaudosEfectivoRc.toFixed(2)),
        total_traslados_salidas: Number(trasladosSalida.toFixed(2)),
        efectivo_esperado: efectivoEsperado,
      },
    };
  }

  async cerrarTurno(empresaId: string, turnoId: string, dto: CerrarTurnoCajaDto, usuario?: any) {
    const info = await this.obtenerResumenTurno(empresaId, turnoId);
    const turno = info.turno;
    if (turno.estado === 'CERRADO') {
      throw new BadRequestException(`El turno ${turno.codigo_turno} ya fue cerrado.`);
    }

    const calc = info.resumen_calculado;
    const efecContado = Number(dto.efectivo_contado);
    const tarjContada = Number(dto.tarjeta_contada ?? calc.total_ventas_tarjeta);
    const transfContada = Number(dto.transferencia_contada ?? calc.total_ventas_transferencia);

    const diffEfectivo = efecContado - calc.efectivo_esperado;
    const diffTarj = tarjContada - calc.total_ventas_tarjeta;
    const diffTransf = transfContada - calc.total_ventas_transferencia;
    const diferencia = Number((diffEfectivo + diffTarj + diffTransf).toFixed(2));

    let resultado: 'CUADRADO' | 'SOBRANTE' | 'FALTANTE' = 'CUADRADO';
    if (diferencia > 0.01) resultado = 'SOBRANTE';
    else if (diferencia < -0.01) resultado = 'FALTANTE';

    let asientoCierreId: string | null = null;
    if (Math.abs(diffEfectivo) >= 0.5) {
      const esSobrante = diffEfectivo > 0;
      const ctaAjuste = await this.pucRepo.findOne({
        where: {
          empresa_id: empresaId,
          codigo: esSobrante ? '429553' : '136530',
          permite_movimiento: true,
        },
      }) || await this.pucRepo.findOne({
        where: {
          empresa_id: empresaId,
          codigo: esSobrante ? '4295' : '1365',
          permite_movimiento: true,
        },
      });

      if (ctaAjuste) {
        const valor = Math.abs(Number(diffEfectivo.toFixed(2)));
        const asiento = await this.asientosService.create({
          empresa_id: empresaId,
          tipo_comprobante: TipoComprobante.AJU,
          fecha_contable: dto.fecha_cierre,
          glosa_general: `Ajuste Arqueo Z ${turno.codigo_turno} (${esSobrante ? 'Sobrante' : 'Faltante'})`,
          origen_sistema: 'TESORERIA',
          origen_documento_tipo: 'CIERRE_TURNO_CAJA',
          origen_documento_id: turno.id,
          created_by: usuario?.id || usuario?.sub,
          lineas: esSobrante
            ? [
                { cuenta_id: turno.caja_mayor.cuenta_puc_id, debito: valor, credito: 0, glosa_detalle: `Sobrante ${turno.codigo_turno}` },
                { cuenta_id: ctaAjuste.id, debito: 0, credito: valor, glosa_detalle: `Sobrante en cuadre de caja` },
              ]
            : [
                { cuenta_id: ctaAjuste.id, debito: valor, credito: 0, glosa_detalle: `Faltante en cuadre ${turno.codigo_turno}` },
                { cuenta_id: turno.caja_mayor.cuenta_puc_id, debito: 0, credito: valor, glosa_detalle: `Ajuste salida efectivo faltante` },
              ],
        });
        asientoCierreId = asiento.id;
      }
    }

    turno.fecha_cierre = dto.fecha_cierre;
    turno.total_ventas_efectivo = calc.total_ventas_efectivo;
    turno.total_ventas_transferencia = calc.total_ventas_transferencia;
    turno.total_ventas_tarjeta = calc.total_ventas_tarjeta;
    turno.total_recaudos_rc = calc.total_recaudos_rc;
    turno.total_traslados_salidas = calc.total_traslados_salidas;
    turno.efectivo_esperado = calc.efectivo_esperado;
    turno.efectivo_contado = efecContado;
    turno.tarjeta_contada = tarjContada;
    turno.transferencia_contada = transfContada;
    turno.diferencia_total = diferencia;
    turno.resultado = resultado;
    turno.desglose_denominaciones = dto.desglose_denominaciones || null;
    turno.observaciones_cierre = dto.observaciones_cierre || null;
    turno.asiento_cierre_id = asientoCierreId;
    turno.estado = 'CERRADO';

    const guardado = await this.turnoRepo.save(turno);

    await this.auditoriaService
      .registrarLog({
        empresa_id: empresaId,
        usuario_id: usuario?.id || usuario?.sub || null,
        usuario_email: usuario?.email || 'sistema@pacyolo.com',
        accion: 'CERRAR_TURNO_CAJA_MAYOR',
        modulo: 'TESORERIA',
        entidad_id: guardado.id,
        datos_nuevos: { codigo_turno: turno.codigo_turno, resultado, diferencia, efectivo_contado: efecContado },
      })
      .catch(() => null);

    return guardado;
  }

  // =========================================================================
  // 3. TRASLADOS Y CONSIGNACIONES ENTRE CUENTAS PROPIAS (CAJA <-> BANCO)
  // =========================================================================

  async listarTraslados(empresaId: string) {
    return await this.trasladoRepo.find({
      where: { empresa_id: empresaId },
      relations: { cuenta_origen: true, cuenta_destino: true, asiento: true },
      order: { fecha_traslado: 'DESC', created_at: 'DESC' },
    });
  }

  async crearTraslado(empresaId: string, dto: CreateTrasladoFondoDto, usuario?: any) {
    if (dto.cuenta_origen_id === dto.cuenta_destino_id) {
      throw new BadRequestException('La cuenta origen y destino no pueden ser la misma.');
    }
    const origen = await this.pucRepo.findOne({
      where: { id: dto.cuenta_origen_id, empresa_id: empresaId, permite_movimiento: true },
    });
    const destino = await this.pucRepo.findOne({
      where: { id: dto.cuenta_destino_id, empresa_id: empresaId, permite_movimiento: true },
    });
    if (!origen || !destino) {
      throw new BadRequestException('Tanto la cuenta origen como la destino deben ser auxiliares PUC válidas.');
    }

    const seq = (await this.trasladoRepo.count({ where: { empresa_id: empresaId } })) + 1;
    const codigo = `TRS-${String(seq).padStart(4, '0')}`;
    const monto = Number(Number(dto.monto).toFixed(2));

    const asiento = await this.asientosService.create({
      empresa_id: empresaId,
      tipo_comprobante: TipoComprobante.AJU,
      fecha_contable: dto.fecha_traslado,
      glosa_general: `Traslado / Consignación ${codigo}: ${origen.codigo} → ${destino.codigo} (${dto.concepto})`,
      origen_sistema: 'TESORERIA',
      origen_documento_tipo: 'TRASLADO_FONDOS',
      origen_documento_id: `TRS-${empresaId}-${seq}`,
      created_by: usuario?.id || usuario?.sub,
      lineas: [
        {
          cuenta_id: destino.id,
          debito: monto,
          credito: 0,
          glosa_detalle: `Ingreso por traslado ${codigo} - ${dto.concepto}`,
          documento_referencia: dto.referencia || codigo,
        },
        {
          cuenta_id: origen.id,
          debito: 0,
          credito: monto,
          glosa_detalle: `Salida por traslado ${codigo} - ${dto.concepto}`,
          documento_referencia: dto.referencia || codigo,
        },
      ],
    });

    const traslado = this.trasladoRepo.create({
      empresa_id: empresaId,
      codigo_traslado: codigo,
      fecha_traslado: dto.fecha_traslado,
      cuenta_origen_id: origen.id,
      cuenta_destino_id: destino.id,
      monto,
      referencia: dto.referencia || null,
      concepto: dto.concepto.trim(),
      asiento_id: asiento.id,
      estado: 'CONTABILIZADO',
      creado_por_id: usuario?.id || usuario?.sub || null,
    });
    const guardado = await this.trasladoRepo.save(traslado);

    await this.auditoriaService
      .registrarLog({
        empresa_id: empresaId,
        usuario_id: usuario?.id || usuario?.sub || null,
        usuario_email: usuario?.email || 'sistema@pacyolo.com',
        accion: 'TRASLADO_FONDOS_TESORERIA',
        modulo: 'TESORERIA',
        entidad_id: guardado.id,
        datos_nuevos: { codigo, monto, origen: origen.codigo, destino: destino.codigo },
      })
      .catch(() => null);

    return guardado;
  }

  async anularTraslado(empresaId: string, id: string, motivo: string, usuario?: any) {
    const t = await this.trasladoRepo.findOne({ where: { id, empresa_id: empresaId } });
    if (!t) throw new NotFoundException('Traslado no encontrado.');
    if (t.estado === 'ANULADO') throw new BadRequestException('El traslado ya está anulado.');
    if (t.asiento_id) {
      await this.asientosService.anular(t.asiento_id, motivo, usuario?.id || usuario?.sub, true);
    }
    t.estado = 'ANULADO';
    return await this.trasladoRepo.save(t);
  }
}
