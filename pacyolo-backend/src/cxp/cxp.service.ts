import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Not } from 'typeorm';
import { CuentaPorPagar, EstadoCuentaPorPagar } from './entities/cuenta-por-pagar.entity.js';
import { PagoCxp, MetodoPago } from './entities/pago-cxp.entity.js';
import { NotaCreditoCxp } from './entities/nota-credito-cxp.entity.js';
import { TipoPasivoObligacion } from '../parametros/entities/tipo-pasivo-obligacion.entity.js';
import { PucCuenta } from '../puc/entities/puc.entity.js';
import { Empresa } from '../empresas/entities/empresa.entity.js';
import { Tercero } from '../terceros/entities/tercero.entity.js';
import { MapeoService } from '../mapeo/mapeo.service.js';
import { ImpuestosService } from '../impuestos/impuestos.service.js';
import { AsientosService } from '../asientos/asientos.service.js';
import { AuditoriaService } from '../auditoria/auditoria.service.js';
import { TipoOperacionTributaria } from '../impuestos/dto/calcular-impuestos.dto.js';
import { TipoComprobante } from '../asientos/entities/asiento.entity.js';
import { CreateAsientoLineaDto } from '../asientos/dto/create-asiento-linea.dto.js';
import { CausarFacturaCxpDto } from './dto/causar-factura-cxp.dto.js';
import { FilterCxpDto } from './dto/filter-cxp.dto.js';
import { RegistrarPagoCxpDto } from './dto/registrar-pago-cxp.dto.js';
import { CrearNotaCreditoCxpDto } from './dto/crear-nota-credito-cxp.dto.js';

@Injectable()
export class CxpService {
  constructor(
    @InjectRepository(CuentaPorPagar)
    private readonly cxpRepo: Repository<CuentaPorPagar>,
    @InjectRepository(PagoCxp)
    private readonly pagoRepo: Repository<PagoCxp>,
    @InjectRepository(Empresa)
    private readonly empresaRepo: Repository<Empresa>,
    @InjectRepository(Tercero)
    private readonly terceroRepo: Repository<Tercero>,
    @InjectRepository(PucCuenta)
    private readonly pucRepo: Repository<PucCuenta>,
    private readonly mapeoService: MapeoService,
    private readonly impuestosService: ImpuestosService,
    private readonly asientosService: AsientosService,
    private readonly auditoriaService: AuditoriaService,
    @Optional()
    @InjectRepository(NotaCreditoCxp)
    private readonly notaCreditoRepo?: Repository<NotaCreditoCxp>,
    @Optional()
    @InjectRepository(TipoPasivoObligacion)
    private readonly tipoPasivoRepo?: Repository<TipoPasivoObligacion>,
  ) {}

  /**
   * Causa una factura de compra o servicio de un proveedor:
   * 1. Consulta la plantilla de mapeo conceptual.
   * 2. Liquida IVA y retenciones en la fuente con bases mínimas.
   * 3. Asienta el comprobante contable de partida doble (tipo CAU) cuadrado al centavo.
   * 4. Registra la cuenta por pagar con su saldo pendiente por liquidar.
   */
  async causarFactura(dto: CausarFacturaCxpDto): Promise<CuentaPorPagar> {
    const empresa = await this.empresaRepo.findOne({ where: { id: dto.empresa_id } });
    if (!empresa) {
      throw new NotFoundException(`La empresa con ID ${dto.empresa_id} no existe.`);
    }

    const tercero = await this.terceroRepo.findOne({
      where: { id: dto.tercero_id, empresa_id: dto.empresa_id },
    });
    if (!tercero) {
      throw new NotFoundException(`El proveedor con ID ${dto.tercero_id} no pertenece a esta empresa.`);
    }

    const plantilla = await this.mapeoService.findByCodigo(dto.empresa_id, dto.codigo_concepto);
    if (!plantilla.activo) {
      throw new BadRequestException(
        `La plantilla de mapeo '${dto.codigo_concepto}' está desactivada para esta empresa.`,
      );
    }

    let tipoPasivo: TipoPasivoObligacion | null = null;
    if (dto.tipo_pasivo_id && this.tipoPasivoRepo) {
      tipoPasivo = await this.tipoPasivoRepo.findOne({ where: { id: dto.tipo_pasivo_id } });
      if (!tipoPasivo) {
        throw new BadRequestException(`El tipo de pasivo con ID ${dto.tipo_pasivo_id} no existe.`);
      }
    }

    const esDocumentoSoporte = Boolean(
      dto.es_documento_soporte || tipoPasivo?.requiere_documento_soporte,
    );
    let numeroDocSoporte = dto.numero_documento_soporte || null;
    if (esDocumentoSoporte && !numeroDocSoporte) {
      const conteoDs =
        typeof this.cxpRepo.count === 'function'
          ? await this.cxpRepo.count({ where: { empresa_id: dto.empresa_id, es_documento_soporte: true } })
          : 0;
      numeroDocSoporte = `DS-${String(conteoDs + 1).padStart(4, '0')}`;
    }

    // Unicidad estricta: evitar causar dos veces la misma factura del mismo proveedor en la empresa
    if (typeof this.cxpRepo.count === 'function') {
      const duplicadas = await this.cxpRepo.count({
        where: {
          empresa_id: dto.empresa_id,
          tercero_id: dto.tercero_id,
          numero_factura_proveedor: dto.numero_factura_proveedor,
          estado: Not(EstadoCuentaPorPagar.ANULADA),
        },
      });
      if (duplicadas > 0) {
        throw new ConflictException(
          `La factura '${dto.numero_factura_proveedor}' ya se encuentra causada para este proveedor.`,
        );
      }
    }

    const tieneIvaExplicito = dto.iva_explicito !== undefined && dto.iva_explicito !== null;
    const anioFiscal = dto.fecha_emision ? new Date(dto.fecha_emision).getFullYear() : undefined;
    const lineas: CreateAsientoLineaDto[] = [];

    let subtotalFinal = Number(dto.subtotal);
    let ivaCalculado = 0;
    let totalRetenciones = 0;

    if (dto.lineas_concepto && dto.lineas_concepto.length > 0) {
      // Causación Multi-Concepto dentro de una misma factura/obligación
      subtotalFinal = Number(
        dto.lineas_concepto.reduce((s, l) => s + Number(l.subtotal || 0), 0).toFixed(2),
      );
      for (const lc of dto.lineas_concepto) {
        const plantLin = await this.mapeoService.findByCodigo(dto.empresa_id, lc.codigo_concepto);
        if (!plantLin.activo) {
          throw new BadRequestException(`La plantilla '${lc.codigo_concepto}' está desactivada.`);
        }
        const reglasLin = (plantLin.reglas_impuestos_codigos ?? []).filter(
          (r) => !tieneIvaExplicito || !String(r).toUpperCase().startsWith('IVA'),
        );
        const calcLin = await this.impuestosService.calcularImpuestos({
          empresa_id: dto.empresa_id,
          tipo_operacion: TipoOperacionTributaria.COMPRA_GASTO,
          subtotal: lc.subtotal,
          tercero_id: dto.tercero_id,
          anio_fiscal: anioFiscal,
          reglas: reglasLin.map((r) => ({ regla_id_o_codigo: r })),
        });
        ivaCalculado = Number((ivaCalculado + calcLin.total_iva).toFixed(2));
        totalRetenciones = Number((totalRetenciones + calcLin.total_retenciones).toFixed(2));

        lineas.push({
          cuenta_id: plantLin.cuenta_debito_id,
          tercero_id: dto.tercero_id,
          debito: Number(lc.subtotal),
          credito: 0,
          base_impuesto: Number(lc.subtotal),
          glosa_detalle: `${lc.descripcion || plantLin.nombre} - Fac ${dto.numero_factura_proveedor}`,
          documento_referencia: numeroDocSoporte || dto.numero_factura_proveedor,
        });
        for (const li of calcLin.lineas_asiento_sugeridas) {
          lineas.push({
            cuenta_id: li.cuenta_id,
            tercero_id: dto.tercero_id,
            debito: li.debito,
            credito: li.credito,
            base_impuesto: li.base_impuesto,
            glosa_detalle: `${li.glosa_detalle} - Fac ${dto.numero_factura_proveedor}`,
            documento_referencia: numeroDocSoporte || dto.numero_factura_proveedor,
          });
        }
      }
    } else {
      const reglasACalcularRaw =
        dto.reglas_impuestos_codigos ?? plantilla.reglas_impuestos_codigos ?? [];
      const reglasACalcular = tieneIvaExplicito
        ? reglasACalcularRaw.filter((r) => !String(r).toUpperCase().startsWith('IVA'))
        : reglasACalcularRaw;

      const calculo = await this.impuestosService.calcularImpuestos({
        empresa_id: dto.empresa_id,
        tipo_operacion: TipoOperacionTributaria.COMPRA_GASTO,
        subtotal: dto.subtotal,
        tercero_id: dto.tercero_id,
        anio_fiscal: anioFiscal,
        ...(tieneIvaExplicito ? { iva_operacion: Number(dto.iva_explicito) } : {}),
        reglas: reglasACalcular.map((r) => ({ regla_id_o_codigo: r })),
      });
      ivaCalculado = calculo.total_iva;
      totalRetenciones = calculo.total_retenciones;

      // 1. Débito a cuenta de Gasto / Inventario o Reclasificación de Pasivo Puente (Recibido No Facturado)
      let cuentaCargoInicialId = plantilla.cuenta_debito_id;
      const reclasificarPuente = Number(dto.pasivo_puente_reclasificar || 0);
      if (reclasificarPuente > 0) {
        const ctaPuente =
          (await this.pucRepo.findOne({ where: { empresa_id: dto.empresa_id, codigo: '220595', permite_movimiento: true } })) ||
          (await this.pucRepo.findOne({ where: { empresa_id: dto.empresa_id, codigo: '233595', permite_movimiento: true } }));
        if (ctaPuente) {
          cuentaCargoInicialId = ctaPuente.id;
        }
      }

      lineas.push({
        cuenta_id: cuentaCargoInicialId,
        tercero_id: dto.tercero_id,
        debito: Number(dto.subtotal),
        credito: 0,
        base_impuesto: Number(dto.subtotal),
        glosa_detalle: `${reclasificarPuente > 0 ? 'Reclasificación Recibido No Facturado' : plantilla.nombre} - Fac ${dto.numero_factura_proveedor}`,
        documento_referencia: numeroDocSoporte || dto.numero_factura_proveedor,
      });

      for (const lineaImp of calculo.lineas_asiento_sugeridas) {
        lineas.push({
          cuenta_id: lineaImp.cuenta_id,
          tercero_id: dto.tercero_id,
          debito: lineaImp.debito,
          credito: lineaImp.credito,
          base_impuesto: lineaImp.base_impuesto,
          glosa_detalle: `${lineaImp.glosa_detalle} - Fac ${dto.numero_factura_proveedor}`,
          documento_referencia: numeroDocSoporte || dto.numero_factura_proveedor,
        });
      }
    }

    const ivaFinal = tieneIvaExplicito ? Number(Number(dto.iva_explicito).toFixed(2)) : ivaCalculado;
    const montoTotalFinal = Number(
      (subtotalFinal + ivaFinal - totalRetenciones).toFixed(2),
    );

    // 1b. Si vino IVA explícito por tarifas mixtas desde Compras/Inventarios, debitar 2408 con su base
    if (tieneIvaExplicito && ivaFinal > 0) {
      const ctaIvaDesc =
        (await this.pucRepo.findOne({ where: { empresa_id: dto.empresa_id, codigo: '240802', permite_movimiento: true } })) ||
        (await this.pucRepo.findOne({ where: { empresa_id: dto.empresa_id, codigo: '240801', permite_movimiento: true } })) ||
        (await this.pucRepo.findOne({ where: { empresa_id: dto.empresa_id, codigo: '2408', permite_movimiento: true } }));
      if (ctaIvaDesc) {
        lineas.push({
          cuenta_id: ctaIvaDesc.id,
          tercero_id: dto.tercero_id,
          debito: ivaFinal,
          credito: 0,
          base_impuesto: subtotalFinal,
          glosa_detalle: `IVA Descontable real artículos - Fac ${dto.numero_factura_proveedor}`,
          documento_referencia: numeroDocSoporte || dto.numero_factura_proveedor,
        });
      }
    }

    // Resolver cuenta pasivo definitiva (priorizando tipo_pasivo parametrizable si tiene cuenta_pasivo_codigo)
    let cuentaPasivoId = plantilla.cuenta_credito_id;
    if (tipoPasivo?.cuenta_pasivo_codigo) {
      const ctaTp = await this.pucRepo.findOne({
        where: { empresa_id: dto.empresa_id, codigo: tipoPasivo.cuenta_pasivo_codigo, permite_movimiento: true },
      });
      if (ctaTp) cuentaPasivoId = ctaTp.id;
    }

    // 3. Crédito a Cuenta por Pagar a Proveedores por el Total Neto
    lineas.push({
      cuenta_id: cuentaPasivoId,
      tercero_id: dto.tercero_id,
      debito: 0,
      credito: montoTotalFinal,
      base_impuesto: 0,
      glosa_detalle: `${esDocumentoSoporte ? 'Doc. Soporte ' + numeroDocSoporte : 'CxP Proveedor'} - Fac ${dto.numero_factura_proveedor}`,
      documento_referencia: numeroDocSoporte || dto.numero_factura_proveedor,
      fecha_vencimiento: dto.fecha_vencimiento,
    });

    // Registrar Asiento contable oficial
    const asiento = await this.asientosService.create({
      empresa_id: dto.empresa_id,
      tipo_comprobante: TipoComprobante.CAU,
      fecha_contable: dto.fecha_emision,
      glosa_general:
        dto.glosa ||
        `${esDocumentoSoporte ? 'Documento Soporte ' + numeroDocSoporte : 'Causación Factura Proveedor ' + dto.numero_factura_proveedor} - ${plantilla.nombre}`,
      origen_sistema: 'CXP',
      origen_documento_tipo: esDocumentoSoporte ? 'DOCUMENTO_SOPORTE' : 'FACTURA_COMPRA',
      origen_documento_id: `CXP-${dto.tercero_id}-${dto.numero_factura_proveedor}`,
      lineas,
    });

    // Crear registro en cont_cuentas_por_pagar
    const cxp = this.cxpRepo.create({
      empresa_id: dto.empresa_id,
      tercero_id: dto.tercero_id,
      asiento_id: asiento.id,
      cuenta_pasivo_id: cuentaPasivoId,
      tipo_pasivo_id: tipoPasivo?.id || dto.tipo_pasivo_id || null,
      es_documento_soporte: esDocumentoSoporte,
      numero_documento_soporte: numeroDocSoporte,
      numero_factura_proveedor: dto.numero_factura_proveedor,
      fecha_emision: dto.fecha_emision,
      fecha_vencimiento: dto.fecha_vencimiento,
      subtotal: subtotalFinal,
      total_iva: ivaFinal,
      total_retenciones: totalRetenciones,
      monto_total: montoTotalFinal,
      saldo_pendiente: montoTotalFinal,
      estado: EstadoCuentaPorPagar.PENDIENTE,
      glosa: dto.glosa || `Factura ${dto.numero_factura_proveedor}`,
    });

    const guardada = await this.cxpRepo.save(cxp);

    return await this.findOne(guardada.id);
  }

  async findAll(filter: FilterCxpDto): Promise<CuentaPorPagar[]> {
    const query = this.cxpRepo
      .createQueryBuilder('cxp')
      .leftJoinAndSelect('cxp.tercero', 'tercero')
      .leftJoinAndSelect('cxp.cuenta_pasivo', 'cuenta_pasivo')
      .leftJoinAndSelect('cxp.asiento', 'asiento')
      .leftJoinAndSelect('asiento.lineas', 'lineas')
      .leftJoinAndSelect('lineas.cuenta', 'cuenta')
      .leftJoinAndSelect('lineas.tercero', 'linea_tercero')
      .where('cxp.empresa_id = :empresa_id', { empresa_id: filter.empresa_id });

    if (filter.tercero_id) {
      query.andWhere('cxp.tercero_id = :tercero_id', { tercero_id: filter.tercero_id });
    }

    if (filter.estado) {
      query.andWhere('cxp.estado = :estado', { estado: filter.estado });
    }

    if (filter.vencidas_solo) {
      query.andWhere('cxp.fecha_vencimiento < CURRENT_DATE');
      query.andWhere('cxp.estado IN (:...estados)', {
        estados: [EstadoCuentaPorPagar.PENDIENTE, EstadoCuentaPorPagar.PAGADA_PARCIAL],
      });
    }

    return await query
      .orderBy('cxp.fecha_vencimiento', 'ASC')
      .addOrderBy('cxp.created_at', 'DESC')
      .getMany();
  }

  async findOne(id: string): Promise<CuentaPorPagar> {
    const cxp = await this.cxpRepo.findOne({
      where: { id },
      relations: {
        tercero: true,
        cuenta_pasivo: true,
        asiento: {
          lineas: {
            cuenta: true,
          },
        },
      },
    });

    if (!cxp) {
      throw new NotFoundException(`La cuenta por pagar con ID ${id} no existe.`);
    }

    return cxp;
  }

  /**
   * Genera el resumen consolidado de cartera de proveedores (por vencer vs vencida).
   */
  async obtenerResumenCartera(empresa_id: string): Promise<{
    empresa_id: string;
    total_cartera: number;
    total_por_vencer: number;
    total_vencida: number;
    total_facturas_pendientes: number;
  }> {
    const facturas = await this.cxpRepo.find({
      where: {
        empresa_id,
        estado: In([EstadoCuentaPorPagar.PENDIENTE, EstadoCuentaPorPagar.PAGADA_PARCIAL]),
      },
    });

    const hoy = new Date().toISOString().slice(0, 10);
    let totalCartera = 0;
    let totalPorVencer = 0;
    let totalVencida = 0;

    for (const f of facturas) {
      const saldo = Number(f.saldo_pendiente);
      totalCartera += saldo;

      if (f.fecha_vencimiento < hoy) {
        totalVencida += saldo;
      } else {
        totalPorVencer += saldo;
      }
    }

    return {
      empresa_id,
      total_cartera: Math.round(totalCartera * 100) / 100,
      total_por_vencer: Math.round(totalPorVencer * 100) / 100,
      total_vencida: Math.round(totalVencida * 100) / 100,
      total_facturas_pendientes: facturas.length,
    };
  }

  /**
   * Registra un pago total o parcial de una factura:
   * 1. Valida saldo disponible.
   * 2. Valida cuenta de banco/caja auxiliar.
   * 3. Asienta comprobante de egreso (tipo EGR) con partida doble exacta.
   * 4. Descuenta el saldo pendiente y actualiza estado (PAGADA_PARCIAL o PAGADA_TOTAL).
   * 5. Registra el detalle del pago en cont_pagos_cxp.
   */
  async registrarPago(dto: RegistrarPagoCxpDto): Promise<PagoCxp> {
    const cxp = await this.cxpRepo.findOne({
      where: { id: dto.cuenta_por_pagar_id, empresa_id: dto.empresa_id },
      relations: {
        tercero: true,
        cuenta_pasivo: true,
      },
    });

    if (!cxp) {
      throw new NotFoundException(`La cuenta por pagar con ID ${dto.cuenta_por_pagar_id} no existe.`);
    }

    if (cxp.estado === EstadoCuentaPorPagar.PAGADA_TOTAL) {
      throw new BadRequestException('Esta factura ya se encuentra pagada en su totalidad.');
    }

    if (cxp.estado === EstadoCuentaPorPagar.ANULADA) {
      throw new BadRequestException('No se puede realizar pagos a una factura anulada.');
    }

    const saldoPendiente = Number(cxp.saldo_pendiente);
    const montoPago = Math.round(Number(dto.monto_pago) * 100) / 100;

    if (montoPago > saldoPendiente) {
      throw new BadRequestException(
        `El monto a pagar ($${montoPago.toLocaleString('es-CO')}) no puede exceder el saldo pendiente ($${saldoPendiente.toLocaleString('es-CO')}).`,
      );
    }

    const cuentaBanco = await this.pucRepo.findOne({ where: { id: dto.cuenta_banco_id } });
    if (!cuentaBanco) {
      throw new NotFoundException(`La cuenta bancaria con ID ${dto.cuenta_banco_id} no existe.`);
    }
    if (cuentaBanco.empresa_id !== dto.empresa_id) {
      throw new BadRequestException('La cuenta bancaria no pertenece a esta empresa.');
    }
    if (!cuentaBanco.permite_movimiento) {
      throw new BadRequestException(
        `La cuenta '${cuentaBanco.codigo} - ${cuentaBanco.nombre}' no es auxiliar y no permite movimientos.`,
      );
    }

    // Línea 1 (Débito): Disminuye el pasivo de proveedores
    // Línea 2 (Crédito): Disminuye el activo en bancos/caja
    const lineas: CreateAsientoLineaDto[] = [
      {
        cuenta_id: cxp.cuenta_pasivo_id,
        tercero_id: cxp.tercero_id,
        debito: montoPago,
        credito: 0,
        base_impuesto: 0,
        glosa_detalle: `Abono/Pago Fac ${cxp.numero_factura_proveedor} - ${cxp.tercero.nombre_completo}`,
        documento_referencia: cxp.numero_factura_proveedor,
      },
      {
        cuenta_id: dto.cuenta_banco_id,
        tercero_id: cxp.tercero_id,
        debito: 0,
        credito: montoPago,
        base_impuesto: 0,
        glosa_detalle: `Desembolso ${dto.metodo_pago ?? 'TRANSFERENCIA'}${dto.referencia_transaccion ? ` - Ref: ${dto.referencia_transaccion}` : ''}`,
        documento_referencia: dto.referencia_transaccion ?? cxp.numero_factura_proveedor,
      },
    ];

    const asientoEgreso = await this.asientosService.create({
      empresa_id: dto.empresa_id,
      tipo_comprobante: TipoComprobante.EGR,
      fecha_contable: dto.fecha_pago,
      glosa_general:
        dto.glosa ||
        `Comprobante de Egreso - Pago Factura ${cxp.numero_factura_proveedor} a ${cxp.tercero.nombre_completo}`,
      origen_sistema: 'CXP',
      origen_documento_tipo: 'COMPROBANTE_EGRESO',
      origen_documento_id:
        dto.referencia_transaccion ??
        `EGR-${cxp.numero_factura_proveedor}-${Date.now()}`,
      lineas,
      created_by: dto.usuario_id,
    });

    const nuevoSaldo = Math.round((saldoPendiente - montoPago) * 100) / 100;
    cxp.saldo_pendiente = nuevoSaldo;
    cxp.estado =
      nuevoSaldo === 0
        ? EstadoCuentaPorPagar.PAGADA_TOTAL
        : EstadoCuentaPorPagar.PAGADA_PARCIAL;

    await this.cxpRepo.save(cxp);

    const pago = this.pagoRepo.create({
      empresa_id: dto.empresa_id,
      cuenta_por_pagar_id: cxp.id,
      asiento_id: asientoEgreso.id,
      cuenta_banco_id: dto.cuenta_banco_id,
      monto_pagado: montoPago,
      fecha_pago: dto.fecha_pago,
      metodo_pago: dto.metodo_pago ?? MetodoPago.TRANSFERENCIA,
      referencia_transaccion: dto.referencia_transaccion ?? null,
      glosa: dto.glosa ?? null,
      estado: 'APLICADO',
      usuario_id: dto.usuario_id || null,
    });

    const guardado = await this.pagoRepo.save(pago);

    // Pista de auditoría obligatoria de pago
    try {
      await this.auditoriaService.registrarLog({
        empresa_id: dto.empresa_id,
        usuario_id: dto.usuario_id || null,
        usuario_email: dto.creado_por || 'sistema@pacyolo.com',
        modulo: 'CXP',
        accion: 'REGISTRAR_PAGO',
        entidad_id: guardado.id,
        ruta: '/api/v1/cxp/pagar',
        datos_nuevos: {
          factura_proveedor: cxp.numero_factura_proveedor,
          tercero: cxp.tercero.nombre_completo,
          monto_pagado: montoPago,
          metodo_pago: dto.metodo_pago,
          comprobante_egreso: asientoEgreso.numero_comprobante,
          saldo_restante: nuevoSaldo,
        },
      });
    } catch (auditErr: any) {
      console.error('Error registrando auditoría de pago:', auditErr.message);
    }

    const res = await this.pagoRepo.findOne({
      where: { id: guardado.id },
      relations: {
        asiento: true,
        cuenta_banco: true,
        cuenta_por_pagar: true,
      },
    });

    return res as PagoCxp;
  }

  async listarPagos(cuenta_por_pagar_id: string): Promise<PagoCxp[]> {
    return await this.pagoRepo.find({
      where: { cuenta_por_pagar_id },
      relations: {
        asiento: {
          lineas: {
            cuenta: true,
            tercero: true,
          },
        },
        cuenta_banco: true,
        cuenta_por_pagar: {
          tercero: true,
        },
      },
      order: { created_at: 'DESC' },
    });
  }

  async anularPago(id: string, motivo: string, usuarioId?: string, usuarioEmail?: string): Promise<PagoCxp> {
    const pago = await this.pagoRepo.findOne({
      where: { id },
      relations: {
        cuenta_por_pagar: {
          tercero: true,
        },
        asiento: true,
      },
    });

    if (!pago) {
      throw new NotFoundException(`El pago con ID '${id}' no existe.`);
    }

    if (pago.estado === 'ANULADO') {
      throw new BadRequestException('Este pago ya se encuentra anulado.');
    }

    const cxp = pago.cuenta_por_pagar;
    if (!cxp) {
      throw new BadRequestException('No se encontró la factura por pagar vinculada a este pago.');
    }

    // 1. Revertir saldo pendiente de la cuenta por pagar
    const saldoAnterior = Number(cxp.saldo_pendiente);
    const montoReversado = Number(pago.monto_pagado);
    const totalFactura = Number(cxp.monto_total);
    const nuevoSaldo = Math.round((saldoAnterior + montoReversado) * 100) / 100;

    cxp.saldo_pendiente = nuevoSaldo;
    cxp.estado =
      nuevoSaldo >= totalFactura
        ? EstadoCuentaPorPagar.PENDIENTE
        : EstadoCuentaPorPagar.PAGADA_PARCIAL;

    await this.cxpRepo.save(cxp);

    // 2. Anular comprobante contable de egreso oficial (EGR)
    if (pago.asiento_id) {
      try {
        await this.asientosService.anular(
          pago.asiento_id,
          `Anulación de pago de factura ${cxp.numero_factura_proveedor}: ${motivo}`,
          usuarioId,
          true,
        );
      } catch (err: any) {
        console.error(`Error anulando asiento ${pago.asiento_id} de pago cxp:`, err.message);
      }
    }

    // 3. Marcar pago como ANULADO
    pago.estado = 'ANULADO';
    pago.motivo_anulacion = motivo;
    pago.anulado_at = new Date();
    pago.anulado_por = usuarioId || null;
    await this.pagoRepo.save(pago);

    // 4. Registrar pista de auditoría inmutable
    try {
      await this.auditoriaService.registrarLog({
        empresa_id: pago.empresa_id,
        usuario_id: usuarioId || null,
        usuario_email: usuarioEmail || 'sistema@pacyolo.com',
        modulo: 'CXP',
        accion: 'ANULAR_PAGO',
        entidad_id: pago.id,
        ruta: `/api/v1/cxp/pagos/${id}/anular`,
        datos_nuevos: {
          factura_proveedor: cxp.numero_factura_proveedor,
          monto_reversado: montoReversado,
          nuevo_saldo_cxp: nuevoSaldo,
          motivo,
        },
      });
    } catch (auditErr: any) {
      console.error('Error registrando auditoría de anulación de pago:', auditErr.message);
    }

    return pago;
  }

  /**
   * Anular causación de factura CxP (Pilar 5 LIFO — bloquea si tiene pagos o notas crédito aplicadas)
   */
  async anularCausacion(
    id: string,
    motivo: string,
    usuarioId?: string,
    usuarioEmail?: string,
  ): Promise<CuentaPorPagar> {
    const cxp = await this.cxpRepo.findOne({
      where: { id },
      relations: { tercero: true, asiento: true },
    });
    if (!cxp) {
      throw new NotFoundException(`La cuenta por pagar con ID '${id}' no existe.`);
    }
    if (cxp.estado === EstadoCuentaPorPagar.ANULADA) {
      throw new BadRequestException('Esta cuenta por pagar ya se encuentra anulada.');
    }

    const pagosActivos = await this.pagoRepo.find({
      where: { cuenta_por_pagar_id: cxp.id, estado: 'APLICADO' },
    });
    if (pagosActivos.length > 0) {
      throw new BadRequestException(
        `Por el Pilar 5 (Integridad Causal LIFO), no se puede anular la factura ${cxp.numero_factura_proveedor} porque tiene ${pagosActivos.length} pago(s) aplicado(s). Anula primero los pagos EGR.`,
      );
    }

    if (this.notaCreditoRepo) {
      const notasActivas = await this.notaCreditoRepo.find({
        where: { cuenta_por_pagar_id: cxp.id, estado: 'APLICADA' },
      });
      if (notasActivas.length > 0) {
        throw new BadRequestException(
          `La factura ${cxp.numero_factura_proveedor} tiene ${notasActivas.length} Nota(s) Crédito aplicada(s).`,
        );
      }
    }

    if (cxp.asiento_id && typeof this.asientosService.anular === 'function') {
      await this.asientosService.anular(
        cxp.asiento_id,
        `Anulación Factura CxP ${cxp.numero_factura_proveedor}: ${motivo}`,
        usuarioId,
        true,
      );
    }

    cxp.estado = EstadoCuentaPorPagar.ANULADA;
    cxp.saldo_pendiente = 0;
    const guardada = await this.cxpRepo.save(cxp);

    try {
      await this.auditoriaService.registrarLog({
        empresa_id: cxp.empresa_id,
        usuario_id: usuarioId || null,
        usuario_email: usuarioEmail || 'sistema@pacyolo.com',
        modulo: 'CXP',
        accion: 'ANULAR_CAUSACION_CXP',
        entidad_id: cxp.id,
        ruta: `/api/v1/cxp/${id}/anular`,
        datos_nuevos: {
          factura: cxp.numero_factura_proveedor,
          tercero: cxp.tercero?.nombre_completo,
          motivo,
        },
      });
    } catch {
      // No interrumpir flujo contable
    }

    return guardada;
  }

  /**
   * Nota Crédito de Proveedor aplicada a CxP (reduce saldo_pendiente + asiento contable proporcional)
   */
  async crearNotaCredito(dto: CrearNotaCreditoCxpDto, usuario?: any): Promise<NotaCreditoCxp> {
    const cxp = await this.cxpRepo.findOne({
      where: { id: dto.cuenta_por_pagar_id, empresa_id: dto.empresa_id },
      relations: {
        tercero: true,
        asiento: { lineas: { cuenta: true } },
      },
    });
    if (!cxp) {
      throw new NotFoundException(`La cuenta por pagar ${dto.cuenta_por_pagar_id} no existe.`);
    }
    if (cxp.estado === EstadoCuentaPorPagar.ANULADA) {
      throw new BadRequestException('No se puede aplicar Nota Crédito a una factura anulada.');
    }

    const subOrig = Math.max(1, Number(cxp.subtotal || 0));
    const ratio = Math.min(1, Number(dto.subtotal_reversado) / subOrig);
    const ivaRev =
      dto.iva_reversado !== undefined
        ? Number(Number(dto.iva_reversado).toFixed(2))
        : Number((Number(cxp.total_iva || 0) * ratio).toFixed(2));
    const reteRev =
      dto.retenciones_reversadas !== undefined
        ? Number(Number(dto.retenciones_reversadas).toFixed(2))
        : Number((Number(cxp.total_retenciones || 0) * ratio).toFixed(2));
    const totalNota = Number((Number(dto.subtotal_reversado) + ivaRev - reteRev).toFixed(2));

    if (totalNota <= 0) {
      throw new BadRequestException('El total neto de la Nota Crédito debe ser mayor a cero.');
    }
    const saldoActual = Number(cxp.saldo_pendiente);
    if (totalNota > saldoActual + 0.01) {
      throw new BadRequestException(
        `El valor de la Nota Crédito ($${totalNota.toLocaleString('es-CO')}) supera el saldo pendiente de la factura ($${saldoActual.toLocaleString('es-CO')}).`,
      );
    }

    let asientoId = dto.asiento_id_externo || null;
    if (!asientoId) {
      const lineasOriginales = cxp.asiento?.lineas || [];
      const lineasNc: CreateAsientoLineaDto[] = [];

      // 1. Débito a Proveedores (disminuye CxP)
      lineasNc.push({
        cuenta_id: cxp.cuenta_pasivo_id,
        tercero_id: cxp.tercero_id,
        debito: totalNota,
        credito: 0,
        base_impuesto: 0,
        glosa_detalle: `NC Proveedor Fac ${cxp.numero_factura_proveedor}: ${dto.motivo}`,
        documento_referencia: dto.numero_nota || cxp.numero_factura_proveedor,
      });

      // 2. Débito a Retenciones reversadas proporcionalmente (2365/2367/2368)
      const lineasRetOrig = lineasOriginales.filter((l) => {
        const cod = l.cuenta?.codigo || '';
        return (
          Number(l.credito || 0) > 0 &&
          (cod.startsWith('2365') || cod.startsWith('2367') || cod.startsWith('2368'))
        );
      });
      let reteAcumulada = 0;
      for (const lr of lineasRetOrig) {
        const valRev = Number((Number(lr.credito) * ratio).toFixed(2));
        if (valRev <= 0) continue;
        reteAcumulada = Number((reteAcumulada + valRev).toFixed(2));
        lineasNc.push({
          cuenta_id: lr.cuenta_id,
          tercero_id: cxp.tercero_id,
          debito: valRev,
          credito: 0,
          base_impuesto: Number(dto.subtotal_reversado),
          glosa_detalle: `Reversión retención NC Fac ${cxp.numero_factura_proveedor}`,
          documento_referencia: dto.numero_nota || cxp.numero_factura_proveedor,
        });
      }
      // Ajuste si dto especificó retenciones_reversadas manualmente sin coincidir
      if (reteRev > 0 && reteAcumulada === 0) {
        const ctaRet =
          (await this.pucRepo.findOne({ where: { empresa_id: dto.empresa_id, codigo: '236540', permite_movimiento: true } })) ||
          (await this.pucRepo.findOne({ where: { empresa_id: dto.empresa_id, codigo: '2365', permite_movimiento: true } }));
        if (ctaRet) {
          lineasNc.push({
            cuenta_id: ctaRet.id,
            tercero_id: cxp.tercero_id,
            debito: reteRev,
            credito: 0,
            base_impuesto: Number(dto.subtotal_reversado),
            glosa_detalle: `Reversión retención NC Fac ${cxp.numero_factura_proveedor}`,
            documento_referencia: dto.numero_nota || cxp.numero_factura_proveedor,
          });
        }
      }

      // 3. Crédito a cuenta de gasto/inventario
      const lineaGastoOrig = lineasOriginales.find((l) => {
        const cod = l.cuenta?.codigo || '';
        return Number(l.debito || 0) > 0 && !cod.startsWith('2408');
      });
      const cuentaCreditoId = dto.cuenta_credito_id || lineaGastoOrig?.cuenta_id;
      if (!cuentaCreditoId) {
        throw new BadRequestException('No se pudo determinar la cuenta PUC de gasto/inventario a acreditar en la Nota Crédito.');
      }
      lineasNc.push({
        cuenta_id: cuentaCreditoId,
        tercero_id: cxp.tercero_id,
        debito: 0,
        credito: Number(dto.subtotal_reversado),
        base_impuesto: Number(dto.subtotal_reversado),
        glosa_detalle: `Devolución/Descuento Fac ${cxp.numero_factura_proveedor}`,
        documento_referencia: dto.numero_nota || cxp.numero_factura_proveedor,
      });

      // 4. Crédito IVA descontable reversado (2408)
      if (ivaRev > 0) {
        const lineaIvaOrig = lineasOriginales.find((l) => (l.cuenta?.codigo || '').startsWith('2408'));
        const ctaIva =
          lineaIvaOrig?.cuenta_id ||
          (await this.pucRepo.findOne({ where: { empresa_id: dto.empresa_id, codigo: '240802', permite_movimiento: true } }))?.id ||
          (await this.pucRepo.findOne({ where: { empresa_id: dto.empresa_id, codigo: '2408', permite_movimiento: true } }))?.id;
        if (ctaIva) {
          lineasNc.push({
            cuenta_id: ctaIva,
            tercero_id: cxp.tercero_id,
            debito: 0,
            credito: ivaRev,
            base_impuesto: Number(dto.subtotal_reversado),
            glosa_detalle: `Reversión IVA Descontable NC Fac ${cxp.numero_factura_proveedor}`,
            documento_referencia: dto.numero_nota || cxp.numero_factura_proveedor,
          });
        }
      }

      const asiento = await this.asientosService.create({
        empresa_id: dto.empresa_id,
        tipo_comprobante: TipoComprobante.AJU,
        fecha_contable: dto.fecha_nota,
        glosa_general: `Nota Crédito Proveedor Fac ${cxp.numero_factura_proveedor} - ${dto.motivo}`,
        origen_sistema: dto.origen_sistema || 'CXP',
        origen_documento_tipo: 'NOTA_CREDITO_PROVEEDOR',
        origen_documento_id: `NCCXP-${cxp.id}-${Date.now()}`,
        lineas: lineasNc,
        created_by: usuario?.id || usuario?.sub,
      });
      asientoId = asiento.id;
    }

    const nuevoSaldo = Math.max(0, Number((saldoActual - totalNota).toFixed(2)));
    cxp.saldo_pendiente = nuevoSaldo;
    cxp.estado =
      nuevoSaldo === 0
        ? EstadoCuentaPorPagar.PAGADA_TOTAL
        : EstadoCuentaPorPagar.PAGADA_PARCIAL;
    await this.cxpRepo.save(cxp);

    if (!this.notaCreditoRepo) {
      return {
        id: 'nc-cxp-temp',
        empresa_id: dto.empresa_id,
        cuenta_por_pagar_id: cxp.id,
        tercero_id: cxp.tercero_id,
        asiento_id: asientoId,
        numero_nota: dto.numero_nota || `NC-CXP-${Date.now()}`,
        fecha_nota: dto.fecha_nota,
        motivo: dto.motivo,
        subtotal_reversado: Number(dto.subtotal_reversado),
        iva_reversado: ivaRev,
        retenciones_reversadas: reteRev,
        total_nota: totalNota,
        origen_sistema: dto.origen_sistema || 'CXP',
        origen_documento_id: dto.origen_documento_id || null,
        estado: 'APLICADA',
        usuario_id: usuario?.id || usuario?.sub || null,
        created_at: new Date(),
      } as NotaCreditoCxp;
    }

    const conteo = await this.notaCreditoRepo.count({ where: { empresa_id: dto.empresa_id } });
    const nota = this.notaCreditoRepo.create({
      empresa_id: dto.empresa_id,
      cuenta_por_pagar_id: cxp.id,
      tercero_id: cxp.tercero_id,
      asiento_id: asientoId,
      numero_nota: dto.numero_nota || `NC-CXP-${String(conteo + 1).padStart(4, '0')}`,
      fecha_nota: dto.fecha_nota,
      motivo: dto.motivo,
      subtotal_reversado: Number(dto.subtotal_reversado),
      iva_reversado: ivaRev,
      retenciones_reversadas: reteRev,
      total_nota: totalNota,
      origen_sistema: dto.origen_sistema || 'CXP',
      origen_documento_id: dto.origen_documento_id || null,
      estado: 'APLICADA',
      usuario_id: usuario?.id || usuario?.sub || null,
    });
    const guardada = await this.notaCreditoRepo.save(nota);

    try {
      await this.auditoriaService.registrarLog({
        empresa_id: dto.empresa_id,
        usuario_id: usuario?.id || usuario?.sub || null,
        usuario_email: usuario?.email || 'sistema@pacyolo.com',
        modulo: 'CXP',
        accion: 'NOTA_CREDITO_PROVEEDOR',
        entidad_id: guardada.id,
        ruta: '/api/v1/cxp/notas-credito',
        datos_nuevos: {
          numero_nota: guardada.numero_nota,
          factura: cxp.numero_factura_proveedor,
          total_nota: totalNota,
          nuevo_saldo_cxp: nuevoSaldo,
        },
      });
    } catch {
      // No interrumpir flujo contable
    }

    return guardada;
  }

  async listarNotasCredito(cuenta_por_pagar_id: string): Promise<NotaCreditoCxp[]> {
    if (!this.notaCreditoRepo) return [];
    return await this.notaCreditoRepo.find({
      where: { cuenta_por_pagar_id },
      relations: { asiento: true },
      order: { created_at: 'DESC' },
    });
  }

  async listarNotasCreditoEmpresa(empresa_id: string): Promise<NotaCreditoCxp[]> {
    if (!this.notaCreditoRepo) return [];
    return await this.notaCreditoRepo.find({
      where: { empresa_id },
      relations: {
        tercero: true,
        cuenta_por_pagar: true,
        asiento: { lineas: { cuenta: true } },
      },
      order: { created_at: 'DESC' },
    });
  }

  // =========================================================================
  // REPORTES ANALÍTICOS DE CXP & PROVEEDORES (SPRINT 8)
  // =========================================================================

  async obtenerEstadoCuentaProveedor(empresaId: string, proveedorId: string): Promise<any> {
    const proveedor = await this.terceroRepo.findOne({ where: { id: proveedorId, empresa_id: empresaId } });
    if (!proveedor) {
      throw new NotFoundException(`El proveedor con ID ${proveedorId} no existe.`);
    }

    const facturas = await this.cxpRepo.find({
      where: {
        empresa_id: empresaId,
        tercero_id: proveedorId,
        estado: Not(EstadoCuentaPorPagar.ANULADA),
      },
      relations: { asiento: true },
      order: { fecha_vencimiento: 'ASC' },
    });

    const hoy = new Date();
    hoy.setHours(0, 0, 0, 0);

    let saldoTotal = 0;
    let totalVencido = 0;
    let totalCorriente = 0;

    const facturasDetalle = facturas.map((f) => {
      const saldo = Number(f.saldo_pendiente);
      const fechaVenc = new Date(f.fecha_vencimiento);
      fechaVenc.setHours(0, 0, 0, 0);

      const diffTime = hoy.getTime() - fechaVenc.getTime();
      const diffDias = Math.floor(diffTime / (1000 * 60 * 60 * 24));
      const diasMora = diffDias > 0 ? diffDias : 0;
      const esVencida = diffDias > 0 && saldo > 0;

      saldoTotal += saldo;
      if (esVencida) {
        totalVencido += saldo;
      } else {
        totalCorriente += saldo;
      }

      return {
        id: f.id,
        numero_factura_proveedor: f.numero_factura_proveedor,
        fecha_emision: f.fecha_emision,
        fecha_vencimiento: f.fecha_vencimiento,
        subtotal: Number(f.subtotal),
        total_impuestos: Number((Number(f.total_iva || 0) + Number(f.total_retenciones || 0)).toFixed(2)),
        total_factura: Number(f.monto_total),
        abonos: Number((Number(f.monto_total) - saldo).toFixed(2)),
        saldo_pendiente: saldo,
        dias_mora: diasMora,
        es_vencida: esVencida,
        estado: f.estado,
        comprobante: f.asiento?.numero_comprobante || null,
      };
    });

    return {
      proveedor: {
        id: proveedor.id,
        numero_identificacion: proveedor.numero_identificacion,
        dv: proveedor.digito_verificacion ?? null,
        nombre_completo: proveedor.nombre_completo,
        email: proveedor.email,
        telefono: proveedor.telefono,
        direccion: proveedor.direccion,
      },
      resumen: {
        saldo_total: Number(saldoTotal.toFixed(2)),
        total_vencido: Number(totalVencido.toFixed(2)),
        total_corriente: Number(totalCorriente.toFixed(2)),
        conteo_facturas: facturas.length,
        conteo_pendientes: facturas.filter((f) => Number(f.saldo_pendiente) > 0).length,
      },
      facturas: facturasDetalle,
    };
  }

  async obtenerExtractoProveedor(empresaId: string, proveedorId: string, desde?: string, hasta?: string): Promise<any> {
    const proveedor = await this.terceroRepo.findOne({ where: { id: proveedorId, empresa_id: empresaId } });
    if (!proveedor) {
      throw new NotFoundException(`El proveedor con ID ${proveedorId} no existe.`);
    }

    const qbFacturas = this.cxpRepo.createQueryBuilder('cxp')
      .leftJoinAndSelect('cxp.asiento', 'asiento')
      .where('cxp.empresa_id = :empresaId AND cxp.tercero_id = :proveedorId', { empresaId, proveedorId })
      .andWhere('cxp.estado <> :anulada', { anulada: EstadoCuentaPorPagar.ANULADA });
    if (desde) qbFacturas.andWhere('cxp.fecha_emision >= :desde', { desde });
    if (hasta) qbFacturas.andWhere('cxp.fecha_emision <= :hasta', { hasta });
    const facturas = await qbFacturas.getMany();

    const qbPagos = this.pagoRepo.createQueryBuilder('pago')
      .leftJoinAndSelect('pago.asiento', 'asiento')
      .leftJoinAndSelect('pago.cuenta_por_pagar', 'cxp')
      .where('pago.empresa_id = :empresaId AND cxp.tercero_id = :proveedorId', { empresaId, proveedorId })
      .andWhere("pago.estado <> 'ANULADO'");
    if (desde) qbPagos.andWhere('pago.fecha_pago >= :desde', { desde });
    if (hasta) qbPagos.andWhere('pago.fecha_pago <= :hasta', { hasta });
    const pagos = await qbPagos.getMany();

    const movimientos: any[] = [];

    for (const f of facturas) {
      movimientos.push({
        id: f.id,
        tipo: 'FACTURA_COMPRA',
        fecha: f.fecha_emision,
        documento_referencia: f.numero_factura_proveedor,
        comprobante: f.asiento?.numero_comprobante || null,
        concepto: `Causación Factura Proveedor ${f.numero_factura_proveedor}`,
        debito: 0,
        credito: Number(f.monto_total),
      });
    }

    for (const p of pagos) {
      movimientos.push({
        id: p.id,
        tipo: 'PAGO_EGRESO',
        fecha: p.fecha_pago,
        documento_referencia: p.referencia_transaccion || `PAGO-${p.id.slice(0, 8)}`,
        comprobante: p.asiento?.numero_comprobante || null,
        concepto: p.glosa || `Pago Factura ${p.cuenta_por_pagar?.numero_factura_proveedor}`,
        debito: Number(p.monto_pagado),
        credito: 0,
      });
    }

    let notasCredito: NotaCreditoCxp[] = [];
    if (this.notaCreditoRepo?.createQueryBuilder) {
      const qbNc = this.notaCreditoRepo.createQueryBuilder('nc')
        .leftJoinAndSelect('nc.asiento', 'asiento')
        .leftJoinAndSelect('nc.cuenta_por_pagar', 'cxp')
        .where('nc.empresa_id = :empresaId AND nc.tercero_id = :proveedorId', { empresaId, proveedorId })
        .andWhere("nc.estado = 'APLICADA'");
      if (desde) qbNc.andWhere('nc.fecha_nota >= :desde', { desde });
      if (hasta) qbNc.andWhere('nc.fecha_nota <= :hasta', { hasta });
      notasCredito = await qbNc.getMany();

      for (const nc of notasCredito) {
        movimientos.push({
          id: nc.id,
          tipo: 'NOTA_CREDITO',
          fecha: nc.fecha_nota,
          documento_referencia: nc.numero_nota,
          comprobante: nc.asiento?.numero_comprobante || null,
          concepto: `NC Proveedor Fac ${nc.cuenta_por_pagar?.numero_factura_proveedor || ''} - ${nc.motivo}`,
          debito: Number(nc.total_nota),
          credito: 0,
        });
      }
    }

    movimientos.sort((a, b) => new Date(a.fecha).getTime() - new Date(b.fecha).getTime());

    let saldoAcumulado = 0;
    const movimientosConSaldo = movimientos.map((m) => {
      saldoAcumulado = Number((saldoAcumulado + m.credito - m.debito).toFixed(2));
      return {
        ...m,
        saldo_acumulado: saldoAcumulado,
      };
    });

    const totalNotasCredito = Number(
      notasCredito.reduce((acc, nc) => acc + Number(nc.total_nota || 0), 0).toFixed(2),
    );

    return {
      proveedor: {
        id: proveedor.id,
        numero_identificacion: proveedor.numero_identificacion,
        dv: proveedor.digito_verificacion ?? null,
        nombre_completo: proveedor.nombre_completo,
      },
      desde: desde || null,
      hasta: hasta || null,
      total_cargos_facturas: Number(facturas.reduce((acc, f) => acc + Number(f.monto_total), 0).toFixed(2)),
      total_abonos_pagos: Number(
        (pagos.reduce((acc, p) => acc + Number(p.monto_pagado), 0) + totalNotasCredito).toFixed(2),
      ),
      total_notas_credito: totalNotasCredito,
      saldo_final: saldoAcumulado,
      movimientos: movimientosConSaldo,
    };
  }

  async obtenerAnalisisEdadesCartera(empresaId: string): Promise<any> {
    const facturas = await this.cxpRepo.find({
      where: { empresa_id: empresaId, estado: Not(EstadoCuentaPorPagar.ANULADA) },
      relations: { tercero: true },
      order: { fecha_vencimiento: 'ASC' },
    });

    const hoy = new Date();
    hoy.setHours(0, 0, 0, 0);

    const proveedoresMap = new Map<string, any>();

    let totalGlobalCorriente = 0;
    let totalGlobal1a30 = 0;
    let totalGlobal31a60 = 0;
    let totalGlobal61a90 = 0;
    let totalGlobalMas90 = 0;
    let totalGlobalDeuda = 0;

    for (const f of facturas) {
      const saldo = Number(f.saldo_pendiente);
      if (saldo <= 0) continue;

      const provId = f.tercero_id;
      if (!proveedoresMap.has(provId)) {
        proveedoresMap.set(provId, {
          proveedor_id: provId,
          numero_identificacion: f.tercero?.numero_identificacion || '',
          dv: f.tercero?.digito_verificacion ?? null,
          nombre_completo: f.tercero?.nombre_completo || 'Proveedor Desconocido',
          corriente: 0,
          dias_1_30: 0,
          dias_31_60: 0,
          dias_61_90: 0,
          dias_mas_90: 0,
          total_proveedor: 0,
          facturas_abiertas: 0,
        });
      }

      const provData = proveedoresMap.get(provId);
      provData.facturas_abiertas += 1;
      provData.total_proveedor = Number((provData.total_proveedor + saldo).toFixed(2));
      totalGlobalDeuda = Number((totalGlobalDeuda + saldo).toFixed(2));

      const fechaVenc = new Date(f.fecha_vencimiento);
      fechaVenc.setHours(0, 0, 0, 0);
      const diffTime = hoy.getTime() - fechaVenc.getTime();
      const diffDias = Math.floor(diffTime / (1000 * 60 * 60 * 24));

      if (diffDias <= 0) {
        provData.corriente = Number((provData.corriente + saldo).toFixed(2));
        totalGlobalCorriente = Number((totalGlobalCorriente + saldo).toFixed(2));
      } else if (diffDias <= 30) {
        provData.dias_1_30 = Number((provData.dias_1_30 + saldo).toFixed(2));
        totalGlobal1a30 = Number((totalGlobal1a30 + saldo).toFixed(2));
      } else if (diffDias <= 60) {
        provData.dias_31_60 = Number((provData.dias_31_60 + saldo).toFixed(2));
        totalGlobal31a60 = Number((totalGlobal31a60 + saldo).toFixed(2));
      } else if (diffDias <= 90) {
        provData.dias_61_90 = Number((provData.dias_61_90 + saldo).toFixed(2));
        totalGlobal61a90 = Number((totalGlobal61a90 + saldo).toFixed(2));
      } else {
        provData.dias_mas_90 = Number((provData.dias_mas_90 + saldo).toFixed(2));
        totalGlobalMas90 = Number((totalGlobalMas90 + saldo).toFixed(2));
      }
    }

    const proveedores = Array.from(proveedoresMap.values()).sort(
      (a, b) => b.total_proveedor - a.total_proveedor,
    );

    return {
      totales_globales: {
        total_corriente: totalGlobalCorriente,
        total_1_a_30: totalGlobal1a30,
        total_31_a_60: totalGlobal31a60,
        total_61_a_90: totalGlobal61a90,
        total_mas_90: totalGlobalMas90,
        total_cartera: totalGlobalDeuda,
        conteo_proveedores: proveedores.length,
      },
      proveedores,
    };
  }
}

