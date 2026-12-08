import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Asiento, AsientoLinea, EstadoAsiento } from '../asientos/entities/asiento.entity.js';
import { PucCuenta } from '../puc/entities/puc.entity.js';
import { Tercero } from '../terceros/entities/tercero.entity.js';
import { ExogenaMapeoPuc } from './entities/tributario.entity.js';
import { CUENTAS_EXCLUIDAS_1001_PREFIJOS, mapearTipoDocumentoDian } from './exogena-dian.helper.js';

export interface HallazgoLineaPreAuditoria {
  linea_id: string;
  asiento_id: string;
  numero_comprobante: string;
  fecha_contable: string;
  cuenta_codigo: string;
  cuenta_nombre: string;
  tercero_nombre?: string | null;
  debito: number;
  credito: number;
  base_impuesto: number;
  motivo: string;
}

export interface TerceroIncompletoPreAuditoria {
  tercero_id: string;
  tipo_identificacion: string | null;
  numero_identificacion: string;
  nombre: string;
  campos_faltantes: string[];
}

export interface CuentaSinMapeoPreAuditoria {
  cuenta_id: string;
  codigo: string;
  nombre: string;
  formato_sugerido: string;
  movimiento_neto: number;
}

@Injectable()
export class PreAuditoriaTributariaService {
  constructor(
    @InjectRepository(AsientoLinea)
    private readonly lineaRepo: Repository<AsientoLinea>,
    @InjectRepository(ExogenaMapeoPuc)
    private readonly mapeoRepo: Repository<ExogenaMapeoPuc>,
  ) {}

  async ejecutarPreAuditoria(empresaId: string, anio: number) {
    const fechaInicio = `${anio}-01-01`;
    const fechaFin = `${anio}-12-31`;

    // 1. Líneas tributarias (2408, 2365, 2367, 2368, 1355) sin tercero_id
    const rawSinTercero = await this.lineaRepo
      .createQueryBuilder('linea')
      .innerJoin(Asiento, 'asiento', 'asiento.id = linea.asiento_id')
      .innerJoin(PucCuenta, 'puc', 'puc.id = linea.cuenta_id')
      .where('asiento.empresa_id = :empresaId', { empresaId })
      .andWhere('asiento.estado = :estado', { estado: EstadoAsiento.CONTABILIZADO })
      .andWhere("(asiento.origen_documento_tipo IS NULL OR asiento.origen_documento_tipo <> 'REVERSION_NIIF')")
      .andWhere('asiento.fecha_contable >= :fechaInicio', { fechaInicio })
      .andWhere('asiento.fecha_contable <= :fechaFin', { fechaFin })
      .andWhere(
        "(puc.codigo LIKE '2408%' OR puc.codigo LIKE '2365%' OR puc.codigo LIKE '2367%' OR puc.codigo LIKE '2368%' OR puc.codigo LIKE '1355%')",
      )
      .andWhere('linea.tercero_id IS NULL')
      .select('linea.id', 'linea_id')
      .addSelect('asiento.id', 'asiento_id')
      .addSelect('asiento.numero_comprobante', 'numero_comprobante')
      .addSelect('asiento.fecha_contable', 'fecha_contable')
      .addSelect('puc.codigo', 'cuenta_codigo')
      .addSelect('puc.nombre', 'cuenta_nombre')
      .addSelect('linea.debito', 'debito')
      .addSelect('linea.credito', 'credito')
      .addSelect('linea.base_impuesto', 'base_impuesto')
      .orderBy('asiento.fecha_contable', 'DESC')
      .limit(100)
      .getRawMany();

    const lineasSinTercero: HallazgoLineaPreAuditoria[] = rawSinTercero.map((r) => ({
      linea_id: r.linea_id,
      asiento_id: r.asiento_id,
      numero_comprobante: r.numero_comprobante,
      fecha_contable: String(r.fecha_contable).slice(0, 10),
      cuenta_codigo: r.cuenta_codigo,
      cuenta_nombre: r.cuenta_nombre,
      debito: Number(r.debito || 0),
      credito: Number(r.credito || 0),
      base_impuesto: Number(r.base_impuesto || 0),
      motivo: 'Cuenta tributaria sin Tercero/NIT asignado (impide emitir certificados y Exógena)',
    }));

    // 2. Líneas de retención/IVA (2365, 2367, 2368, 1355) con base_impuesto = 0
    const rawSinBase = await this.lineaRepo
      .createQueryBuilder('linea')
      .innerJoin(Asiento, 'asiento', 'asiento.id = linea.asiento_id')
      .innerJoin(PucCuenta, 'puc', 'puc.id = linea.cuenta_id')
      .leftJoin(Tercero, 'tercero', 'tercero.id = linea.tercero_id')
      .where('asiento.empresa_id = :empresaId', { empresaId })
      .andWhere('asiento.estado = :estado', { estado: EstadoAsiento.CONTABILIZADO })
      .andWhere("(asiento.origen_documento_tipo IS NULL OR asiento.origen_documento_tipo <> 'REVERSION_NIIF')")
      .andWhere('asiento.fecha_contable >= :fechaInicio', { fechaInicio })
      .andWhere('asiento.fecha_contable <= :fechaFin', { fechaFin })
      .andWhere(
        "(puc.codigo LIKE '2365%' OR puc.codigo LIKE '2367%' OR puc.codigo LIKE '2368%' OR puc.codigo LIKE '1355%')",
      )
      .andWhere("puc.codigo NOT LIKE '135520%'")
      .andWhere('(linea.debito > 0 OR linea.credito > 0)')
      .andWhere('COALESCE(linea.base_impuesto, 0) <= 0')
      .select('linea.id', 'linea_id')
      .addSelect('asiento.id', 'asiento_id')
      .addSelect('asiento.numero_comprobante', 'numero_comprobante')
      .addSelect('asiento.fecha_contable', 'fecha_contable')
      .addSelect('puc.codigo', 'cuenta_codigo')
      .addSelect('puc.nombre', 'cuenta_nombre')
      .addSelect("COALESCE(NULLIF(tercero.razon_social, ''), tercero.nombre_completo)", 'tercero_nombre')
      .addSelect('linea.debito', 'debito')
      .addSelect('linea.credito', 'credito')
      .addSelect('linea.base_impuesto', 'base_impuesto')
      .orderBy('asiento.fecha_contable', 'DESC')
      .limit(100)
      .getRawMany();

    const retencionesSinBase: HallazgoLineaPreAuditoria[] = rawSinBase.map((r) => ({
      linea_id: r.linea_id,
      asiento_id: r.asiento_id,
      numero_comprobante: r.numero_comprobante,
      fecha_contable: String(r.fecha_contable).slice(0, 10),
      cuenta_codigo: r.cuenta_codigo,
      cuenta_nombre: r.cuenta_nombre,
      tercero_nombre: r.tercero_nombre || null,
      debito: Number(r.debito || 0),
      credito: Number(r.credito || 0),
      base_impuesto: Number(r.base_impuesto || 0),
      motivo: 'Retención registrada sin base gravable (base_impuesto = 0)',
    }));

    // 3. Terceros con movimiento en el año que tienen campos obligatorios DIAN incompletos
    const rawTercerosActivos = await this.lineaRepo
      .createQueryBuilder('linea')
      .innerJoin(Asiento, 'asiento', 'asiento.id = linea.asiento_id')
      .innerJoin(Tercero, 'tercero', 'tercero.id = linea.tercero_id')
      .where('asiento.empresa_id = :empresaId', { empresaId })
      .andWhere('asiento.estado = :estado', { estado: EstadoAsiento.CONTABILIZADO })
      .andWhere('asiento.fecha_contable >= :fechaInicio', { fechaInicio })
      .andWhere('asiento.fecha_contable <= :fechaFin', { fechaFin })
      .select('DISTINCT tercero.id', 'id')
      .addSelect('tercero.tipo_persona', 'tipo_persona')
      .addSelect('tercero.tipo_identificacion', 'tipo_identificacion')
      .addSelect('tercero.numero_identificacion', 'numero_identificacion')
      .addSelect('tercero.digito_verificacion', 'digito_verificacion')
      .addSelect('tercero.razon_social', 'razon_social')
      .addSelect('tercero.nombre_completo', 'nombre_completo')
      .addSelect('tercero.primer_nombre', 'primer_nombre')
      .addSelect('tercero.primer_apellido', 'primer_apellido')
      .addSelect('tercero.direccion', 'direccion')
      .addSelect('tercero.codigo_municipio', 'codigo_municipio')
      .addSelect('tercero.pais_codigo', 'pais_codigo')
      .getRawMany();

    const tercerosIncompletos: TerceroIncompletoPreAuditoria[] = [];
    for (const t of rawTercerosActivos) {
      if (String(t.numero_identificacion || '') === '222222222') continue;
      const faltantes: string[] = [];
      const tdoc = mapearTipoDocumentoDian(
        t.tipo_identificacion,
        t.numero_identificacion,
        t.digito_verificacion,
      );
      if (!t.tipo_identificacion) faltantes.push('Tipo Documento DIAN');
      if (!t.numero_identificacion) faltantes.push('Número Identificación');
      if (tdoc === '31') {
        if (t.digito_verificacion === null || t.digito_verificacion === undefined || String(t.digito_verificacion) === '') {
          faltantes.push('Dígito de Verificación (DV)');
        }
        if (!t.razon_social && !t.nombre_completo) faltantes.push('Razón Social');
      } else {
        if (!t.primer_apellido && !t.nombre_completo) faltantes.push('Primer Apellido');
        if (!t.primer_nombre && !t.nombre_completo) faltantes.push('Primer Nombre');
      }
      if (!t.direccion) faltantes.push('Dirección');
      if (!t.codigo_municipio || String(t.codigo_municipio).replace(/\D/g, '').length < 5) {
        faltantes.push('Municipio DANE (5 dígitos)');
      }
      if (!t.pais_codigo) faltantes.push('Código País DIAN');

      if (faltantes.length > 0) {
        tercerosIncompletos.push({
          tercero_id: t.id,
          tipo_identificacion: t.tipo_identificacion || null,
          numero_identificacion: t.numero_identificacion || '',
          nombre: t.razon_social || t.nombre_completo || 'Sin nombre',
          campos_faltantes: faltantes,
        });
      }
    }

    // 4. Cuentas operativas (51, 52, 61, 41) con movimiento sin mapeo explícito a Exógena DIAN
    const mapeosEmpresa = await this.mapeoRepo.find({ where: { empresa_id: empresaId } });
    const cuentasMapeadasSet = new Set(mapeosEmpresa.map((m) => m.cuenta_id));

    const rawCuentasMov = await this.lineaRepo
      .createQueryBuilder('linea')
      .innerJoin(Asiento, 'asiento', 'asiento.id = linea.asiento_id')
      .innerJoin(PucCuenta, 'puc', 'puc.id = linea.cuenta_id')
      .where('asiento.empresa_id = :empresaId', { empresaId })
      .andWhere('asiento.estado = :estado', { estado: EstadoAsiento.CONTABILIZADO })
      .andWhere('asiento.fecha_contable >= :fechaInicio', { fechaInicio })
      .andWhere('asiento.fecha_contable <= :fechaFin', { fechaFin })
      .andWhere("(puc.codigo LIKE '51%' OR puc.codigo LIKE '52%' OR puc.codigo LIKE '61%' OR puc.codigo LIKE '41%')")
      .select('puc.id', 'cuenta_id')
      .addSelect('puc.codigo', 'codigo')
      .addSelect('puc.nombre', 'nombre')
      .addSelect('COALESCE(SUM(linea.debito - linea.credito), 0)', 'neto')
      .groupBy('puc.id')
      .addGroupBy('puc.codigo')
      .addGroupBy('puc.nombre')
      .getRawMany();

    const cuentasSinMapeoDian: CuentaSinMapeoPreAuditoria[] = [];
    for (const c of rawCuentasMov) {
      const cod = String(c.codigo || '');
      if (cuentasMapeadasSet.has(c.cuenta_id)) continue;
      if (CUENTAS_EXCLUIDAS_1001_PREFIJOS.some((p) => cod.startsWith(p))) continue;
      if (cod.startsWith('4175')) continue;
      const neto = Math.abs(Number(c.neto || 0));
      if (neto <= 0) continue;
      cuentasSinMapeoDian.push({
        cuenta_id: c.cuenta_id,
        codigo: cod,
        nombre: c.nombre,
        formato_sugerido: cod.startsWith('4') ? '1007' : '1001',
        movimiento_neto: Number(neto.toFixed(2)),
      });
    }

    const totalCriticos = lineasSinTercero.length + retencionesSinBase.length + tercerosIncompletos.length;
    const semaforo: 'VERDE' | 'AMARILLO' | 'ROJO' =
      totalCriticos > 0 ? 'ROJO' : cuentasSinMapeoDian.length > 0 ? 'AMARILLO' : 'VERDE';

    return {
      anio,
      semaforo,
      resumen: {
        total_hallazgos_criticos: totalCriticos,
        lineas_sin_tercero: lineasSinTercero.length,
        retenciones_sin_base: retencionesSinBase.length,
        terceros_incompletos: tercerosIncompletos.length,
        cuentas_sin_mapeo_dian: cuentasSinMapeoDian.length,
      },
      detalle: {
        lineas_sin_tercero: lineasSinTercero,
        retenciones_sin_base: retencionesSinBase,
        terceros_incompletos: tercerosIncompletos,
        cuentas_sin_mapeo_dian: cuentasSinMapeoDian,
      },
    };
  }
}
