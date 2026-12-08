import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PucCuenta, NaturalezaCuenta } from '../puc/entities/puc.entity.js';
import { Asiento, AsientoLinea, EstadoAsiento } from '../asientos/entities/asiento.entity.js';
import { Tercero } from '../terceros/entities/tercero.entity.js';

export interface NodoPucJerarquico {
  id: string;
  codigo: string;
  nombre: string;
  nivel_profundidad: number; // 1: Clase, 2: Grupo, 3: Cuenta, 4: Subcuenta, 5: Auxiliar
  clase: string;
  naturaleza: NaturalezaCuenta;
  permite_movimiento: boolean;
  saldo_inicial: number;
  debitos_periodo: number;
  creditos_periodo: number;
  saldo_final: number;
}

export interface DrillDownTerceroItem {
  tercero_id: string | null;
  numero_identificacion: string;
  nombre_tercero: string;
  saldo_inicial: number;
  debitos_periodo: number;
  creditos_periodo: number;
  saldo_final: number;
}

@Injectable()
export class ConsultasJerarquicasService {
  constructor(
    @InjectRepository(PucCuenta)
    private readonly pucRepo: Repository<PucCuenta>,
    @InjectRepository(AsientoLinea)
    private readonly lineaRepo: Repository<AsientoLinea>,
  ) {}

  obtenerNivelProfundidad(codigo: string): number {
    const len = (codigo || '').trim().length;
    if (len <= 1) return 1;
    if (len <= 2) return 2;
    if (len <= 4) return 3;
    if (len <= 6) return 4;
    return 5;
  }

  private obtenerPrefijosAncestros(codigo: string): string[] {
    const prefijos = new Set<string>();
    if (codigo.length >= 1) prefijos.add(codigo.slice(0, 1));
    if (codigo.length >= 2) prefijos.add(codigo.slice(0, 2));
    if (codigo.length >= 4) prefijos.add(codigo.slice(0, 4));
    if (codigo.length >= 6) prefijos.add(codigo.slice(0, 6));
    prefijos.add(codigo);
    return Array.from(prefijos);
  }

  /**
   * Genera el balance jerárquico consolidado del PUC (Niveles 1 al 5) con saldo inicial, movimientos y saldo final.
   */
  async consultarPucJerarquico(
    empresaId: string,
    fechaInicio: string,
    fechaFin: string,
    nivelMax = 5,
    incluirCero = false,
  ): Promise<NodoPucJerarquico[]> {
    const cuentas = await this.pucRepo.find({
      where: { empresa_id: empresaId },
      order: { codigo: 'ASC' },
    });

    const inicialesRaw = await this.lineaRepo
      .createQueryBuilder('linea')
      .innerJoin(Asiento, 'asiento', 'asiento.id = linea.asiento_id')
      .where('asiento.empresa_id = :empresaId', { empresaId })
      .andWhere('asiento.estado = :estado', { estado: EstadoAsiento.CONTABILIZADO })
      .andWhere("(asiento.origen_documento_tipo IS NULL OR asiento.origen_documento_tipo <> 'REVERSION_NIIF')")
      .andWhere('asiento.fecha_contable < :fechaInicio', { fechaInicio })
      .select('linea.cuenta_id', 'cuenta_id')
      .addSelect('COALESCE(SUM(linea.debito), 0)', 'deb')
      .addSelect('COALESCE(SUM(linea.credito), 0)', 'cred')
      .groupBy('linea.cuenta_id')
      .getRawMany();

    const periodoRaw = await this.lineaRepo
      .createQueryBuilder('linea')
      .innerJoin(Asiento, 'asiento', 'asiento.id = linea.asiento_id')
      .where('asiento.empresa_id = :empresaId', { empresaId })
      .andWhere('asiento.estado = :estado', { estado: EstadoAsiento.CONTABILIZADO })
      .andWhere("(asiento.origen_documento_tipo IS NULL OR asiento.origen_documento_tipo <> 'REVERSION_NIIF')")
      .andWhere('asiento.fecha_contable >= :fechaInicio', { fechaInicio })
      .andWhere('asiento.fecha_contable <= :fechaFin', { fechaFin })
      .select('linea.cuenta_id', 'cuenta_id')
      .addSelect('COALESCE(SUM(linea.debito), 0)', 'deb')
      .addSelect('COALESCE(SUM(linea.credito), 0)', 'cred')
      .groupBy('linea.cuenta_id')
      .getRawMany();

    const cuentaPorId = new Map<string, PucCuenta>();
    cuentas.forEach((c) => cuentaPorId.set(c.id, c));

    const acumuladorPorCodigo = new Map<
      string,
      { debIni: number; credIni: number; debPer: number; credPer: number }
    >();

    const sumarA = (codigo: string, campo: 'ini' | 'per', deb: number, cred: number) => {
      for (const prefijo of this.obtenerPrefijosAncestros(codigo)) {
        const acc = acumuladorPorCodigo.get(prefijo) ?? {
          debIni: 0,
          credIni: 0,
          debPer: 0,
          credPer: 0,
        };
        if (campo === 'ini') {
          acc.debIni += deb;
          acc.credIni += cred;
        } else {
          acc.debPer += deb;
          acc.credPer += cred;
        }
        acumuladorPorCodigo.set(prefijo, acc);
      }
    };

    for (const row of inicialesRaw) {
      const c = cuentaPorId.get(row.cuenta_id);
      if (c) sumarA(c.codigo, 'ini', Number(row.deb || 0), Number(row.cred || 0));
    }

    for (const row of periodoRaw) {
      const c = cuentaPorId.get(row.cuenta_id);
      if (c) sumarA(c.codigo, 'per', Number(row.deb || 0), Number(row.cred || 0));
    }

    const resultado: NodoPucJerarquico[] = [];
    for (const c of cuentas) {
      const nivelProf = this.obtenerNivelProfundidad(c.codigo);
      if (nivelProf > nivelMax) continue;

      const acc = acumuladorPorCodigo.get(c.codigo) ?? {
        debIni: 0,
        credIni: 0,
        debPer: 0,
        credPer: 0,
      };

      const saldoInicial =
        c.naturaleza === NaturalezaCuenta.DEBITO
          ? Number((acc.debIni - acc.credIni).toFixed(2))
          : Number((acc.credIni - acc.debIni).toFixed(2));

      const debPer = Number(acc.debPer.toFixed(2));
      const credPer = Number(acc.credPer.toFixed(2));

      const saldoFinal =
        c.naturaleza === NaturalezaCuenta.DEBITO
          ? Number((saldoInicial + debPer - credPer).toFixed(2))
          : Number((saldoInicial + credPer - debPer).toFixed(2));

      const tieneDatos =
        Math.abs(saldoInicial) >= 0.01 ||
        debPer >= 0.01 ||
        credPer >= 0.01 ||
        Math.abs(saldoFinal) >= 0.01;

      if (!incluirCero && !tieneDatos) continue;

      resultado.push({
        id: c.id,
        codigo: c.codigo,
        nombre: c.nombre,
        nivel_profundidad: nivelProf,
        clase: c.clase,
        naturaleza: c.naturaleza,
        permite_movimiento: c.permite_movimiento,
        saldo_inicial: saldoInicial,
        debitos_periodo: debPer,
        creditos_periodo: credPer,
        saldo_final: saldoFinal,
      });
    }

    return resultado;
  }

  /**
   * Drill-down analítico por tercero para una cuenta contable o prefijo jerárquico.
   */
  async drillDownPorTercero(
    empresaId: string,
    cuentaId: string,
    fechaInicio: string,
    fechaFin: string,
  ): Promise<{ cuenta: PucCuenta; terceros: DrillDownTerceroItem[] }> {
    const cuenta = await this.pucRepo.findOne({
      where: { id: cuentaId, empresa_id: empresaId },
    });
    if (!cuenta) {
      throw new NotFoundException(`Cuenta PUC ${cuentaId} no encontrada en la empresa.`);
    }

    const inicialesRaw = await this.lineaRepo
      .createQueryBuilder('linea')
      .innerJoin(Asiento, 'asiento', 'asiento.id = linea.asiento_id')
      .innerJoin(PucCuenta, 'puc', 'puc.id = linea.cuenta_id')
      .leftJoin(Tercero, 'tercero', 'tercero.id = linea.tercero_id')
      .where('asiento.empresa_id = :empresaId', { empresaId })
      .andWhere('asiento.estado = :estado', { estado: EstadoAsiento.CONTABILIZADO })
      .andWhere("(asiento.origen_documento_tipo IS NULL OR asiento.origen_documento_tipo <> 'REVERSION_NIIF')")
      .andWhere('asiento.fecha_contable < :fechaInicio', { fechaInicio })
      .andWhere('puc.codigo LIKE :prefijo', { prefijo: `${cuenta.codigo}%` })
      .select('linea.tercero_id', 'tercero_id')
      .addSelect('COALESCE(tercero.numero_identificacion, \'SIN_NIT\')', 'numero_identificacion')
      .addSelect(
        'COALESCE(NULLIF(tercero.razon_social, \'\'), tercero.nombre_completo, \'Sin Tercero Asignado\')',
        'nombre_tercero',
      )
      .addSelect('COALESCE(SUM(linea.debito), 0)', 'deb')
      .addSelect('COALESCE(SUM(linea.credito), 0)', 'cred')
      .groupBy('linea.tercero_id')
      .addGroupBy('tercero.numero_identificacion')
      .addGroupBy('tercero.razon_social')
      .addGroupBy('tercero.nombre_completo')
      .getRawMany();

    const periodoRaw = await this.lineaRepo
      .createQueryBuilder('linea')
      .innerJoin(Asiento, 'asiento', 'asiento.id = linea.asiento_id')
      .innerJoin(PucCuenta, 'puc', 'puc.id = linea.cuenta_id')
      .leftJoin(Tercero, 'tercero', 'tercero.id = linea.tercero_id')
      .where('asiento.empresa_id = :empresaId', { empresaId })
      .andWhere('asiento.estado = :estado', { estado: EstadoAsiento.CONTABILIZADO })
      .andWhere("(asiento.origen_documento_tipo IS NULL OR asiento.origen_documento_tipo <> 'REVERSION_NIIF')")
      .andWhere('asiento.fecha_contable >= :fechaInicio', { fechaInicio })
      .andWhere('asiento.fecha_contable <= :fechaFin', { fechaFin })
      .andWhere('puc.codigo LIKE :prefijo', { prefijo: `${cuenta.codigo}%` })
      .select('linea.tercero_id', 'tercero_id')
      .addSelect('COALESCE(tercero.numero_identificacion, \'SIN_NIT\')', 'numero_identificacion')
      .addSelect(
        'COALESCE(NULLIF(tercero.razon_social, \'\'), tercero.nombre_completo, \'Sin Tercero Asignado\')',
        'nombre_tercero',
      )
      .addSelect('COALESCE(SUM(linea.debito), 0)', 'deb')
      .addSelect('COALESCE(SUM(linea.credito), 0)', 'cred')
      .groupBy('linea.tercero_id')
      .addGroupBy('tercero.numero_identificacion')
      .addGroupBy('tercero.razon_social')
      .addGroupBy('tercero.nombre_completo')
      .getRawMany();

    const mapa = new Map<
      string,
      {
        tercero_id: string | null;
        numero_identificacion: string;
        nombre_tercero: string;
        debIni: number;
        credIni: number;
        debPer: number;
        credPer: number;
      }
    >();

    for (const r of inicialesRaw) {
      const key = r.tercero_id || 'SIN_TERCERO';
      mapa.set(key, {
        tercero_id: r.tercero_id ?? null,
        numero_identificacion: r.numero_identificacion,
        nombre_tercero: r.nombre_tercero,
        debIni: Number(r.deb || 0),
        credIni: Number(r.cred || 0),
        debPer: 0,
        credPer: 0,
      });
    }

    for (const r of periodoRaw) {
      const key = r.tercero_id || 'SIN_TERCERO';
      const actual = mapa.get(key) ?? {
        tercero_id: r.tercero_id ?? null,
        numero_identificacion: r.numero_identificacion,
        nombre_tercero: r.nombre_tercero,
        debIni: 0,
        credIni: 0,
        debPer: 0,
        credPer: 0,
      };
      actual.debPer += Number(r.deb || 0);
      actual.credPer += Number(r.cred || 0);
      mapa.set(key, actual);
    }

    const terceros: DrillDownTerceroItem[] = [];
    for (const t of mapa.values()) {
      const saldoInicial =
        cuenta.naturaleza === NaturalezaCuenta.DEBITO
          ? Number((t.debIni - t.credIni).toFixed(2))
          : Number((t.credIni - t.debIni).toFixed(2));

      const debPer = Number(t.debPer.toFixed(2));
      const credPer = Number(t.credPer.toFixed(2));

      const saldoFinal =
        cuenta.naturaleza === NaturalezaCuenta.DEBITO
          ? Number((saldoInicial + debPer - credPer).toFixed(2))
          : Number((saldoInicial + credPer - debPer).toFixed(2));

      terceros.push({
        tercero_id: t.tercero_id,
        numero_identificacion: t.numero_identificacion,
        nombre_tercero: t.nombre_tercero,
        saldo_inicial: saldoInicial,
        debitos_periodo: debPer,
        creditos_periodo: credPer,
        saldo_final: saldoFinal,
      });
    }

    return { cuenta, terceros };
  }

  /**
   * Balance de Prueba Global agrupado por Tercero (y opcionalmente por prefijo PUC)
   */
  async consultarBalancePorTerceros(
    empresaId: string,
    fechaInicio: string,
    fechaFin: string,
    prefijoPuc?: string,
  ) {
    const qbIni = this.lineaRepo
      .createQueryBuilder('linea')
      .innerJoin(Asiento, 'asiento', 'asiento.id = linea.asiento_id')
      .innerJoin(PucCuenta, 'cta', 'cta.id = linea.cuenta_id')
      .leftJoin(Tercero, 'tercero', 'tercero.id = linea.tercero_id')
      .where('asiento.empresa_id = :empresaId', { empresaId })
      .andWhere('asiento.estado = :estado', { estado: EstadoAsiento.CONTABILIZADO })
      .andWhere("(asiento.origen_documento_tipo IS NULL OR asiento.origen_documento_tipo <> 'REVERSION_NIIF')")
      .andWhere('asiento.fecha_contable < :fechaInicio', { fechaInicio });

    const qbPer = this.lineaRepo
      .createQueryBuilder('linea')
      .innerJoin(Asiento, 'asiento', 'asiento.id = linea.asiento_id')
      .innerJoin(PucCuenta, 'cta', 'cta.id = linea.cuenta_id')
      .leftJoin(Tercero, 'tercero', 'tercero.id = linea.tercero_id')
      .where('asiento.empresa_id = :empresaId', { empresaId })
      .andWhere('asiento.estado = :estado', { estado: EstadoAsiento.CONTABILIZADO })
      .andWhere("(asiento.origen_documento_tipo IS NULL OR asiento.origen_documento_tipo <> 'REVERSION_NIIF')")
      .andWhere('asiento.fecha_contable >= :fechaInicio', { fechaInicio })
      .andWhere('asiento.fecha_contable <= :fechaFin', { fechaFin });

    if (prefijoPuc && prefijoPuc.trim()) {
      const p = `${prefijoPuc.trim()}%`;
      qbIni.andWhere('cta.codigo LIKE :p', { p });
      qbPer.andWhere('cta.codigo LIKE :p', { p });
    }

    const [iniRows, perRows] = await Promise.all([
      qbIni
        .select('linea.tercero_id', 'tercero_id')
        .addSelect("COALESCE(tercero.numero_identificacion, 'SIN-NIT')", 'nit')
        .addSelect("COALESCE(NULLIF(tercero.razon_social, ''), NULLIF(tercero.nombre_completo, ''), 'Sin Tercero')", 'nombre')
        .addSelect('COALESCE(SUM(linea.debito), 0)', 'deb')
        .addSelect('COALESCE(SUM(linea.credito), 0)', 'cred')
        .groupBy('linea.tercero_id')
        .addGroupBy('tercero.numero_identificacion')
        .addGroupBy('tercero.razon_social')
        .addGroupBy('tercero.nombre_completo')
        .getRawMany(),
      qbPer
        .select('linea.tercero_id', 'tercero_id')
        .addSelect("COALESCE(tercero.numero_identificacion, 'SIN-NIT')", 'nit')
        .addSelect("COALESCE(NULLIF(tercero.razon_social, ''), NULLIF(tercero.nombre_completo, ''), 'Sin Tercero')", 'nombre')
        .addSelect('COALESCE(SUM(linea.debito), 0)', 'deb')
        .addSelect('COALESCE(SUM(linea.credito), 0)', 'cred')
        .groupBy('linea.tercero_id')
        .addGroupBy('tercero.numero_identificacion')
        .addGroupBy('tercero.razon_social')
        .addGroupBy('tercero.nombre_completo')
        .getRawMany(),
    ]);

    const mapa = new Map<string, any>();
    for (const r of iniRows || []) {
      const k = r.tercero_id || 'SIN_TERCERO';
      mapa.set(k, {
        tercero_id: r.tercero_id || null,
        nit: r.nit,
        nombre_tercero: r.nombre,
        saldo_inicial: Number((Number(r.deb || 0) - Number(r.cred || 0)).toFixed(2)),
        debitos: 0,
        creditos: 0,
      });
    }
    for (const r of perRows || []) {
      const k = r.tercero_id || 'SIN_TERCERO';
      const act = mapa.get(k) || {
        tercero_id: r.tercero_id || null,
        nit: r.nit,
        nombre_tercero: r.nombre,
        saldo_inicial: 0,
        debitos: 0,
        creditos: 0,
      };
      act.debitos = Number((act.debitos + Number(r.deb || 0)).toFixed(2));
      act.creditos = Number((act.creditos + Number(r.cred || 0)).toFixed(2));
      mapa.set(k, act);
    }

    const filas = Array.from(mapa.values())
      .map((t) => ({
        ...t,
        saldo_final: Number((t.saldo_inicial + t.debitos - t.creditos).toFixed(2)),
      }))
      .sort((a, b) => a.nombre_tercero.localeCompare(b.nombre_tercero));

    return { fecha_inicio: fechaInicio, fecha_fin: fechaFin, prefijo_puc: prefijoPuc || null, filas };
  }
}
