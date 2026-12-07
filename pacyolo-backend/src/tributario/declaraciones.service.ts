import { Injectable, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Like } from 'typeorm';
import {
  DeclaracionTributaria,
  EstadoDeclaracionTributaria,
  TipoDeclaracionTributaria,
} from './entities/tributario.entity.js';
import {
  Asiento,
  AsientoLinea,
  EstadoAsiento,
  TipoComprobante,
} from '../asientos/entities/asiento.entity.js';
import { PucCuenta } from '../puc/entities/puc.entity.js';
import { AsientosService } from '../asientos/asientos.service.js';
import { AuditoriaService } from '../auditoria/auditoria.service.js';
import {
  LiquidarIva300Dto,
  LiquidarRetefuente350Dto,
  LiquidarIcaDto,
  LiquidarRenta110Dto,
} from './dto/tributario.dto.js';

@Injectable()
export class DeclaracionesService {
  constructor(
    @InjectRepository(DeclaracionTributaria)
    private readonly declaracionRepo: Repository<DeclaracionTributaria>,
    @InjectRepository(AsientoLinea)
    private readonly lineaRepo: Repository<AsientoLinea>,
    @InjectRepository(PucCuenta)
    private readonly pucRepo: Repository<PucCuenta>,
    private readonly asientosService: AsientosService,
    private readonly auditoriaService: AuditoriaService,
  ) {}

  private async buscarCuentaAuxiliar(
    empresaId: string,
    idExplicito: string | undefined,
    codigos: string[],
    prefijo: string,
  ): Promise<PucCuenta | null> {
    if (idExplicito) {
      return await this.pucRepo.findOne({ where: { id: idExplicito, empresa_id: empresaId } });
    }
    for (const cod of codigos) {
      const exacta = await this.pucRepo.findOne({
        where: { empresa_id: empresaId, codigo: cod, permite_movimiento: true },
      });
      if (exacta) return exacta;
    }
    return await this.pucRepo.findOne({
      where: { empresa_id: empresaId, codigo: Like(`${prefijo}%`), permite_movimiento: true },
      order: { codigo: 'ASC' },
    });
  }

  private async sumarMovimientosPorPrefijo(
    empresaId: string,
    prefijo: string,
    fechaInicio: string,
    fechaFin: string,
  ): Promise<{ debito: number; credito: number; base: number }> {
    const row = await this.lineaRepo
      .createQueryBuilder('linea')
      .innerJoin(Asiento, 'asiento', 'asiento.id = linea.asiento_id')
      .innerJoin(PucCuenta, 'puc', 'puc.id = linea.cuenta_id')
      .where('asiento.empresa_id = :empresaId', { empresaId })
      .andWhere('asiento.estado = :estado', { estado: EstadoAsiento.CONTABILIZADO })
      .andWhere("(asiento.origen_documento_tipo IS NULL OR asiento.origen_documento_tipo <> 'REVERSION_NIIF')")
      .andWhere('asiento.fecha_contable >= :fechaInicio', { fechaInicio })
      .andWhere('asiento.fecha_contable <= :fechaFin', { fechaFin })
      .andWhere('puc.codigo LIKE :prefijo', { prefijo: `${prefijo}%` })
      .select('COALESCE(SUM(linea.debito), 0)', 'deb')
      .addSelect('COALESCE(SUM(linea.credito), 0)', 'cred')
      .addSelect('COALESCE(SUM(linea.base_impuesto), 0)', 'base')
      .getRawOne();

    return {
      debito: Number(Number(row?.deb || 0).toFixed(2)),
      credito: Number(Number(row?.cred || 0).toFixed(2)),
      base: Number(Number(row?.base || 0).toFixed(2)),
    };
  }

  async listarDeclaraciones(empresaId: string): Promise<DeclaracionTributaria[]> {
    return await this.declaracionRepo.find({
      where: { empresa_id: empresaId },
      order: { anio: 'DESC', created_at: 'DESC' },
    });
  }

  /**
   * 1. Formulario 300 — Liquidación de IVA (Bimestral / Cuatrimestral) y Cruce Contable 2408
   */
  async liquidarIva300(dto: LiquidarIva300Dto, usuario?: any) {
    const mesesPorPeriodo = dto.periodicidad === 'BIMESTRAL' ? 2 : 4;
    const mesInicio = (dto.periodo - 1) * mesesPorPeriodo + 1;
    const mesFin = Math.min(12, mesInicio + mesesPorPeriodo - 1);
    const ultimoDia = new Date(dto.anio, mesFin, 0).getDate();

    const fechaInicio = `${dto.anio}-${String(mesInicio).padStart(2, '0')}-01`;
    const fechaFin = `${dto.anio}-${String(mesFin).padStart(2, '0')}-${String(ultimoDia).padStart(2, '0')}`;

    const ingresosGravados = await this.sumarMovimientosPorPrefijo(dto.empresa_id, '41', fechaInicio, fechaFin);
    const devolucionesVentas = await this.sumarMovimientosPorPrefijo(dto.empresa_id, '4175', fechaInicio, fechaFin);
    const movIva2408 = await this.sumarMovimientosPorPrefijo(dto.empresa_id, '2408', fechaInicio, fechaFin);
    const reteIvaFavor = await this.sumarMovimientosPorPrefijo(dto.empresa_id, '135517', fechaInicio, fechaFin);

    const ivaGenerado = movIva2408.credito;
    const ivaDescontable = movIva2408.debito;
    const reteIvaPracticadoPorClientes = Number((reteIvaFavor.debito - reteIvaFavor.credito).toFixed(2));
    const saldoNeto = Number((ivaGenerado - ivaDescontable - Math.max(0, reteIvaPracticadoPorClientes)).toFixed(2));

    const valorAPagar = saldoNeto > 0 ? saldoNeto : 0;
    const saldoAFavor = saldoNeto < 0 ? Math.abs(saldoNeto) : 0;

    const datosLiquidacion = {
      periodicidad: dto.periodicidad,
      fecha_inicio: fechaInicio,
      fecha_fin: fechaFin,
      renglones: {
        ingresos_brutos_operacionales: Number((ingresosGravados.credito - ingresosGravados.debito).toFixed(2)),
        devoluciones_en_ventas_4175: Number((devolucionesVentas.debito - devolucionesVentas.credito).toFixed(2)),
        iva_generado_2408_credito: ivaGenerado,
        iva_descontable_2408_debito: ivaDescontable,
        reteiva_a_favor_135517: Math.max(0, reteIvaPracticadoPorClientes),
        saldo_a_pagar_f300: valorAPagar,
        saldo_a_favor_f300: saldoAFavor,
      },
    };

    let asientoCruceId: string | null = null;
    if (dto.contabilizar_cruce && (ivaGenerado > 0 || ivaDescontable > 0)) {
      const cta2408 = await this.buscarCuentaAuxiliar(dto.empresa_id, undefined, ['240805', '240810', '2408'], '2408');
      const ctaPagar = await this.buscarCuentaAuxiliar(
        dto.empresa_id,
        dto.cuenta_iva_por_pagar_id,
        ['240898', '2408'],
        '2408',
      );
      const ctaFavor = await this.buscarCuentaAuxiliar(
        dto.empresa_id,
        dto.cuenta_saldo_favor_id,
        ['135520', '1355'],
        '1355',
      );

      if (!cta2408 || !ctaPagar || !ctaFavor) {
        throw new BadRequestException(
          'Faltan cuentas PUC de IVA (2408) o Saldo a Favor (1355) para contabilizar el cruce.',
        );
      }

      const neto2408 = Number((ivaGenerado - ivaDescontable).toFixed(2));
      if (Math.abs(neto2408) >= 0.01) {
        const lineas: any[] = [];
        if (neto2408 > 0) {
          lineas.push({
            cuenta_id: cta2408.id,
            debito: neto2408,
            credito: 0,
            glosa_detalle: `Cierre IVA neto período ${dto.anio}-P${dto.periodo}`,
          });
          lineas.push({
            cuenta_id: ctaPagar.id,
            debito: 0,
            credito: neto2408,
            glosa_detalle: `IVA por pagar Formulario 300 ${dto.anio}-P${dto.periodo}`,
          });
        } else {
          const montoFavor = Math.abs(neto2408);
          lineas.push({
            cuenta_id: ctaFavor.id,
            debito: montoFavor,
            credito: 0,
            glosa_detalle: `Saldo a favor IVA Formulario 300 ${dto.anio}-P${dto.periodo}`,
          });
          lineas.push({
            cuenta_id: cta2408.id,
            debito: 0,
            credito: montoFavor,
            glosa_detalle: `Cancelación IVA descontable en exceso ${dto.anio}-P${dto.periodo}`,
          });
        }

        const asiento = await this.asientosService.create({
          empresa_id: dto.empresa_id,
          tipo_comprobante: TipoComprobante.AJU,
          fecha_contable: dto.fecha_cierre || fechaFin,
          glosa_general: `Liquidación y Cruce IVA Formulario 300 (${dto.anio} P${dto.periodo})`,
          origen_sistema: 'TRIBUTARIO',
          origen_documento_tipo: 'CRUCE_IVA_300',
          origen_documento_id: `F300-${dto.empresa_id}-${dto.anio}-${dto.periodo}`,
          created_by: usuario?.id || usuario?.sub,
          lineas,
        });
        asientoCruceId = asiento.id;
      }
    }

    const declaracion = this.declaracionRepo.create({
      empresa_id: dto.empresa_id,
      tipo: TipoDeclaracionTributaria.FORMULARIO_300_IVA,
      anio: dto.anio,
      periodo: dto.periodo,
      datos_liquidacion: datosLiquidacion,
      valor_a_pagar: valorAPagar,
      saldo_a_favor: saldoAFavor,
      estado: asientoCruceId
        ? EstadoDeclaracionTributaria.CONTABILIZADA
        : EstadoDeclaracionTributaria.BORRADOR,
      asiento_causacion_id: asientoCruceId,
      created_by: usuario?.id || usuario?.sub || null,
    });

    return await this.declaracionRepo.save(declaracion);
  }

  /**
   * 2. Formulario 350 — Retención en la Fuente Mensual + Autorretención Especial Decreto 2201
   */
  async liquidarRetefuente350(dto: LiquidarRetefuente350Dto, usuario?: any) {
    const ultimoDia = new Date(dto.anio, dto.mes, 0).getDate();
    const fechaInicio = `${dto.anio}-${String(dto.mes).padStart(2, '0')}-01`;
    const fechaFin = `${dto.anio}-${String(dto.mes).padStart(2, '0')}-${String(ultimoDia).padStart(2, '0')}`;

    const conceptos = [
      { codigo: '236505', nombre: 'Rentas de Trabajo (Salarios)' },
      { codigo: '236515', nombre: 'Honorarios' },
      { codigo: '236520', nombre: 'Comisiones' },
      { codigo: '236525', nombre: 'Servicios' },
      { codigo: '236530', nombre: 'Arrendamientos' },
      { codigo: '236540', nombre: 'Compras' },
      { codigo: '236575', nombre: 'Autorretenciones Registradas' },
      { codigo: '2367', nombre: 'Retención de IVA (ReteIVA)' },
    ];

    const renglones: any[] = [];
    let totalRetenciones = 0;

    for (const c of conceptos) {
      const mov = await this.sumarMovimientosPorPrefijo(dto.empresa_id, c.codigo, fechaInicio, fechaFin);
      const neto = Number((mov.credito - mov.debito).toFixed(2));
      totalRetenciones += Math.max(0, neto);
      renglones.push({
        codigo_puc: c.codigo,
        concepto: c.nombre,
        base_gravable: mov.base,
        valor_retenido: Math.max(0, neto),
      });
    }

    // Cálculo de Autorretención Especial Renta (Decreto 2201) sobre ingresos operacionales (41)
    const ing41 = await this.sumarMovimientosPorPrefijo(dto.empresa_id, '41', fechaInicio, fechaFin);
    const baseAutorretencion = Math.max(0, Number((ing41.credito - ing41.debito).toFixed(2)));
    const tarifaAuto = Number(dto.tarifa_autorretencion_especial || 0);
    const autorretencionEspecialCalculada = Number(((baseAutorretencion * tarifaAuto) / 100).toFixed(2));

    const totalAPagar = Number((totalRetenciones + autorretencionEspecialCalculada).toFixed(2));

    const declaracion = this.declaracionRepo.create({
      empresa_id: dto.empresa_id,
      tipo: TipoDeclaracionTributaria.FORMULARIO_350_RETEFUENTE,
      anio: dto.anio,
      periodo: dto.mes,
      datos_liquidacion: {
        fecha_inicio: fechaInicio,
        fecha_fin: fechaFin,
        renglones,
        autorretencion_especial_decreto_2201: {
          base_ingresos_41: baseAutorretencion,
          tarifa_porcentaje: tarifaAuto,
          valor_calculado: autorretencionEspecialCalculada,
        },
        total_declaracion_350: totalAPagar,
      },
      valor_a_pagar: totalAPagar,
      saldo_a_favor: 0,
      estado: EstadoDeclaracionTributaria.BORRADOR,
      created_by: usuario?.id || usuario?.sub || null,
    });

    return await this.declaracionRepo.save(declaracion);
  }

  /**
   * 3. Declaración Territorial de ICA o ReteICA por Municipio DANE
   */
  async liquidarIcaOReteIca(dto: LiquidarIcaDto, usuario?: any) {
    const ultimoDia = new Date(dto.anio, dto.periodo, 0).getDate();
    const fechaInicio = `${dto.anio}-${String(dto.periodo).padStart(2, '0')}-01`;
    const fechaFin = `${dto.anio}-${String(dto.periodo).padStart(2, '0')}-${String(ultimoDia).padStart(2, '0')}`;

    let baseGravable = 0;
    let valorLiquidado = 0;

    if (dto.tipo === 'ICA') {
      const ing41 = await this.sumarMovimientosPorPrefijo(dto.empresa_id, '41', fechaInicio, fechaFin);
      baseGravable = Math.max(0, Number((ing41.credito - ing41.debito).toFixed(2)));
      valorLiquidado = Number(((baseGravable * dto.tarifa_por_mil) / 1000).toFixed(2));
    } else {
      const rete2368 = await this.sumarMovimientosPorPrefijo(dto.empresa_id, '2368', fechaInicio, fechaFin);
      baseGravable = rete2368.base;
      valorLiquidado = Math.max(0, Number((rete2368.credito - rete2368.debito).toFixed(2)));
    }

    const declaracion = this.declaracionRepo.create({
      empresa_id: dto.empresa_id,
      tipo:
        dto.tipo === 'ICA'
          ? TipoDeclaracionTributaria.ICA_TERRITORIAL
          : TipoDeclaracionTributaria.RETEICA,
      anio: dto.anio,
      periodo: dto.periodo,
      municipio_dane: dto.municipio_dane,
      datos_liquidacion: {
        fecha_inicio: fechaInicio,
        fecha_fin: fechaFin,
        municipio_dane: dto.municipio_dane,
        tarifa_por_mil: dto.tarifa_por_mil,
        base_gravable: baseGravable,
        impuesto_liquidado: valorLiquidado,
      },
      valor_a_pagar: valorLiquidado,
      saldo_a_favor: 0,
      estado: EstadoDeclaracionTributaria.BORRADOR,
      created_by: usuario?.id || usuario?.sub || null,
    });

    return await this.declaracionRepo.save(declaracion);
  }

  /**
   * 4. Provisión Impuesto de Renta (Formulario 110) & Tasa Mínima de Tributación (TTD 15% - Ley 2277)
   */
  async liquidarProvisionRenta110(dto: LiquidarRenta110Dto, usuario?: any) {
    const fechaInicio = `${dto.anio}-01-01`;
    const fechaFin = `${dto.anio}-12-31`;

    const ing = await this.sumarMovimientosPorPrefijo(dto.empresa_id, '4', fechaInicio, fechaFin);
    const gas = await this.sumarMovimientosPorPrefijo(dto.empresa_id, '5', fechaInicio, fechaFin);
    const cos6 = await this.sumarMovimientosPorPrefijo(dto.empresa_id, '6', fechaInicio, fechaFin);
    const cos7 = await this.sumarMovimientosPorPrefijo(dto.empresa_id, '7', fechaInicio, fechaFin);
    const gmf511595 = await this.sumarMovimientosPorPrefijo(dto.empresa_id, '511595', fechaInicio, fechaFin);

    const totalIngresos = Number((ing.credito - ing.debito).toFixed(2));
    const totalGastosCostos = Number(
      (gas.debito - gas.credito + (cos6.debito - cos6.credito) + (cos7.debito - cos7.credito)).toFixed(2),
    );
    const utilidadContable = Number((totalIngresos - totalGastosCostos).toFixed(2));

    // 50% del GMF (4x1000) es no deducible en Renta (Art. 115 E.T.)
    const gmfNoDeducible50 = Number(((gmf511595.debito - gmf511595.credito) * 0.5).toFixed(2));
    const gastosNoDeducibles = Number((Math.max(0, gmfNoDeducible50) + Number(dto.gastos_no_deducibles_adicionales || 0)).toFixed(2));

    const rentaLiquidaGravable = Math.max(0, Number((utilidadContable + gastosNoDeducibles).toFixed(2)));
    const tarifa = Number(dto.tarifa_renta ?? 35);
    const impuestoRentaBasico = Number(((rentaLiquidaGravable * tarifa) / 100).toFixed(2));

    // Tasa de Tributación Depurada (TTD mínima 15% - Ley 2277 de 2022)
    let tasaTributacionDepurada = 0;
    let impuestoAdicionalTtd = 0;
    if (utilidadContable > 0) {
      tasaTributacionDepurada = Number(((impuestoRentaBasico / utilidadContable) * 100).toFixed(2));
      if (tasaTributacionDepurada < 15) {
        const impuestoMinimo15 = Number((utilidadContable * 0.15).toFixed(2));
        impuestoAdicionalTtd = Math.max(0, Number((impuestoMinimo15 - impuestoRentaBasico).toFixed(2)));
      }
    }

    const totalImpuestoRenta = Number((impuestoRentaBasico + impuestoAdicionalTtd).toFixed(2));
    let asientoId: string | null = null;

    if (dto.contabilizar_provision && totalImpuestoRenta > 0) {
      const ctaGasto = await this.buscarCuentaAuxiliar(
        dto.empresa_id,
        dto.cuenta_gasto_renta_id,
        ['540505', '5405'],
        '5405',
      );
      const ctaPasivo = await this.buscarCuentaAuxiliar(
        dto.empresa_id,
        dto.cuenta_pasivo_renta_id,
        ['240405', '2404'],
        '2404',
      );
      if (!ctaGasto || !ctaPasivo) {
        throw new BadRequestException(
          'Faltan cuentas PUC de Provisión Impuesto de Renta (5405 / 2404).',
        );
      }

      const asiento = await this.asientosService.create({
        empresa_id: dto.empresa_id,
        tipo_comprobante: TipoComprobante.AJU,
        fecha_contable: dto.fecha_provision || fechaFin,
        glosa_general: `Provisión Impuesto de Renta F110 Año ${dto.anio} (Tarifa ${tarifa}% + TTD)`,
        origen_sistema: 'TRIBUTARIO',
        origen_documento_tipo: 'PROVISION_RENTA',
        origen_documento_id: `F110-${dto.empresa_id}-${dto.anio}`,
        created_by: usuario?.id || usuario?.sub,
        lineas: [
          {
            cuenta_id: ctaGasto.id,
            debito: totalImpuestoRenta,
            credito: 0,
            glosa_detalle: `Gasto provisión impuesto de renta ${dto.anio}`,
          },
          {
            cuenta_id: ctaPasivo.id,
            debito: 0,
            credito: totalImpuestoRenta,
            glosa_detalle: `Impuesto de renta por pagar ${dto.anio}`,
          },
        ],
      });
      asientoId = asiento.id;
    }

    const declaracion = this.declaracionRepo.create({
      empresa_id: dto.empresa_id,
      tipo: TipoDeclaracionTributaria.PROVISION_RENTA_110,
      anio: dto.anio,
      periodo: 1,
      datos_liquidacion: {
        total_ingresos: totalIngresos,
        total_gastos_costos: totalGastosCostos,
        utilidad_contable: utilidadContable,
        gmf_no_deducible_50: Math.max(0, gmfNoDeducible50),
        gastos_no_deducibles_totales: gastosNoDeducibles,
        renta_liquida_gravable: rentaLiquidaGravable,
        tarifa_renta_porcentaje: tarifa,
        impuesto_renta_basico: impuestoRentaBasico,
        tasa_tributacion_depurada_ttd_pct: tasaTributacionDepurada,
        alerta_ttd_menor_15: tasaTributacionDepurada < 15 && utilidadContable > 0,
        impuesto_adicional_ttd: impuestoAdicionalTtd,
        total_provision_renta: totalImpuestoRenta,
      },
      valor_a_pagar: totalImpuestoRenta,
      saldo_a_favor: 0,
      estado: asientoId
        ? EstadoDeclaracionTributaria.CONTABILIZADA
        : EstadoDeclaracionTributaria.BORRADOR,
      asiento_causacion_id: asientoId,
      created_by: usuario?.id || usuario?.sub || null,
    });

    await this.auditoriaService.registrarLog({
      empresa_id: dto.empresa_id,
      usuario_id: usuario?.id || usuario?.sub || null,
      usuario_email: usuario?.email || 'sistema@pacyolo.com',
      metodo_http: 'POST',
      ruta: '/api/v1/tributario/declaraciones/renta-110',
      accion: 'LIQUIDACION_PROVISION_RENTA_110',
      modulo: 'TRIBUTARIO',
      entidad_id: declaracion.id,
      datos_nuevos: { anio: dto.anio, total_impuesto_renta: totalImpuestoRenta },
    });

    return await this.declaracionRepo.save(declaracion);
  }
}
