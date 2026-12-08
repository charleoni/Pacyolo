import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ExogenaMapeoPuc } from './entities/tributario.entity.js';
import { Asiento, AsientoLinea, EstadoAsiento } from '../asientos/entities/asiento.entity.js';
import { PucCuenta } from '../puc/entities/puc.entity.js';
import { Tercero } from '../terceros/entities/tercero.entity.js';
import { NominaDetalle } from '../nomina/entities/nomina-liquidacion.entity.js';
import { Empresa } from '../empresas/entities/empresa.entity.js';
import { UpsertMapeoExogenaDto } from './dto/tributario.dto.js';

export interface FilaExogenaDian {
  formato: string;
  concepto: string;
  tipo_documento: string;
  numero_documento: string;
  dv: string;
  razon_social_o_nombre: string;
  municipio_dane: string;
  valor_principal: number;
  valor_retencion_o_iva: number;
}

@Injectable()
export class ExogenaCertificadosService {
  constructor(
    @InjectRepository(ExogenaMapeoPuc)
    private readonly mapeoRepo: Repository<ExogenaMapeoPuc>,
    @InjectRepository(AsientoLinea)
    private readonly lineaRepo: Repository<AsientoLinea>,
    @InjectRepository(Tercero)
    private readonly terceroRepo: Repository<Tercero>,
    @InjectRepository(NominaDetalle)
    private readonly nominaDetalleRepo: Repository<NominaDetalle>,
    @InjectRepository(Empresa)
    private readonly empresaRepo: Repository<Empresa>,
  ) {}

  async listarMapeos(empresaId: string): Promise<ExogenaMapeoPuc[]> {
    return await this.mapeoRepo.find({
      where: { empresa_id: empresaId },
      relations: { cuenta: true },
      order: { formato_dian: 'ASC', concepto_dian: 'ASC' },
    });
  }

  async guardarMapeo(dto: UpsertMapeoExogenaDto): Promise<ExogenaMapeoPuc> {
    let mapeo = await this.mapeoRepo.findOne({
      where: {
        empresa_id: dto.empresa_id,
        cuenta_id: dto.cuenta_id,
        formato_dian: dto.formato_dian,
      },
    });
    if (!mapeo) {
      mapeo = this.mapeoRepo.create({ ...dto });
    } else {
      mapeo.concepto_dian = dto.concepto_dian;
      if (dto.tipo_valor) mapeo.tipo_valor = dto.tipo_valor;
    }
    return await this.mapeoRepo.save(mapeo);
  }

  private aplicarCuantiasMenores(
    filas: FilaExogenaDian[],
    topeCop: number,
  ): FilaExogenaDian[] {
    if (topeCop <= 0) return filas;

    const mayores: FilaExogenaDian[] = [];
    const menoresPorConcepto = new Map<string, FilaExogenaDian>();

    for (const f of filas) {
      const monto = Math.abs(f.valor_principal) + Math.abs(f.valor_retencion_o_iva);
      if (monto >= topeCop || f.numero_documento === '222222222') {
        mayores.push(f);
      } else {
        const key = `${f.formato}::${f.concepto}`;
        const acc = menoresPorConcepto.get(key) ?? {
          formato: f.formato,
          concepto: f.concepto,
          tipo_documento: '43', // Cuantías Menores DIAN
          numero_documento: '222222222',
          dv: '',
          razon_social_o_nombre: 'CUANTIAS MENORES',
          municipio_dane: '11001',
          valor_principal: 0,
          valor_retencion_o_iva: 0,
        };
        acc.valor_principal = Number((acc.valor_principal + f.valor_principal).toFixed(2));
        acc.valor_retencion_o_iva = Number(
          (acc.valor_retencion_o_iva + f.valor_retencion_o_iva).toFixed(2),
        );
        menoresPorConcepto.set(key, acc);
      }
    }

    return [...mayores, ...Array.from(menoresPorConcepto.values())];
  }

  private async consultarMovimientosAgrupadosTercero(
    empresaId: string,
    anio: number,
    prefijosPuc: string[],
    cuentasIdsMapeadas: string[],
    hastaFinAnio = false,
  ) {
    const fechaInicio = `${anio}-01-01`;
    const fechaFin = `${anio}-12-31`;

    const qb = this.lineaRepo
      .createQueryBuilder('linea')
      .innerJoin(Asiento, 'asiento', 'asiento.id = linea.asiento_id')
      .innerJoin(PucCuenta, 'puc', 'puc.id = linea.cuenta_id')
      .leftJoin(Tercero, 'tercero', 'tercero.id = linea.tercero_id')
      .where('asiento.empresa_id = :empresaId', { empresaId })
      .andWhere('asiento.estado = :estado', { estado: EstadoAsiento.CONTABILIZADO })
      .andWhere("(asiento.origen_documento_tipo IS NULL OR asiento.origen_documento_tipo <> 'REVERSION_NIIF')");

    if (hastaFinAnio) {
      qb.andWhere('asiento.fecha_contable <= :fechaFin', { fechaFin });
    } else {
      qb.andWhere('asiento.fecha_contable >= :fechaInicio', { fechaInicio }).andWhere(
        'asiento.fecha_contable <= :fechaFin',
        { fechaFin },
      );
    }

    if (cuentasIdsMapeadas.length > 0) {
      qb.andWhere('linea.cuenta_id IN (:...cuentasIds)', { cuentasIds: cuentasIdsMapeadas });
    } else if (prefijosPuc.length > 0) {
      const orConds = prefijosPuc.map((_, idx) => `puc.codigo LIKE :pref${idx}`).join(' OR ');
      const params: Record<string, string> = {};
      prefijosPuc.forEach((p, idx) => {
        params[`pref${idx}`] = `${p}%`;
      });
      qb.andWhere(`(${orConds})`, params);
    }

    return await qb
      .select('linea.tercero_id', 'tercero_id')
      .addSelect("COALESCE(tercero.tipo_identificacion, '31')", 'tipo_doc')
      .addSelect("COALESCE(tercero.numero_identificacion, '222222222')", 'num_doc')
      .addSelect("COALESCE(tercero.digito_verificacion, '')", 'dv')
      .addSelect(
        "COALESCE(NULLIF(tercero.razon_social, ''), tercero.nombre_completo, 'CUANTIAS MENORES')",
        'nombre',
      )
      .addSelect("COALESCE(tercero.codigo_municipio, '11001')", 'municipio')
      .addSelect('COALESCE(SUM(linea.debito), 0)', 'deb')
      .addSelect('COALESCE(SUM(linea.credito), 0)', 'cred')
      .addSelect('COALESCE(SUM(linea.base_impuesto), 0)', 'base')
      .groupBy('linea.tercero_id')
      .addGroupBy('tercero.tipo_identificacion')
      .addGroupBy('tercero.numero_identificacion')
      .addGroupBy('tercero.digito_verificacion')
      .addGroupBy('tercero.razon_social')
      .addGroupBy('tercero.nombre_completo')
      .addGroupBy('tercero.codigo_municipio')
      .getRawMany();
  }

  /**
   * Genera Información Exógena DIAN (Formatos 1001, 1003, 1005, 1006, 1007, 1008, 1009, 1010, 1011, 1012, 2276)
   */
  async generarExogena(
    empresaId: string,
    anio: number,
    formato: string,
    topeCuantiasMenores = 100000,
  ) {
    const mapeos = await this.mapeoRepo.find({
      where: { empresa_id: empresaId, formato_dian: formato },
    });
    const cuentasMapeadas = mapeos.map((m) => m.cuenta_id);
    const conceptoDefault = mapeos[0]?.concepto_dian;

    let filas: FilaExogenaDian[] = [];

    if (formato === '2276') {
      // Formato 2276: Certificados de Ingresos y Retenciones Laborales desde Nómina (Sprint 13)
      const detalles = await this.nominaDetalleRepo
        .createQueryBuilder('det')
        .innerJoinAndSelect('det.periodo', 'per')
        .innerJoinAndSelect('det.contrato', 'ctr')
        .innerJoinAndSelect('ctr.empleado', 'emp')
        .where('per.empresa_id = :empresaId', { empresaId })
        .andWhere('per.anio = :anio', { anio })
        .andWhere("per.estado <> 'ANULADA'")
        .getMany();

      const porEmpleado = new Map<string, FilaExogenaDian>();
      for (const d of detalles) {
        const emp = d.contrato?.empleado;
        const doc = emp?.numero_identificacion || '0';
        const acc = porEmpleado.get(doc) ?? {
          formato: '2276',
          concepto: '2276',
          tipo_documento: emp?.tipo_identificacion || '13',
          numero_documento: doc,
          dv: '',
          razon_social_o_nombre: emp?.nombre_completo || 'Empleado',
          municipio_dane: emp?.codigo_municipio || '11001',
          valor_principal: 0,
          valor_retencion_o_iva: 0,
        };
        acc.valor_principal = Number((acc.valor_principal + Number(d.total_devengado || 0)).toFixed(2));
        acc.valor_retencion_o_iva = Number(
          (acc.valor_retencion_o_iva + Number(d.deduccion_retefuente || 0)).toFixed(2),
        );
        porEmpleado.set(doc, acc);
      }
      filas = Array.from(porEmpleado.values());
    } else {
      const configFormato: Record<
        string,
        { prefijos: string[]; concepto: string; esSaldo: boolean; esCredito: boolean; usaCuantias: boolean }
      > = {
        '1001': { prefijos: ['51', '52', '61'], concepto: '5016', esSaldo: false, esCredito: false, usaCuantias: true },
        '1003': { prefijos: ['1355'], concepto: '1301', esSaldo: false, esCredito: false, usaCuantias: false },
        '1005': { prefijos: ['2408'], concepto: '1005', esSaldo: false, esCredito: false, usaCuantias: false },
        '1006': { prefijos: ['2408'], concepto: '1006', esSaldo: false, esCredito: true, usaCuantias: false },
        '1007': { prefijos: ['41', '42'], concepto: '4001', esSaldo: false, esCredito: true, usaCuantias: true },
        '1008': { prefijos: ['13'], concepto: '1315', esSaldo: true, esCredito: false, usaCuantias: true },
        '1009': { prefijos: ['22', '23'], concepto: '2201', esSaldo: true, esCredito: true, usaCuantias: true },
        '1010': { prefijos: ['31'], concepto: '1010', esSaldo: true, esCredito: true, usaCuantias: false },
        '1011': { prefijos: ['15', '24'], concepto: '1011', esSaldo: true, esCredito: false, usaCuantias: false },
        '1012': { prefijos: ['1110'], concepto: '1110', esSaldo: true, esCredito: false, usaCuantias: false },
      };

      const cfg = configFormato[formato] ?? {
        prefijos: ['51'],
        concepto: formato,
        esSaldo: false,
        esCredito: false,
        usaCuantias: false,
      };

      const rows = await this.consultarMovimientosAgrupadosTercero(
        empresaId,
        anio,
        cfg.prefijos,
        cuentasMapeadas,
        cfg.esSaldo,
      );

      const brutas: FilaExogenaDian[] = rows
        .map((r) => {
          const deb = Number(r.deb || 0);
          const cred = Number(r.cred || 0);
          const valor = cfg.esCredito ? Number((cred - deb).toFixed(2)) : Number((deb - cred).toFixed(2));
          return {
            formato,
            concepto: conceptoDefault || cfg.concepto,
            tipo_documento: r.tipo_doc,
            numero_documento: r.num_doc,
            dv: r.dv,
            razon_social_o_nombre: r.nombre,
            municipio_dane: r.municipio,
            valor_principal: Math.max(0, valor),
            valor_retencion_o_iva: Number(Number(r.base || 0).toFixed(2)),
          };
        })
        .filter((f) => f.valor_principal > 0 || f.valor_retencion_o_iva > 0);

      filas = cfg.usaCuantias
        ? this.aplicarCuantiasMenores(brutas, topeCuantiasMenores)
        : brutas;
    }

    const totalPrincipal = Number(
      filas.reduce((acc, f) => acc + f.valor_principal, 0).toFixed(2),
    );

    const xmlRows = filas
      .map(
        (f) =>
          `  <registro cpt="${f.concepto}" tdoc="${f.tipo_documento}" nid="${f.numero_documento}" dv="${f.dv}" nom="${f.razon_social_o_nombre.replace(/"/g, '')}" mun="${f.municipio_dane}" val="${f.valor_principal.toFixed(0)}" val2="${f.valor_retencion_o_iva.toFixed(0)}" />`,
      )
      .join('\n');

    const xml = `<?xml version="1.0" encoding="ISO-8859-1"?>\n<mas xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">\n  <Cab Ano="${anio}" Fmt="${formato}" CantReg="${filas.length}" ValTot="${totalPrincipal.toFixed(0)}" />\n${xmlRows}\n</mas>`;

    const csvHeader = 'Formato,Concepto,TipoDoc,NumeroDoc,DV,NombreORazonSocial,MunicipioDANE,ValorPrincipal,ValorRetencionOBase';
    const csvLines = filas.map(
      (f) =>
        `${f.formato},${f.concepto},${f.tipo_documento},${f.numero_documento},${f.dv},"${f.razon_social_o_nombre.replace(/"/g, '""')}",${f.municipio_dane},${f.valor_principal.toFixed(2)},${f.valor_retencion_o_iva.toFixed(2)}`,
    );

    return {
      anio,
      formato,
      cantidad_registros: filas.length,
      total_principal: totalPrincipal,
      filas,
      xml,
      csv: [csvHeader, ...csvLines].join('\n'),
    };
  }

  /**
   * Certificado Tributario Anual de Retención (RETEFUENTE 2365, RETEIVA 2367, RETEICA 2368)
   */
  async generarCertificadoRetencion(
    empresaId: string,
    terceroId: string,
    anio: number,
    tipo: 'RETEFUENTE' | 'RETEIVA' | 'RETEICA',
  ) {
    const empresa = await this.empresaRepo.findOne({ where: { id: empresaId } });
    const tercero = await this.terceroRepo.findOne({ where: { id: terceroId, empresa_id: empresaId } });
    if (!tercero) throw new NotFoundException(`Tercero ${terceroId} no encontrado.`);

    const prefijo = tipo === 'RETEFUENTE' ? '2365' : tipo === 'RETEIVA' ? '2367' : '2368';
    const rows = await this.lineaRepo
      .createQueryBuilder('linea')
      .innerJoin(Asiento, 'asiento', 'asiento.id = linea.asiento_id')
      .innerJoin(PucCuenta, 'puc', 'puc.id = linea.cuenta_id')
      .where('asiento.empresa_id = :empresaId', { empresaId })
      .andWhere('asiento.estado = :estado', { estado: EstadoAsiento.CONTABILIZADO })
      .andWhere("(asiento.origen_documento_tipo IS NULL OR asiento.origen_documento_tipo <> 'REVERSION_NIIF')")
      .andWhere('asiento.fecha_contable >= :ini', { ini: `${anio}-01-01` })
      .andWhere('asiento.fecha_contable <= :fin', { fin: `${anio}-12-31` })
      .andWhere('linea.tercero_id = :terceroId', { terceroId })
      .andWhere('puc.codigo LIKE :prefijo', { prefijo: `${prefijo}%` })
      .select('puc.codigo', 'codigo')
      .addSelect('puc.nombre', 'concepto')
      .addSelect('COALESCE(SUM(linea.base_impuesto), 0)', 'base_gravable')
      .addSelect('COALESCE(SUM(linea.credito - linea.debito), 0)', 'valor_retenido')
      .groupBy('puc.codigo')
      .addGroupBy('puc.nombre')
      .getRawMany();

    const conceptos = rows.map((r) => ({
      codigo_puc: r.codigo,
      concepto: r.concepto,
      base_gravable: Number(Number(r.base_gravable || 0).toFixed(2)),
      valor_retenido: Math.max(0, Number(Number(r.valor_retenido || 0).toFixed(2))),
    }));

    return {
      certificado: `CERTIFICADO_${tipo}`,
      anio,
      agente_retenedor: {
        razon_social: empresa?.razon_social,
        nit: empresa?.nit,
      },
      sujeto_retenido: {
        id: tercero.id,
        tipo_identificacion: tercero.tipo_identificacion,
        numero_identificacion: tercero.numero_identificacion,
        razon_social: tercero.razon_social || tercero.nombre_completo,
      },
      conceptos,
      total_base: Number(conceptos.reduce((a, c) => a + c.base_gravable, 0).toFixed(2)),
      total_retenido: Number(conceptos.reduce((a, c) => a + c.valor_retenido, 0).toFixed(2)),
    };
  }

  /**
   * Certificado de Ingresos y Retenciones Laborales (Formulario 220) conectado a Nómina (Sprint 13)
   */
  async generarFormulario220(empresaId: string, terceroId: string, anio: number) {
    const empresa = await this.empresaRepo.findOne({ where: { id: empresaId } });
    const tercero = await this.terceroRepo.findOne({ where: { id: terceroId, empresa_id: empresaId } });
    if (!tercero) throw new NotFoundException(`Empleado ${terceroId} no encontrado.`);

    const detalles = await this.nominaDetalleRepo
      .createQueryBuilder('det')
      .innerJoinAndSelect('det.periodo', 'per')
      .innerJoinAndSelect('det.contrato', 'ctr')
      .where('per.empresa_id = :empresaId', { empresaId })
      .andWhere('per.anio = :anio', { anio })
      .andWhere("per.estado <> 'ANULADA'")
      .andWhere('ctr.tercero_id = :terceroId', { terceroId })
      .getMany();

    const sum = (fn: (d: NominaDetalle) => number) =>
      Number(detalles.reduce((acc, d) => acc + fn(d), 0).toFixed(2));

    return {
      certificado: 'FORMULARIO_220_INGRESOS_Y_RETENCIONES',
      anio,
      empleador: {
        razon_social: empresa?.razon_social,
        nit: empresa?.nit,
      },
      trabajador: {
        id: tercero.id,
        numero_identificacion: tercero.numero_identificacion,
        nombre_completo: tercero.nombre_completo,
      },
      totales: {
        pagos_salarios_y_devengos: sum((d) => Number(d.total_devengado || 0)),
        auxilio_transporte: sum((d) => Number(d.auxilio_transporte_periodo || 0)),
        cesantias_e_intereses_provisionados: sum(
          (d) => Number(d.prov_cesantias || 0) + Number(d.prov_intereses_cesantias || 0),
        ),
        aportes_salud_trabajador: sum((d) => Number(d.deduccion_salud || 0)),
        aportes_pension_y_fsp_trabajador: sum(
          (d) => Number(d.deduccion_pension || 0) + Number(d.deduccion_fsp || 0),
        ),
        valor_retencion_en_la_fuente: sum((d) => Number(d.deduccion_retefuente || 0)),
      },
    };
  }
}
