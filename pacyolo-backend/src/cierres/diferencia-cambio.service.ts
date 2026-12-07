import { Injectable, BadRequestException, Inject, forwardRef } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Like } from 'typeorm';
import {
  Asiento,
  AsientoLinea,
  EstadoAsiento,
  TipoComprobante,
} from '../asientos/entities/asiento.entity.js';
import { PucCuenta, NaturalezaCuenta } from '../puc/entities/puc.entity.js';
import { AsientosService } from '../asientos/asientos.service.js';
import { AuditoriaService } from '../auditoria/auditoria.service.js';
import { DiferenciaCambioDto } from './dto/diferencia-cambio.dto.js';

export interface ResultadoPartidaDxC {
  cuenta_id: string;
  cuenta_codigo: string;
  cuenta_nombre: string;
  tercero_id?: string | null;
  saldo_moneda_extranjera: number;
  saldo_libros_cop: number;
  saldo_reexpresado_cop: number;
  diferencia_cop: number;
  tipo_ajuste: 'INGRESO_DXC' | 'GASTO_DXC' | 'SIN_DIFERENCIA';
}

@Injectable()
export class DiferenciaCambioService {
  constructor(
    @InjectRepository(AsientoLinea)
    private readonly lineaRepo: Repository<AsientoLinea>,
    @InjectRepository(PucCuenta)
    private readonly pucRepo: Repository<PucCuenta>,
    @Inject(forwardRef(() => AsientosService))
    private readonly asientosService: AsientosService,
    private readonly auditoriaService: AuditoriaService,
  ) {}

  private async buscarCuentaAuxiliarPorPrefijo(
    empresaId: string,
    codigosExactos: string[],
    prefijoFallback: string,
  ): Promise<PucCuenta | null> {
    for (const codigo of codigosExactos) {
      const exacta = await this.pucRepo.findOne({
        where: { empresa_id: empresaId, codigo, permite_movimiento: true },
      });
      if (exacta) return exacta;
    }

    return await this.pucRepo.findOne({
      where: {
        empresa_id: empresaId,
        codigo: Like(`${prefijoFallback}%`),
        permite_movimiento: true,
      },
      order: { codigo: 'ASC' },
    });
  }

  private async obtenerSaldoLibrosCop(
    empresaId: string,
    cuenta: PucCuenta,
    fechaCorte: string,
    terceroId?: string,
  ): Promise<number> {
    const qb = this.lineaRepo
      .createQueryBuilder('linea')
      .innerJoin(Asiento, 'asiento', 'asiento.id = linea.asiento_id')
      .where('asiento.empresa_id = :empresaId', { empresaId })
      .andWhere('asiento.estado = :estado', { estado: EstadoAsiento.CONTABILIZADO })
      .andWhere("(asiento.origen_documento_tipo IS NULL OR asiento.origen_documento_tipo <> 'REVERSION_NIIF')")
      .andWhere('asiento.fecha_contable <= :fechaCorte', { fechaCorte })
      .andWhere('linea.cuenta_id = :cuentaId', { cuentaId: cuenta.id });

    if (terceroId) {
      qb.andWhere('linea.tercero_id = :terceroId', { terceroId });
    }

    const row = await qb
      .select('COALESCE(SUM(linea.debito), 0)', 'total_debito')
      .addSelect('COALESCE(SUM(linea.credito), 0)', 'total_credito')
      .getRawOne();

    const deb = Number(row?.total_debito || 0);
    const cred = Number(row?.total_credito || 0);

    return cuenta.naturaleza === NaturalezaCuenta.DEBITO
      ? Number((deb - cred).toFixed(2))
      : Number((cred - deb).toFixed(2));
  }

  /**
   * Previsualiza el ajuste por Diferencia en Cambio (NIC 21) según TRM de cierre.
   */
  async previsualizar(dto: DiferenciaCambioDto) {
    const cuentaIngresoDxC = await this.buscarCuentaAuxiliarPorPrefijo(
      dto.empresa_id,
      ['421020', '4210'],
      '4210',
    );
    const cuentaGastoDxC = await this.buscarCuentaAuxiliarPorPrefijo(
      dto.empresa_id,
      ['530525', '5305'],
      '5305',
    );

    const cuentasFaltantes: string[] = [];
    if (!cuentaIngresoDxC) cuentasFaltantes.push('421020 (Ingreso Diferencia en Cambio)');
    if (!cuentaGastoDxC) cuentasFaltantes.push('530525 (Gasto Diferencia en Cambio)');

    const detallePartidas: ResultadoPartidaDxC[] = [];
    const lineasPropuestas: Array<{
      cuenta_id: string;
      cuenta_codigo: string;
      cuenta_nombre: string;
      tercero_id?: string;
      debito: number;
      credito: number;
      glosa_detalle: string;
    }> = [];

    for (const p of dto.partidas) {
      const cuenta = await this.pucRepo.findOne({
        where: { id: p.cuenta_id, empresa_id: dto.empresa_id },
      });
      if (!cuenta) {
        throw new BadRequestException(`Cuenta PUC ${p.cuenta_id} no encontrada en la empresa.`);
      }

      const saldoLibros = await this.obtenerSaldoLibrosCop(
        dto.empresa_id,
        cuenta,
        dto.fecha_ajuste,
        p.tercero_id,
      );
      const saldoReexpresado = Number((p.saldo_moneda_extranjera * dto.trm_cierre).toFixed(2));
      const diferencia = Number((saldoReexpresado - saldoLibros).toFixed(2));

      if (Math.abs(diferencia) < 0.01) {
        detallePartidas.push({
          cuenta_id: cuenta.id,
          cuenta_codigo: cuenta.codigo,
          cuenta_nombre: cuenta.nombre,
          tercero_id: p.tercero_id ?? null,
          saldo_moneda_extranjera: p.saldo_moneda_extranjera,
          saldo_libros_cop: saldoLibros,
          saldo_reexpresado_cop: saldoReexpresado,
          diferencia_cop: 0,
          tipo_ajuste: 'SIN_DIFERENCIA',
        });
        continue;
      }

      const esNaturalezaDebito = cuenta.naturaleza === NaturalezaCuenta.DEBITO;
      // Para activo (DEBITO): diferencia > 0 => Ingreso; diferencia < 0 => Gasto
      // Para pasivo (CREDITO): diferencia > 0 => Gasto; diferencia < 0 => Ingreso
      const esIngreso = esNaturalezaDebito ? diferencia > 0 : diferencia < 0;
      const monto = Math.abs(diferencia);

      detallePartidas.push({
        cuenta_id: cuenta.id,
        cuenta_codigo: cuenta.codigo,
        cuenta_nombre: cuenta.nombre,
        tercero_id: p.tercero_id ?? null,
        saldo_moneda_extranjera: p.saldo_moneda_extranjera,
        saldo_libros_cop: saldoLibros,
        saldo_reexpresado_cop: saldoReexpresado,
        diferencia_cop: diferencia,
        tipo_ajuste: esIngreso ? 'INGRESO_DXC' : 'GASTO_DXC',
      });

      const glosaBase = `NIC 21 DxC (${dto.moneda} @ ${dto.trm_cierre}) ${p.descripcion || cuenta.codigo}`;

      if (esIngreso && cuentaIngresoDxC) {
        // Aumenta activo (Deb) o disminuye pasivo (Deb) <-> Crédito 421020
        lineasPropuestas.push({
          cuenta_id: cuenta.id,
          cuenta_codigo: cuenta.codigo,
          cuenta_nombre: cuenta.nombre,
          tercero_id: p.tercero_id,
          debito: monto,
          credito: 0,
          glosa_detalle: glosaBase,
        });
        lineasPropuestas.push({
          cuenta_id: cuentaIngresoDxC.id,
          cuenta_codigo: cuentaIngresoDxC.codigo,
          cuenta_nombre: cuentaIngresoDxC.nombre,
          tercero_id: p.tercero_id,
          debito: 0,
          credito: monto,
          glosa_detalle: `Ingreso diferencia en cambio ${dto.moneda}`,
        });
      } else if (!esIngreso && cuentaGastoDxC) {
        // Disminuye activo (Cred) o aumenta pasivo (Cred) <-> Débito 530525
        lineasPropuestas.push({
          cuenta_id: cuentaGastoDxC.id,
          cuenta_codigo: cuentaGastoDxC.codigo,
          cuenta_nombre: cuentaGastoDxC.nombre,
          tercero_id: p.tercero_id,
          debito: monto,
          credito: 0,
          glosa_detalle: `Gasto diferencia en cambio ${dto.moneda}`,
        });
        lineasPropuestas.push({
          cuenta_id: cuenta.id,
          cuenta_codigo: cuenta.codigo,
          cuenta_nombre: cuenta.nombre,
          tercero_id: p.tercero_id,
          debito: 0,
          credito: monto,
          glosa_detalle: glosaBase,
        });
      }
    }

    return {
      empresa_id: dto.empresa_id,
      anio: dto.anio,
      mes: dto.mes,
      moneda: dto.moneda,
      trm_cierre: dto.trm_cierre,
      cuentas_requeridas_ok: cuentasFaltantes.length === 0,
      cuentas_faltantes: cuentasFaltantes,
      detalle_partidas: detallePartidas,
      lineas_propuestas: lineasPropuestas,
    };
  }

  /**
   * Contabiliza el comprobante AJU por Diferencia en Cambio NIIF (NIC 21)
   */
  async ejecutar(dto: DiferenciaCambioDto, usuario?: any) {
    const preview = await this.previsualizar(dto);

    if (!preview.cuentas_requeridas_ok) {
      throw new BadRequestException(
        `Faltan cuentas auxiliares en el PUC para diferencia en cambio: ${preview.cuentas_faltantes.join(', ')}`,
      );
    }

    if (preview.lineas_propuestas.length === 0) {
      throw new BadRequestException(
        'No existen diferencias en cambio significativas (>= $0.01) para contabilizar.',
      );
    }

    const asiento = await this.asientosService.create({
      empresa_id: dto.empresa_id,
      tipo_comprobante: TipoComprobante.AJU,
      fecha_contable: dto.fecha_ajuste,
      glosa_general: `Ajuste Diferencia en Cambio NIC 21 (${dto.moneda} TRM ${dto.trm_cierre}) - ${dto.anio}-${String(dto.mes).padStart(2, '0')}`,
      origen_sistema: 'DIFERENCIA_CAMBIO_NIC21',
      origen_documento_tipo: 'AJUSTE_NIC21',
      origen_documento_id: `${dto.empresa_id}-${dto.anio}-${dto.mes}-${dto.moneda}`,
      created_by: usuario?.id || usuario?.sub,
      lineas: preview.lineas_propuestas.map((l) => ({
        cuenta_id: l.cuenta_id,
        tercero_id: l.tercero_id,
        debito: l.debito,
        credito: l.credito,
        glosa_detalle: l.glosa_detalle,
        documento_referencia: `NIC21-${dto.moneda}-${dto.anio}${String(dto.mes).padStart(2, '0')}`,
      })),
    });

    await this.auditoriaService.registrarLog({
      empresa_id: dto.empresa_id,
      usuario_id: usuario?.id || usuario?.sub || null,
      usuario_email: usuario?.email || 'sistema@pacyolo.com',
      metodo_http: 'POST',
      ruta: '/api/v1/cierres/diferencia-cambio/ejecutar',
      accion: 'AJUSTE_DIFERENCIA_CAMBIO_NIC21',
      modulo: 'CIERRES',
      entidad_id: asiento.id,
      datos_nuevos: {
        moneda: dto.moneda,
        trm_cierre: dto.trm_cierre,
        numero_comprobante: asiento.numero_comprobante,
      },
    });

    return { asiento, detalle: preview.detalle_partidas };
  }
}
