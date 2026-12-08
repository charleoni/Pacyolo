import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, Like } from 'typeorm';
import {
  CuentaPorCobrar,
  EstadoCuentaPorCobrar,
} from './entities/cuenta-por-cobrar.entity.js';
import { RecaudoCxc } from './entities/recaudo-cxc.entity.js';
import { AnticipoCliente } from './entities/anticipo-cliente.entity.js';
import { Tercero } from '../terceros/entities/tercero.entity.js';
import { PucCuenta, ClaseCuenta } from '../puc/entities/puc.entity.js';
import { AsientosService } from '../asientos/asientos.service.js';
import { AuditoriaService } from '../auditoria/auditoria.service.js';
import { TipoComprobante } from '../asientos/entities/asiento.entity.js';
import { RegistrarRecaudoDto, RegistrarRecaudoMultipleDto, CreateAnticipoClienteDto, CruzarAnticipoCxcDto } from './dto/cxc.dto.js';

@Injectable()
export class CxcService {
  constructor(
    @InjectRepository(CuentaPorCobrar)
    private readonly cxcRepo: Repository<CuentaPorCobrar>,
    @InjectRepository(RecaudoCxc)
    private readonly recaudoRepo: Repository<RecaudoCxc>,
    @InjectRepository(Tercero)
    private readonly terceroRepo: Repository<Tercero>,
    @InjectRepository(PucCuenta)
    private readonly pucRepo: Repository<PucCuenta>,
    private readonly asientosService: AsientosService,
    private readonly auditoriaService: AuditoriaService,
    private readonly dataSource: DataSource,
    @Optional()
    @InjectRepository(AnticipoCliente)
    private readonly anticipoRepo?: Repository<AnticipoCliente>,
  ) {}

  async listarCartera(
    empresaId: string,
    search?: string,
    estado?: string,
  ): Promise<{
    items: CuentaPorCobrar[];
    resumen: {
      totalCartera: number;
      totalCorriente: number;
      totalVencido: number;
    };
  }> {
    const qb = this.cxcRepo
      .createQueryBuilder('c')
      .leftJoinAndSelect('c.tercero', 't')
      .leftJoinAndSelect('c.asiento', 'a')
      .leftJoinAndSelect('c.cuenta_activo', 'ca')
      .where('c.empresa_id = :empresaId', { empresaId });

    if (estado && estado !== 'TODOS') {
      qb.andWhere('c.estado = :estado', { estado });
    }

    if (search && search.trim()) {
      qb.andWhere(
        '(c.numero_factura ILIKE :search OR t.razon_social ILIKE :search OR t.numero_identificacion ILIKE :search)',
        { search: `%${search.trim()}%` },
      );
    }

    const items = await qb.orderBy('c.fecha_vencimiento', 'ASC').getMany();

    const hoy = new Date().toISOString().split('T')[0];
    let totalCartera = 0;
    let totalCorriente = 0;
    let totalVencido = 0;

    for (const item of items) {
      if (item.estado !== EstadoCuentaPorCobrar.ANULADA) {
        const saldo = Number(item.saldo_pendiente || 0);
        totalCartera += saldo;
        if (item.fecha_vencimiento < hoy && saldo > 0) {
          totalVencido += saldo;
        } else {
          totalCorriente += saldo;
        }
      }
    }

    return {
      items,
      resumen: {
        totalCartera: Number(totalCartera.toFixed(2)),
        totalCorriente: Number(totalCorriente.toFixed(2)),
        totalVencido: Number(totalVencido.toFixed(2)),
      },
    };
  }

  async registrarRecaudo(
    empresaId: string,
    dto: RegistrarRecaudoDto,
    usuario?: any,
  ): Promise<RecaudoCxc> {
    const cxc = await this.cxcRepo.findOne({
      where: { id: dto.cuenta_por_cobrar_id, empresa_id: empresaId },
      relations: { tercero: true, cuenta_activo: true },
    });

    if (!cxc) {
      throw new NotFoundException(`La cuenta por cobrar no existe.`);
    }

    if (cxc.estado === EstadoCuentaPorCobrar.COBRADA_TOTAL || cxc.estado === EstadoCuentaPorCobrar.ANULADA) {
      throw new BadRequestException(`La factura ya se encuentra totalmente recaudada o anulada.`);
    }

    const monto = Number(dto.monto_recaudo);
    const descuento = Number(dto.descuento_pronto_pago || 0);
    const totalAbono = Number((monto + descuento).toFixed(2));
    const saldoActual = Number(cxc.saldo_pendiente);

    if (totalAbono > saldoActual + 0.01) {
      throw new BadRequestException(
        `El total abonado ($${totalAbono.toLocaleString()} = Recaudo $${monto.toLocaleString()} + Descuento $${descuento.toLocaleString()}) supera el saldo pendiente ($${saldoActual.toLocaleString()}).`,
      );
    }

    const cuentaBanco = await this.pucRepo.findOne({
      where: { id: dto.cuenta_banco_id, empresa_id: empresaId },
    });
    if (!cuentaBanco) {
      throw new NotFoundException(`La cuenta auxiliar de Caja/Banco no existe.`);
    }

    // 1. Contabilizar Comprobante de Ingreso (ING)
    const lineasAsiento: any[] = [
      {
        cuenta_id: cuentaBanco.id,
        tercero_id: cxc.tercero_id,
        debito: monto,
        credito: 0,
        glosa_detalle: `Ingreso a ${cuentaBanco.nombre} por recaudo ${cxc.numero_factura}`,
      },
    ];

    if (descuento > 0) {
      const cuentaDescuento = await this.buscarCuentaPuc(
        empresaId,
        ['530535', '5305', '53'],
        ClaseCuenta.GASTO,
      );
      lineasAsiento.push({
        cuenta_id: cuentaDescuento.id,
        tercero_id: cxc.tercero_id,
        debito: descuento,
        credito: 0,
        glosa_detalle: `Descuento financiero por pronto pago factura ${cxc.numero_factura}`,
      });
    }

    lineasAsiento.push({
      cuenta_id: cxc.cuenta_activo_id,
      tercero_id: cxc.tercero_id,
      debito: 0,
      credito: totalAbono,
      glosa_detalle: `Abono a cartera clientes factura ${cxc.numero_factura}`,
    });

    const asiento = await this.asientosService.create({
      empresa_id: empresaId,
      tipo_comprobante: TipoComprobante.ING,
      fecha_contable: dto.fecha_recaudo,
      origen_sistema: 'CXC',
      origen_documento_tipo: 'RECAUDO_CARTERA',
      origen_documento_id: cxc.id,
      glosa_general: `Recaudo de cartera factura ${cxc.numero_factura} - ${cxc.tercero?.razon_social}${
        descuento > 0 ? ` (Dcto Pronto Pago: $${descuento})` : ''
      }`,
      lineas: lineasAsiento,
    });

    // 2. Registrar el Recaudo con consecutivo oficial RC-XXXX
    const seqRc = (await this.recaudoRepo.count({ where: { empresa_id: empresaId } })) + 1;
    const numeroRecibo = `RC-${String(seqRc).padStart(4, '0')}`;

    const recaudo = this.recaudoRepo.create({
      empresa_id: empresaId,
      cuenta_por_cobrar_id: cxc.id,
      asiento_id: asiento.id,
      cuenta_banco_id: cuentaBanco.id,
      numero_recibo: numeroRecibo,
      monto_recaudo: monto,
      descuento_pronto_pago: descuento,
      fecha_recaudo: dto.fecha_recaudo,
      metodo_recaudo: dto.metodo_recaudo,
      referencia_transaccion: dto.referencia_transaccion || numeroRecibo,
      origen_sistema: 'CXC_PACYOLO',
      origen_documento_id: cxc.id,
      estado: 'APLICADO',
      glosa: dto.glosa || `Recibo de caja ${numeroRecibo} - factura ${cxc.numero_factura}`,
    });
    const recaudoGuardado = await this.recaudoRepo.save(recaudo);

    // 3. Actualizar saldo y estado de cartera
    const nuevoSaldo = Math.max(0, Number((saldoActual - totalAbono).toFixed(2)));
    cxc.saldo_pendiente = nuevoSaldo;
    cxc.estado = nuevoSaldo <= 0.01 ? EstadoCuentaPorCobrar.COBRADA_TOTAL : EstadoCuentaPorCobrar.COBRADA_PARCIAL;
    await this.cxcRepo.save(cxc);

    // 4. Auditoría inmutable
    try {
      await this.auditoriaService.registrarLog({
        empresa_id: empresaId,
        usuario_id: usuario?.id,
        usuario_email: usuario?.email || 'sistema',
        accion: 'REGISTRAR_RECAUDO_CXC',
        modulo: 'CXC',
        entidad_id: recaudoGuardado.id,
        datos_nuevos: {
          numero_factura: cxc.numero_factura,
          cliente: cxc.tercero?.razon_social,
          monto_recaudo: monto,
          descuento_pronto_pago: descuento,
          total_abonado: totalAbono,
          nuevo_saldo: nuevoSaldo,
          asiento_id: asiento.id,
        },
      });
    } catch (e) {
      // ignore
    }

    return recaudoGuardado;
  }

  async listarTodosRecaudos(empresaId: string, fechaInicio?: string, fechaFin?: string): Promise<RecaudoCxc[]> {
    const qb = this.recaudoRepo
      .createQueryBuilder('r')
      .leftJoinAndSelect('r.cuenta_por_cobrar', 'cxc')
      .leftJoinAndSelect('cxc.tercero', 't')
      .leftJoinAndSelect('r.cuenta_banco', 'cb')
      .leftJoinAndSelect('r.asiento', 'a')
      .leftJoinAndSelect('a.lineas', 'al')
      .leftJoinAndSelect('al.cuenta', 'alc')
      .where('r.empresa_id = :empresaId', { empresaId });

    if (fechaInicio) qb.andWhere('r.fecha_recaudo >= :fechaInicio', { fechaInicio });
    if (fechaFin) qb.andWhere('r.fecha_recaudo <= :fechaFin', { fechaFin });

    return await qb.orderBy('r.fecha_recaudo', 'DESC').addOrderBy('r.created_at', 'DESC').getMany();
  }

  async listarRecaudosPorFactura(empresaId: string, cxcId: string): Promise<RecaudoCxc[]> {
    return await this.recaudoRepo.find({
      where: { empresa_id: empresaId, cuenta_por_cobrar_id: cxcId },
      relations: { cuenta_banco: true, asiento: true },
      order: { fecha_recaudo: 'DESC' },
    });
  }

  async anularRecaudo(empresaId: string, recaudoId: string, motivo: string, usuario?: any): Promise<void> {
    const recaudo = await this.recaudoRepo.findOne({
      where: { id: recaudoId, empresa_id: empresaId },
      relations: { cuenta_por_cobrar: true },
    });

    if (!recaudo) {
      throw new NotFoundException(`El recibo de recaudo no existe.`);
    }

    // Anular asiento
    if (recaudo.asiento_id) {
      try {
        await this.asientosService.anular(recaudo.asiento_id, motivo, usuario?.id, true);
      } catch (e) {
        // ignore
      }
    }

    // Reintegrar saldo a cartera
    const cxc = recaudo.cuenta_por_cobrar;
    if (cxc) {
      const nuevoSaldo = Number(cxc.saldo_pendiente) + Number(recaudo.monto_recaudo);
      cxc.saldo_pendiente = Number(nuevoSaldo.toFixed(2));
      cxc.estado = cxc.saldo_pendiente >= Number(cxc.total_factura) - 0.01
        ? EstadoCuentaPorCobrar.PENDIENTE
        : EstadoCuentaPorCobrar.COBRADA_PARCIAL;
      await this.cxcRepo.save(cxc);
    }

    // Eliminar recaudo anulado
    await this.recaudoRepo.remove(recaudo);

    // Auditoría
    try {
      await this.auditoriaService.registrarLog({
        empresa_id: empresaId,
        usuario_id: usuario?.id,
        usuario_email: usuario?.email || 'sistema',
        accion: 'ANULAR_RECAUDO_CXC',
        modulo: 'CXC',
        entidad_id: recaudoId,
        datos_nuevos: { motivo, monto: recaudo.monto_recaudo, factura: cxc?.numero_factura },
      });
    } catch (e) {
      // ignore
    }
  }

  async obtenerEstadoCuentaCliente(empresaId: string, clienteId: string): Promise<any> {
    const cliente = await this.terceroRepo.findOne({
      where: { id: clienteId, empresa_id: empresaId },
    });
    if (!cliente) {
      throw new NotFoundException(`El cliente no existe.`);
    }

    const facturas = await this.cxcRepo.find({
      where: { empresa_id: empresaId, tercero_id: clienteId },
      order: { fecha_emision: 'DESC' },
    });

    const hoy = new Date().toISOString().split('T')[0];
    let totalFacturado = 0;
    let totalSaldo = 0;
    let totalVencido = 0;

    const facturasDetalle = facturas.map((f) => {
      const saldo = Number(f.saldo_pendiente || 0);
      const total = Number(f.total_factura || 0);
      totalFacturado += total;
      totalSaldo += saldo;

      const diasMora = f.fecha_vencimiento < hoy && saldo > 0
        ? Math.floor((new Date(hoy).getTime() - new Date(f.fecha_vencimiento).getTime()) / (1000 * 3600 * 24))
        : 0;

      if (diasMora > 0) {
        totalVencido += saldo;
      }

      return {
        ...f,
        dias_mora: diasMora,
      };
    });

    return {
      cliente,
      total_facturado: Number(totalFacturado.toFixed(2)),
      total_saldo: Number(totalSaldo.toFixed(2)),
      total_vencido: Number(totalVencido.toFixed(2)),
      facturas: facturasDetalle,
    };
  }

  async obtenerExtractoCliente(empresaId: string, clienteId: string): Promise<any> {
    const cliente = await this.terceroRepo.findOne({
      where: { id: clienteId, empresa_id: empresaId },
    });
    if (!cliente) {
      throw new NotFoundException(`El cliente no existe.`);
    }

    const facturas = await this.cxcRepo.find({
      where: { empresa_id: empresaId, tercero_id: clienteId },
    });

    const recaudos = await this.recaudoRepo
      .createQueryBuilder('r')
      .innerJoin('r.cuenta_por_cobrar', 'c')
      .where('r.empresa_id = :empresaId AND c.tercero_id = :clienteId', { empresaId, clienteId })
      .getMany();

    const movimientos: {
      fecha: string;
      tipo: 'CARGO' | 'ABONO';
      documento: string;
      glosa: string;
      debito: number;
      credito: number;
      saldo: number;
    }[] = [];

    for (const f of facturas) {
      movimientos.push({
        fecha: f.fecha_emision,
        tipo: 'CARGO',
        documento: f.numero_factura,
        glosa: f.observaciones || `Factura de venta ${f.numero_factura}`,
        debito: Number(f.total_factura),
        credito: 0,
        saldo: 0,
      });
    }

    for (const r of recaudos) {
      movimientos.push({
        fecha: r.fecha_recaudo,
        tipo: 'ABONO',
        documento: r.referencia_transaccion || 'REC-CAJA',
        glosa: r.glosa || 'Recaudo de cartera',
        debito: 0,
        credito: Number(r.monto_recaudo),
        saldo: 0,
      });
    }

    movimientos.sort((a, b) => (a.fecha > b.fecha ? 1 : -1));

    let saldoAcumulado = 0;
    for (const mov of movimientos) {
      saldoAcumulado += mov.debito - mov.credito;
      mov.saldo = Number(saldoAcumulado.toFixed(2));
    }

    return {
      cliente,
      saldo_actual: Number(saldoAcumulado.toFixed(2)),
      movimientos,
    };
  }

  async obtenerMatrizEdadesCartera(empresaId: string): Promise<any> {
    const facturas = await this.cxcRepo.find({
      where: { empresa_id: empresaId },
      relations: { tercero: true },
      order: { fecha_vencimiento: 'ASC' },
    });

    const hoy = new Date().toISOString().split('T')[0];
    const porCliente = new Map<string, any>();

    let totalGlobalCorriente = 0;
    let totalGlobal1a30 = 0;
    let totalGlobal31a60 = 0;
    let totalGlobal61a90 = 0;
    let totalGlobalMas90 = 0;
    let totalGlobalCartera = 0;

    for (const f of facturas) {
      if (f.estado === EstadoCuentaPorCobrar.ANULADA || Number(f.saldo_pendiente) <= 0.01) {
        continue;
      }

      const saldo = Number(f.saldo_pendiente);
      const clienteId = f.tercero_id;
      const clienteNombre = f.tercero?.razon_social || 'Cliente';
      const clienteNit = f.tercero?.numero_identificacion || '';

      if (!porCliente.has(clienteId)) {
        porCliente.set(clienteId, {
          cliente_id: clienteId,
          razon_social: clienteNombre,
          nit: clienteNit,
          corriente: 0,
          dias_1_30: 0,
          dias_31_60: 0,
          dias_61_90: 0,
          mas_90: 0,
          total: 0,
        });
      }

      const fila = porCliente.get(clienteId);
      fila.total += saldo;
      totalGlobalCartera += saldo;

      if (f.fecha_vencimiento >= hoy) {
        fila.corriente += saldo;
        totalGlobalCorriente += saldo;
      } else {
        const dias = Math.floor(
          (new Date(hoy).getTime() - new Date(f.fecha_vencimiento).getTime()) / (1000 * 3600 * 24),
        );
        if (dias <= 30) {
          fila.dias_1_30 += saldo;
          totalGlobal1a30 += saldo;
        } else if (dias <= 60) {
          fila.dias_31_60 += saldo;
          totalGlobal31a60 += saldo;
        } else if (dias <= 90) {
          fila.dias_61_90 += saldo;
          totalGlobal61a90 += saldo;
        } else {
          fila.mas_90 += saldo;
          totalGlobalMas90 += saldo;
        }
      }
    }

    const filas = Array.from(porCliente.values()).map((f) => ({
      ...f,
      corriente: Number(f.corriente.toFixed(2)),
      dias_1_30: Number(f.dias_1_30.toFixed(2)),
      dias_31_60: Number(f.dias_31_60.toFixed(2)),
      dias_61_90: Number(f.dias_61_90.toFixed(2)),
      mas_90: Number(f.mas_90.toFixed(2)),
      total: Number(f.total.toFixed(2)),
    }));

    return {
      totales: {
        corriente: Number(totalGlobalCorriente.toFixed(2)),
        dias_1_30: Number(totalGlobal1a30.toFixed(2)),
        dias_31_60: Number(totalGlobal31a60.toFixed(2)),
        dias_61_90: Number(totalGlobal61a90.toFixed(2)),
        mas_90: Number(totalGlobalMas90.toFixed(2)),
        total: Number(totalGlobalCartera.toFixed(2)),
      },
      clientes: filas,
    };
  }

  // =========================================================================
  // ANTICIPOS DE CLIENTES (PUC 280505) & CRUCE CONTRA CARTERA CXC
  // =========================================================================

  async listarAnticipos(empresaId: string): Promise<AnticipoCliente[]> {
    if (!this.anticipoRepo) return [];
    return await this.anticipoRepo.find({
      where: { empresa_id: empresaId },
      relations: { tercero: true, cuenta_banco: true, cuenta_anticipo: true, asiento_ingreso: true },
      order: { created_at: 'DESC' },
    });
  }

  async crearAnticipoCliente(empresaId: string, dto: CreateAnticipoClienteDto, usuario?: any): Promise<AnticipoCliente> {
    if (!this.anticipoRepo) throw new BadRequestException('Módulo de anticipos de clientes no inicializado.');
    const tercero = await this.terceroRepo.findOne({ where: { id: dto.tercero_id, empresa_id: empresaId } });
    if (!tercero) throw new NotFoundException('El cliente seleccionado no existe en esta empresa.');

    const ctaBanco = await this.pucRepo.findOne({ where: { id: dto.cuenta_banco_id, empresa_id: empresaId, permite_movimiento: true } });
    if (!ctaBanco) throw new BadRequestException('La cuenta de Caja/Banco receptora no es auxiliar válida.');

    const ctaAnticipo = dto.cuenta_anticipo_id
      ? await this.pucRepo.findOne({ where: { id: dto.cuenta_anticipo_id, empresa_id: empresaId, permite_movimiento: true } })
      : await this.buscarCuentaPuc(empresaId, ['280505', '2805', '28'], ClaseCuenta.PASIVO);
    if (!ctaAnticipo) throw new BadRequestException('No se encontró cuenta PUC auxiliar 280505 de Anticipos de Clientes.');

    const seq = (await this.anticipoRepo.count({ where: { empresa_id: empresaId } })) + 1;
    const numeroAnticipo = `ANC-${String(seq).padStart(4, '0')}`;

    const asiento = await this.asientosService.create({
      empresa_id: empresaId,
      tipo_comprobante: TipoComprobante.ING,
      fecha_contable: dto.fecha_anticipo,
      glosa_general: `Anticipo recibido de cliente ${numeroAnticipo} - ${tercero.razon_social || tercero.nombre_completo}`,
      origen_sistema: 'CXC',
      origen_documento_tipo: 'ANTICIPO_CLIENTE',
      origen_documento_id: `ANC-${empresaId}-${seq}`,
      created_by: usuario?.id || usuario?.sub,
      lineas: [
        {
          cuenta_id: ctaBanco.id,
          tercero_id: tercero.id,
          debito: Number(dto.monto),
          credito: 0,
          glosa_detalle: `Ingreso anticipo ${numeroAnticipo}`,
          documento_referencia: dto.referencia_pago || numeroAnticipo,
        },
        {
          cuenta_id: ctaAnticipo.id,
          tercero_id: tercero.id,
          debito: 0,
          credito: Number(dto.monto),
          glosa_detalle: `Anticipo recibido de cliente ${numeroAnticipo}`,
          documento_referencia: dto.referencia_pago || numeroAnticipo,
        },
      ],
    });

    const entity = this.anticipoRepo.create({
      empresa_id: empresaId,
      numero_anticipo: numeroAnticipo,
      tercero_id: tercero.id,
      cuenta_banco_id: ctaBanco.id,
      cuenta_anticipo_id: ctaAnticipo.id,
      asiento_ingreso_id: asiento.id,
      fecha_anticipo: dto.fecha_anticipo,
      monto_original: Number(dto.monto),
      saldo_disponible: Number(dto.monto),
      referencia_pago: dto.referencia_pago || null,
      observaciones: dto.observaciones || null,
      estado: 'DISPONIBLE',
      creado_por_id: usuario?.id || usuario?.sub || null,
    });
    const guardado = await this.anticipoRepo.save(entity);

    try {
      await this.auditoriaService.registrarLog({
        empresa_id: empresaId,
        usuario_id: usuario?.id,
        usuario_email: usuario?.email || 'sistema',
        accion: 'CREAR_ANTICIPO_CLIENTE',
        modulo: 'CXC',
        entidad_id: guardado.id,
        datos_nuevos: { numero_anticipo: numeroAnticipo, monto: dto.monto, cliente: tercero.nombre_completo },
      });
    } catch {
      // ignore
    }
    return guardado;
  }

  async cruzarAnticipoConCxc(empresaId: string, anticipoId: string, dto: CruzarAnticipoCxcDto, usuario?: any) {
    if (!this.anticipoRepo) throw new BadRequestException('Módulo de anticipos no disponible.');
    const anticipo = await this.anticipoRepo.findOne({ where: { id: anticipoId, empresa_id: empresaId }, relations: { tercero: true } });
    if (!anticipo) throw new NotFoundException('Anticipo de cliente no encontrado.');
    if (anticipo.estado === 'ANULADO' || Number(anticipo.saldo_disponible) <= 0) {
      throw new BadRequestException('El anticipo no tiene saldo disponible para cruzar.');
    }

    const cxc = await this.cxcRepo.findOne({ where: { id: dto.cuenta_por_cobrar_id, empresa_id: empresaId }, relations: { tercero: true } });
    if (!cxc) throw new NotFoundException('Factura CxC no encontrada.');
    if (cxc.tercero_id !== anticipo.tercero_id) {
      throw new BadRequestException('El anticipo y la factura CxC deben pertenecer al mismo cliente.');
    }
    if (cxc.estado === EstadoCuentaPorCobrar.ANULADA || Number(cxc.saldo_pendiente) <= 0) {
      throw new BadRequestException('La factura CxC no tiene saldo pendiente por cruzar.');
    }

    const monto = Number(Number(dto.monto_aplicar).toFixed(2));
    if (monto > Number(anticipo.saldo_disponible) + 0.01) {
      throw new BadRequestException('El monto excede el saldo disponible del anticipo.');
    }
    if (monto > Number(cxc.saldo_pendiente) + 0.01) {
      throw new BadRequestException('El monto excede el saldo pendiente de la factura CxC.');
    }

    await this.asientosService.create({
      empresa_id: empresaId,
      tipo_comprobante: TipoComprobante.AJU,
      fecha_contable: dto.fecha_cruce,
      glosa_general: `Cruce Anticipo Cliente ${anticipo.numero_anticipo} vs Factura ${cxc.numero_factura}`,
      origen_sistema: 'CXC',
      origen_documento_tipo: 'CRUCE_ANTICIPO_CXC',
      origen_documento_id: `CRU-CXC-${anticipo.id}-${cxc.id}-${Date.now()}`,
      created_by: usuario?.id || usuario?.sub,
      lineas: [
        {
          cuenta_id: anticipo.cuenta_anticipo_id,
          tercero_id: anticipo.tercero_id,
          debito: monto,
          credito: 0,
          glosa_detalle: `Aplicación anticipo ${anticipo.numero_anticipo}`,
          documento_referencia: cxc.numero_factura,
        },
        {
          cuenta_id: cxc.cuenta_activo_id,
          tercero_id: cxc.tercero_id,
          debito: 0,
          credito: monto,
          glosa_detalle: `Abono cartera Fac ${cxc.numero_factura} por anticipo`,
          documento_referencia: anticipo.numero_anticipo,
        },
      ],
    });

    anticipo.saldo_disponible = Math.max(0, Number((Number(anticipo.saldo_disponible) - monto).toFixed(2)));
    anticipo.estado = anticipo.saldo_disponible === 0 ? 'APLICADO_TOTAL' : 'APLICADO_PARCIAL';
    await this.anticipoRepo.save(anticipo);

    cxc.saldo_pendiente = Math.max(0, Number((Number(cxc.saldo_pendiente) - monto).toFixed(2)));
    cxc.estado = cxc.saldo_pendiente <= 0.01 ? EstadoCuentaPorCobrar.COBRADA_TOTAL : EstadoCuentaPorCobrar.COBRADA_PARCIAL;
    await this.cxcRepo.save(cxc);

    return { anticipo, cuenta_por_cobrar: cxc, monto_cruzado: monto };
  }

  async anularAnticipoCliente(empresaId: string, id: string, motivo: string, usuario?: any): Promise<AnticipoCliente> {
    if (!this.anticipoRepo) throw new BadRequestException('Módulo de anticipos no disponible.');
    const ant = await this.anticipoRepo.findOne({ where: { id, empresa_id: empresaId } });
    if (!ant) throw new NotFoundException('Anticipo no encontrado.');
    if (ant.estado === 'ANULADO') throw new BadRequestException('El anticipo ya está anulado.');
    if (Number(ant.saldo_disponible) < Number(ant.monto_original) - 0.01) {
      throw new BadRequestException(
        'Bloqueo LIFO (Pilar 5): No es posible anular un anticipo que ya fue aplicado parcial o totalmente contra facturas.',
      );
    }
    if (ant.asiento_ingreso_id) {
      await this.asientosService.anular(ant.asiento_ingreso_id, motivo, usuario?.id, true);
    }
    ant.saldo_disponible = 0;
    ant.estado = 'ANULADO';
    return await this.anticipoRepo.save(ant);
  }

  private async buscarCuentaPuc(
    empresaId: string,
    codigosPrioritarios: (string | null | undefined)[],
    clasePreferida?: ClaseCuenta,
  ): Promise<PucCuenta> {
    const limpios = codigosPrioritarios.filter((c): c is string => !!c && c.trim().length > 0);
    for (const cod of limpios) {
      let c = await this.pucRepo.findOne({
        where: { empresa_id: empresaId, codigo: cod.trim(), permite_movimiento: true },
      });
      if (c) return c;

      c = await this.pucRepo.findOne({
        where: { empresa_id: empresaId, codigo: Like(`${cod.trim()}%`), permite_movimiento: true },
        order: { codigo: 'ASC' },
      });
      if (c) return c;
    }

    if (clasePreferida) {
      const c = await this.pucRepo.findOne({
        where: { empresa_id: empresaId, clase: clasePreferida, permite_movimiento: true },
        order: { codigo: 'ASC' },
      });
      if (c) return c;
    }

    throw new BadRequestException(
      `No se encontró una cuenta contable auxiliar en el PUC para [${limpios.join(', ')}]. Verifique el catálogo de cuentas.`,
    );
  }

  // =========================================================================
  // SPRINT 22: RECAUDO MULTI-FACTURA EN 1 SOLO RECIBO DE CAJA (RC-XXXX)
  // =========================================================================

  async registrarRecaudoMultiple(
    empresaId: string,
    dto: RegistrarRecaudoMultipleDto,
    usuario?: any,
  ) {
    if (!dto.aplicaciones || dto.aplicaciones.length === 0) {
      throw new BadRequestException('Debe incluir al menos una factura a recaudar.');
    }

    const cliente = await this.terceroRepo.findOne({
      where: { id: dto.tercero_id, empresa_id: empresaId },
    });
    if (!cliente) {
      throw new NotFoundException(`Cliente '${dto.tercero_id}' no encontrado en la empresa.`);
    }

    const cuentaBanco = await this.pucRepo.findOne({
      where: { id: dto.cuenta_banco_id, empresa_id: empresaId },
    });
    if (!cuentaBanco) {
      throw new NotFoundException(`La cuenta auxiliar de Caja/Banco '${dto.cuenta_banco_id}' no existe.`);
    }

    const itemsValidados: Array<{
      cxc: CuentaPorCobrar;
      monto: number;
      descuento: number;
      totalAbono: number;
      saldoPrevio: number;
    }> = [];

    let totalEfectivoRecibido = 0;
    let totalDescuentoProntoPago = 0;

    for (const ap of dto.aplicaciones) {
      const cxc = await this.cxcRepo.findOne({
        where: { id: ap.cuenta_por_cobrar_id, empresa_id: empresaId },
        relations: { tercero: true },
      });
      if (!cxc) {
        throw new NotFoundException(`Cuenta por cobrar '${ap.cuenta_por_cobrar_id}' no encontrada.`);
      }
      if (cxc.tercero_id !== cliente.id) {
        throw new BadRequestException(`La factura ${cxc.numero_factura} no pertenece al cliente seleccionado.`);
      }
      if (cxc.estado === EstadoCuentaPorCobrar.COBRADA_TOTAL || cxc.estado === EstadoCuentaPorCobrar.ANULADA) {
        throw new BadRequestException(`La factura ${cxc.numero_factura} ya está pagada o anulada.`);
      }
      const monto = Number(ap.monto_recaudo || 0);
      const descuento = Number(ap.descuento_pronto_pago || 0);
      const totalAbono = Number((monto + descuento).toFixed(2));
      const saldoPrevio = Number(cxc.saldo_pendiente || 0);
      if (totalAbono <= 0 || totalAbono > saldoPrevio + 0.01) {
        throw new BadRequestException(
          `El abono ($${totalAbono}) para factura ${cxc.numero_factura} supera su saldo pendiente ($${saldoPrevio}).`,
        );
      }

      totalEfectivoRecibido = Number((totalEfectivoRecibido + monto).toFixed(2));
      totalDescuentoProntoPago = Number((totalDescuentoProntoPago + descuento).toFixed(2));
      itemsValidados.push({ cxc, monto, descuento, totalAbono, saldoPrevio });
    }

    const seqRc = (await this.recaudoRepo.count({ where: { empresa_id: empresaId } })) + 1;
    const numeroRecibo = `RC-${String(seqRc).padStart(4, '0')}`;
    const facturasLista = itemsValidados.map((i) => i.cxc.numero_factura).join(', ');

    const lineasAsiento: any[] = [
      {
        cuenta_id: cuentaBanco.id,
        tercero_id: cliente.id,
        debito: totalEfectivoRecibido,
        credito: 0,
        documento_referencia: numeroRecibo,
        glosa_detalle: `Recibo Consolidado ${numeroRecibo} (${facturasLista})`,
      },
    ];

    if (totalDescuentoProntoPago > 0) {
      const cuentaDesc = await this.buscarCuentaPuc(empresaId, ['530535', '5305', '53'], ClaseCuenta.GASTO);
      lineasAsiento.push({
        cuenta_id: cuentaDesc.id,
        tercero_id: cliente.id,
        debito: totalDescuentoProntoPago,
        credito: 0,
        documento_referencia: numeroRecibo,
        glosa_detalle: `Descuento pronto pago ${numeroRecibo}`,
      });
    }

    for (const item of itemsValidados) {
      lineasAsiento.push({
        cuenta_id: item.cxc.cuenta_activo_id,
        tercero_id: cliente.id,
        debito: 0,
        credito: item.totalAbono,
        documento_referencia: item.cxc.numero_factura,
        glosa_detalle: `Abono ${numeroRecibo} a factura ${item.cxc.numero_factura}`,
      });
    }

    const asiento = await this.asientosService.create({
      empresa_id: empresaId,
      tipo_comprobante: TipoComprobante.ING,
      fecha_contable: dto.fecha_recaudo,
      origen_sistema: 'CXC',
      origen_documento_tipo: 'RECAUDO_MULTI_FACTURA',
      origen_documento_id: cliente.id,
      glosa_general:
        dto.glosa ||
        `Recibo Consolidado ${numeroRecibo} - ${cliente.razon_social || cliente.nombre_completo} (${facturasLista})`,
      lineas: lineasAsiento,
    });

    const recaudosCreados: RecaudoCxc[] = [];
    for (const item of itemsValidados) {
      const rec = await this.recaudoRepo.save(
        this.recaudoRepo.create({
          empresa_id: empresaId,
          cuenta_por_cobrar_id: item.cxc.id,
          asiento_id: asiento.id,
          cuenta_banco_id: cuentaBanco.id,
          numero_recibo: numeroRecibo,
          es_multi_factura: true,
          monto_recaudo: item.monto,
          descuento_pronto_pago: item.descuento,
          fecha_recaudo: dto.fecha_recaudo,
          metodo_recaudo: dto.metodo_recaudo || 'EFECTIVO' as any,
          referencia_transaccion: dto.referencia_transaccion || numeroRecibo,
          origen_sistema: 'CXC_MULTI_RC',
          origen_documento_id: asiento.id,
          estado: 'APLICADO',
          glosa: `Recibo Consolidado ${numeroRecibo} aplicado a ${item.cxc.numero_factura}`,
        }),
      );
      recaudosCreados.push(rec);

      const nuevoSaldo = Math.max(0, Number((item.saldoPrevio - item.totalAbono).toFixed(2)));
      item.cxc.saldo_pendiente = nuevoSaldo;
      item.cxc.estado = nuevoSaldo <= 0.01 ? EstadoCuentaPorCobrar.COBRADA_TOTAL : EstadoCuentaPorCobrar.COBRADA_PARCIAL;
      await this.cxcRepo.save(item.cxc);
    }

    await this.auditoriaService
      .registrarLog({
        empresa_id: empresaId,
        usuario_id: usuario?.id,
        usuario_email: usuario?.email || 'sistema',
        accion: 'REGISTRAR_RECAUDO_MULTI_FACTURA',
        modulo: 'CXC',
        entidad_id: asiento.id,
        datos_nuevos: {
          numero_recibo: numeroRecibo,
          cliente: cliente.nombre_completo,
          facturas: facturasLista,
          total_recibido: totalEfectivoRecibido,
          total_descuento: totalDescuentoProntoPago,
          asiento_id: asiento.id,
        },
      })
      .catch(() => null);

    return {
      numero_recibo: numeroRecibo,
      asiento_id: asiento.id,
      numero_comprobante: asiento.numero_comprobante,
      fecha_recaudo: dto.fecha_recaudo,
      cliente: {
        id: cliente.id,
        numero_identificacion: cliente.numero_identificacion,
        nombre_completo: cliente.razon_social || cliente.nombre_completo,
      },
      cuenta_banco: `${cuentaBanco.codigo} - ${cuentaBanco.nombre}`,
      metodo_recaudo: dto.metodo_recaudo || 'EFECTIVO',
      total_recibido: totalEfectivoRecibido,
      total_descuento: totalDescuentoProntoPago,
      recaudos: recaudosCreados,
    };
  }
}
