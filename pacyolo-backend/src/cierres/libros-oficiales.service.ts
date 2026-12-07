import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between } from 'typeorm';
import { Asiento, AsientoLinea, EstadoAsiento } from '../asientos/entities/asiento.entity.js';
import { PucCuenta, NaturalezaCuenta } from '../puc/entities/puc.entity.js';
import { ConsultasJerarquicasService } from './consultas-jerarquicas.service.js';

@Injectable()
export class LibrosOficialesService {
  constructor(
    @InjectRepository(Asiento)
    private readonly asientoRepo: Repository<Asiento>,
    @InjectRepository(AsientoLinea)
    private readonly lineaRepo: Repository<AsientoLinea>,
    @InjectRepository(PucCuenta)
    private readonly pucRepo: Repository<PucCuenta>,
    private readonly consultasService: ConsultasJerarquicasService,
  ) {}

  /**
   * 11.5.A — Libro Mayor y Balances mensual (niveles 1 a 5, por defecto nivel 3 Cuenta)
   */
  async libroMayorYBalances(
    empresaId: string,
    anio: number,
    mes: number,
    nivelMax = 3,
  ) {
    const ultimoDia = new Date(anio, mes, 0).getDate();
    const fechaInicio = `${anio}-${String(mes).padStart(2, '0')}-01`;
    const fechaFin = `${anio}-${String(mes).padStart(2, '0')}-${String(ultimoDia).padStart(2, '0')}`;

    const nodos = await this.consultasService.consultarPucJerarquico(
      empresaId,
      fechaInicio,
      fechaFin,
      nivelMax,
      false,
    );

    const filas = nodos.map((n) => {
      const esDebito = n.naturaleza === NaturalezaCuenta.DEBITO;
      const iniDeb = esDebito ? (n.saldo_inicial >= 0 ? n.saldo_inicial : 0) : (n.saldo_inicial < 0 ? Math.abs(n.saldo_inicial) : 0);
      const iniCred = !esDebito ? (n.saldo_inicial >= 0 ? n.saldo_inicial : 0) : (n.saldo_inicial < 0 ? Math.abs(n.saldo_inicial) : 0);
      const finDeb = esDebito ? (n.saldo_final >= 0 ? n.saldo_final : 0) : (n.saldo_final < 0 ? Math.abs(n.saldo_final) : 0);
      const finCred = !esDebito ? (n.saldo_final >= 0 ? n.saldo_final : 0) : (n.saldo_final < 0 ? Math.abs(n.saldo_final) : 0);

      return {
        ...n,
        saldo_inicial_debito: Number(iniDeb.toFixed(2)),
        saldo_inicial_credito: Number(iniCred.toFixed(2)),
        saldo_final_debito: Number(finDeb.toFixed(2)),
        saldo_final_credito: Number(finCred.toFixed(2)),
      };
    });

    // Los totales oficiales se calculan sobre el nivel más detallado consultado (o nivel 1 Clase para evitar doble conteo)
    const filasNivel1 = filas.filter((f) => f.nivel_profundidad === 1);
    const totales = filasNivel1.reduce(
      (acc, f) => ({
        saldo_inicial_debito: Number((acc.saldo_inicial_debito + f.saldo_inicial_debito).toFixed(2)),
        saldo_inicial_credito: Number((acc.saldo_inicial_credito + f.saldo_inicial_credito).toFixed(2)),
        debitos_periodo: Number((acc.debitos_periodo + f.debitos_periodo).toFixed(2)),
        creditos_periodo: Number((acc.creditos_periodo + f.creditos_periodo).toFixed(2)),
        saldo_final_debito: Number((acc.saldo_final_debito + f.saldo_final_debito).toFixed(2)),
        saldo_final_credito: Number((acc.saldo_final_credito + f.saldo_final_credito).toFixed(2)),
      }),
      {
        saldo_inicial_debito: 0,
        saldo_inicial_credito: 0,
        debitos_periodo: 0,
        creditos_periodo: 0,
        saldo_final_debito: 0,
        saldo_final_credito: 0,
      },
    );

    return {
      libro: 'LIBRO_MAYOR_Y_BALANCES',
      empresa_id: empresaId,
      anio,
      mes,
      fecha_inicio: fechaInicio,
      fecha_fin: fechaFin,
      nivel_max: nivelMax,
      filas,
      totales,
    };
  }

  /**
   * 11.5.B — Libro Diario Columnario mensual clasificado por tipo de comprobante
   */
  async libroDiarioColumnario(empresaId: string, anio: number, mes: number) {
    const ultimoDia = new Date(anio, mes, 0).getDate();
    const fechaInicio = `${anio}-${String(mes).padStart(2, '0')}-01`;
    const fechaFin = `${anio}-${String(mes).padStart(2, '0')}-${String(ultimoDia).padStart(2, '0')}`;

    const asientos = await this.asientoRepo.find({
      where: {
        empresa_id: empresaId,
        estado: EstadoAsiento.CONTABILIZADO,
        fecha_contable: Between(new Date(fechaInicio), new Date(fechaFin)),
      },
      relations: { lineas: { cuenta: true } },
      order: { fecha_contable: 'ASC', consecutivo: 'ASC' },
    });

    const resumenPorTipoMap = new Map<
      string,
      { tipo_comprobante: string; cantidad_comprobantes: number; total_debito: number; total_credito: number }
    >();

    const detalleCuentasPorTipoMap = new Map<
      string,
      { tipo_comprobante: string; cuenta_codigo: string; cuenta_nombre: string; debito: number; credito: number }
    >();

    let granTotalDebito = 0;
    let granTotalCredito = 0;

    for (const a of asientos) {
      if (a.origen_documento_tipo === 'REVERSION_NIIF') continue;
      const deb = Number(a.total_debito || 0);
      const cred = Number(a.total_credito || 0);
      granTotalDebito += deb;
      granTotalCredito += cred;

      const actualTipo = resumenPorTipoMap.get(a.tipo_comprobante) ?? {
        tipo_comprobante: a.tipo_comprobante,
        cantidad_comprobantes: 0,
        total_debito: 0,
        total_credito: 0,
      };
      actualTipo.cantidad_comprobantes += 1;
      actualTipo.total_debito = Number((actualTipo.total_debito + deb).toFixed(2));
      actualTipo.total_credito = Number((actualTipo.total_credito + cred).toFixed(2));
      resumenPorTipoMap.set(a.tipo_comprobante, actualTipo);

      for (const l of a.lineas || []) {
        const cod = l.cuenta?.codigo || 'S/C';
        const nom = l.cuenta?.nombre || 'Sin Cuenta';
        const key = `${a.tipo_comprobante}::${cod}`;
        const det = detalleCuentasPorTipoMap.get(key) ?? {
          tipo_comprobante: a.tipo_comprobante,
          cuenta_codigo: cod,
          cuenta_nombre: nom,
          debito: 0,
          credito: 0,
        };
        det.debito = Number((det.debito + Number(l.debito || 0)).toFixed(2));
        det.credito = Number((det.credito + Number(l.credito || 0)).toFixed(2));
        detalleCuentasPorTipoMap.set(key, det);
      }
    }

    return {
      libro: 'LIBRO_DIARIO_COLUMNARIO',
      empresa_id: empresaId,
      anio,
      mes,
      fecha_inicio: fechaInicio,
      fecha_fin: fechaFin,
      total_comprobantes: asientos.length,
      resumen_por_tipo: Array.from(resumenPorTipoMap.values()),
      detalle_cuentas_por_tipo: Array.from(detalleCuentasPorTipoMap.values()).sort((a, b) =>
        `${a.tipo_comprobante}-${a.cuenta_codigo}`.localeCompare(`${b.tipo_comprobante}-${b.cuenta_codigo}`),
      ),
      totales: {
        total_debito: Number(granTotalDebito.toFixed(2)),
        total_credito: Number(granTotalCredito.toFixed(2)),
      },
    };
  }

  /**
   * 11.6.A — Libro Auxiliar Integral con saldo progresivo por cuenta y tercero opcional
   */
  async libroAuxiliarIntegral(
    empresaId: string,
    cuentaId: string,
    fechaInicio: string,
    fechaFin: string,
    terceroId?: string,
  ) {
    const cuenta = await this.pucRepo.findOne({
      where: { id: cuentaId, empresa_id: empresaId },
    });
    if (!cuenta) {
      throw new NotFoundException(`Cuenta PUC ${cuentaId} no encontrada en la empresa.`);
    }

    const qbIni = this.lineaRepo
      .createQueryBuilder('linea')
      .innerJoin(Asiento, 'asiento', 'asiento.id = linea.asiento_id')
      .innerJoin(PucCuenta, 'puc', 'puc.id = linea.cuenta_id')
      .where('asiento.empresa_id = :empresaId', { empresaId })
      .andWhere('asiento.estado = :estado', { estado: EstadoAsiento.CONTABILIZADO })
      .andWhere("(asiento.origen_documento_tipo IS NULL OR asiento.origen_documento_tipo <> 'REVERSION_NIIF')")
      .andWhere('asiento.fecha_contable < :fechaInicio', { fechaInicio })
      .andWhere('puc.codigo LIKE :prefijo', { prefijo: `${cuenta.codigo}%` });

    if (terceroId) {
      qbIni.andWhere('linea.tercero_id = :terceroId', { terceroId });
    }

    const rowIni = await qbIni
      .select('COALESCE(SUM(linea.debito), 0)', 'deb')
      .addSelect('COALESCE(SUM(linea.credito), 0)', 'cred')
      .getRawOne();

    const debIni = Number(rowIni?.deb || 0);
    const credIni = Number(rowIni?.cred || 0);
    const esDebito = cuenta.naturaleza === NaturalezaCuenta.DEBITO;
    let saldoProgresivo = esDebito
      ? Number((debIni - credIni).toFixed(2))
      : Number((credIni - debIni).toFixed(2));
    const saldoInicial = saldoProgresivo;

    const qbMovs = this.lineaRepo
      .createQueryBuilder('linea')
      .innerJoinAndSelect('linea.asiento', 'asiento')
      .innerJoinAndSelect('linea.cuenta', 'puc')
      .leftJoinAndSelect('linea.tercero', 'tercero')
      .where('asiento.empresa_id = :empresaId', { empresaId })
      .andWhere('asiento.estado = :estado', { estado: EstadoAsiento.CONTABILIZADO })
      .andWhere("(asiento.origen_documento_tipo IS NULL OR asiento.origen_documento_tipo <> 'REVERSION_NIIF')")
      .andWhere('asiento.fecha_contable >= :fechaInicio', { fechaInicio })
      .andWhere('asiento.fecha_contable <= :fechaFin', { fechaFin })
      .andWhere('puc.codigo LIKE :prefijo', { prefijo: `${cuenta.codigo}%` });

    if (terceroId) {
      qbMovs.andWhere('linea.tercero_id = :terceroId', { terceroId });
    }

    const lineas = await qbMovs
      .orderBy('asiento.fecha_contable', 'ASC')
      .addOrderBy('asiento.consecutivo', 'ASC')
      .addOrderBy('linea.id', 'ASC')
      .getMany();

    let totalDebitos = 0;
    let totalCreditos = 0;

    const movimientos = lineas.map((l) => {
      const deb = Number(l.debito || 0);
      const cred = Number(l.credito || 0);
      totalDebitos += deb;
      totalCreditos += cred;

      saldoProgresivo = esDebito
        ? Number((saldoProgresivo + deb - cred).toFixed(2))
        : Number((saldoProgresivo + cred - deb).toFixed(2));

      return {
        id: l.id,
        fecha_contable: l.asiento?.fecha_contable,
        numero_comprobante: l.asiento?.numero_comprobante,
        tipo_comprobante: l.asiento?.tipo_comprobante,
        cuenta_codigo: l.cuenta?.codigo,
        cuenta_nombre: l.cuenta?.nombre,
        tercero_nit: l.tercero?.numero_identificacion || null,
        tercero_nombre:
          l.tercero?.razon_social || l.tercero?.nombre_completo || null,
        documento_referencia: l.documento_referencia || null,
        glosa_detalle: l.glosa_detalle,
        debito: deb,
        credito: cred,
        saldo_progresivo: saldoProgresivo,
      };
    });

    return {
      libro: 'LIBRO_AUXILIAR_INTEGRAL',
      empresa_id: empresaId,
      cuenta: {
        id: cuenta.id,
        codigo: cuenta.codigo,
        nombre: cuenta.nombre,
        naturaleza: cuenta.naturaleza,
      },
      fecha_inicio: fechaInicio,
      fecha_fin: fechaFin,
      tercero_id: terceroId ?? null,
      saldo_inicial: saldoInicial,
      total_debitos: Number(totalDebitos.toFixed(2)),
      total_creditos: Number(totalCreditos.toFixed(2)),
      saldo_final: saldoProgresivo,
      movimientos,
    };
  }

  /**
   * 11.6.B — Libro de Inventarios y Balances anual (al 31 de diciembre del año fiscal)
   */
  async libroInventariosYBalances(empresaId: string, anio: number) {
    const fechaCorte = `${anio}-12-31`;
    const nodos = await this.consultasService.consultarPucJerarquico(
      empresaId,
      `${anio}-01-01`,
      fechaCorte,
      5,
      false,
    );

    const activos = nodos.filter((n) => n.codigo.startsWith('1'));
    const pasivos = nodos.filter((n) => n.codigo.startsWith('2'));
    const patrimonio = nodos.filter((n) => n.codigo.startsWith('3'));

    const totalActivo = activos.find((n) => n.codigo === '1')?.saldo_final ?? 0;
    const totalPasivo = pasivos.find((n) => n.codigo === '2')?.saldo_final ?? 0;
    const totalPatrimonio = patrimonio.find((n) => n.codigo === '3')?.saldo_final ?? 0;

    return {
      libro: 'LIBRO_INVENTARIOS_Y_BALANCES',
      empresa_id: empresaId,
      anio,
      fecha_corte: fechaCorte,
      activos,
      pasivos,
      patrimonio,
      resumen_ecuacion_patrimonial: {
        total_activo: totalActivo,
        total_pasivo: totalPasivo,
        total_patrimonio: totalPatrimonio,
        pasivo_mas_patrimonio: Number((totalPasivo + totalPatrimonio).toFixed(2)),
        diferencia_ecuacion: Number((totalActivo - (totalPasivo + totalPatrimonio)).toFixed(2)),
      },
    };
  }
}
