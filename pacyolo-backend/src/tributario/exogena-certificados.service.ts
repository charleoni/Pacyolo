import { Injectable, NotFoundException, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ExogenaMapeoPuc } from './entities/tributario.entity.js';
import { Asiento, AsientoLinea, EstadoAsiento } from '../asientos/entities/asiento.entity.js';
import { PucCuenta } from '../puc/entities/puc.entity.js';
import { Tercero } from '../terceros/entities/tercero.entity.js';
import { NominaDetalle } from '../nomina/entities/nomina-liquidacion.entity.js';
import { Empresa } from '../empresas/entities/empresa.entity.js';
import { UpsertMapeoExogenaDto, EnviarCertificadosMasivoDto } from './dto/tributario.dto.js';
import { MailService } from '../auth/mail.service.js';
import { AuditoriaService } from '../auditoria/auditoria.service.js';
import {
  CUENTAS_EXCLUIDAS_1001_PREFIJOS,
  SUGERENCIAS_MAPEOS_EXOGENA_1001,
  construirXmlExogenaRes000162,
  desglosarNombresTerceroDian,
  extraerDeptoYMunicipioDian,
  mapearTipoDocumentoDian,
  normalizarPaisDian,
} from './exogena-dian.helper.js';

export interface FilaExogenaDian {
  formato: string;
  concepto: string;
  tipo_documento: string;
  numero_documento: string;
  dv: string;
  primer_apellido?: string;
  segundo_apellido?: string;
  primer_nombre?: string;
  otros_nombres?: string;
  razon_social_o_nombre: string;
  direccion?: string;
  departamento?: string;
  municipio_dane: string;
  municipio_codigo_3?: string;
  pais?: string;
  valor_principal: number;
  valor_no_deducible?: number;
  valor_iva_costo?: number;
  valor_retencion_o_iva: number;
  valor_reteiva?: number;
  auxilio_transporte?: number;
  cesantias_intereses?: number;
  aportes_salud?: number;
  aportes_pension_fsp?: number;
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
    @Optional()
    @InjectRepository(PucCuenta)
    private readonly pucRepo?: Repository<PucCuenta>,
    @Optional()
    private readonly mailService?: MailService,
    @Optional()
    private readonly auditoriaService?: AuditoriaService,
  ) {}

  async eliminarMapeo(empresaId: string, id: string): Promise<void> {
    const mapeo = await this.mapeoRepo.findOne({ where: { id, empresa_id: empresaId } });
    if (!mapeo) {
      throw new NotFoundException(`El mapeo DIAN ${id} no existe para esta empresa.`);
    }
    await this.mapeoRepo.remove(mapeo);
  }

  async sembrarMapeosEstandar(empresaId: string): Promise<ExogenaMapeoPuc[]> {
    if (!this.pucRepo) return [];
    const cuentas = await this.pucRepo.find({
      where: { empresa_id: empresaId, permite_movimiento: true },
    });
    const existentes = await this.mapeoRepo.find({ where: { empresa_id: empresaId } });
    const claveExistente = new Set(existentes.map((e) => `${e.cuenta_id}::${e.formato_dian}`));

    const creados: ExogenaMapeoPuc[] = [];
    for (const sug of SUGERENCIAS_MAPEOS_EXOGENA_1001) {
      const coincidencias = cuentas.filter((c) => c.codigo.startsWith(sug.prefijo));
      for (const cta of coincidencias) {
        const key = `${cta.id}::${sug.formato_dian}`;
        if (claveExistente.has(key)) continue;
        claveExistente.add(key);
        const nuevo = this.mapeoRepo.create({
          empresa_id: empresaId,
          cuenta_id: cta.id,
          formato_dian: sug.formato_dian,
          concepto_dian: sug.concepto_dian,
          tipo_valor: sug.tipo_valor,
        });
        creados.push(await this.mapeoRepo.save(nuevo));
      }
    }
    return creados;
  }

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
          primer_apellido: '',
          segundo_apellido: '',
          primer_nombre: '',
          otros_nombres: '',
          razon_social_o_nombre: 'CUANTIAS MENORES',
          direccion: '',
          departamento: '11',
          municipio_dane: '11001',
          municipio_codigo_3: '001',
          pais: '169',
          valor_principal: 0,
          valor_no_deducible: 0,
          valor_iva_costo: 0,
          valor_retencion_o_iva: 0,
          valor_reteiva: 0,
        };
        acc.valor_principal = Number((acc.valor_principal + f.valor_principal).toFixed(2));
        acc.valor_retencion_o_iva = Number(
          (acc.valor_retencion_o_iva + f.valor_retencion_o_iva).toFixed(2),
        );
        acc.valor_reteiva = Number(
          ((acc.valor_reteiva || 0) + (f.valor_reteiva || 0)).toFixed(2),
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
    prefijosExcluidos: string[] = [],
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
      if (prefijosExcluidos.length > 0) {
        prefijosExcluidos.forEach((excl, idx) => {
          qb.andWhere(`puc.codigo NOT LIKE :excl${idx}`, { [`excl${idx}`]: `${excl}%` });
        });
      }
    }

    return await qb
      .select('linea.cuenta_id', 'cuenta_id')
      .addSelect('puc.codigo', 'puc_codigo')
      .addSelect('linea.tercero_id', 'tercero_id')
      .addSelect("COALESCE(tercero.tipo_persona, 'NATURAL')", 'tipo_persona')
      .addSelect("COALESCE(tercero.tipo_identificacion, 'NIT')", 'tipo_doc')
      .addSelect("COALESCE(tercero.numero_identificacion, '222222222')", 'num_doc')
      .addSelect("COALESCE(tercero.digito_verificacion, '')", 'dv')
      .addSelect('tercero.primer_nombre', 'primer_nombre')
      .addSelect('tercero.otros_nombres', 'otros_nombres')
      .addSelect('tercero.primer_apellido', 'primer_apellido')
      .addSelect('tercero.segundo_apellido', 'segundo_apellido')
      .addSelect('tercero.razon_social', 'razon_social')
      .addSelect('tercero.nombre_completo', 'nombre_completo')
      .addSelect(
        "COALESCE(NULLIF(tercero.razon_social, ''), tercero.nombre_completo, 'CUANTIAS MENORES')",
        'nombre',
      )
      .addSelect("COALESCE(tercero.direccion, '')", 'direccion')
      .addSelect("COALESCE(tercero.pais_codigo, 'CO')", 'pais_codigo')
      .addSelect('tercero.departamento_codigo', 'departamento_codigo')
      .addSelect("COALESCE(tercero.codigo_municipio, '11001')", 'municipio')
      .addSelect('COALESCE(SUM(linea.debito), 0)', 'deb')
      .addSelect('COALESCE(SUM(linea.credito), 0)', 'cred')
      .addSelect('COALESCE(SUM(linea.base_impuesto), 0)', 'base')
      .groupBy('linea.cuenta_id')
      .addGroupBy('puc.codigo')
      .addGroupBy('linea.tercero_id')
      .addGroupBy('tercero.tipo_persona')
      .addGroupBy('tercero.tipo_identificacion')
      .addGroupBy('tercero.numero_identificacion')
      .addGroupBy('tercero.digito_verificacion')
      .addGroupBy('tercero.primer_nombre')
      .addGroupBy('tercero.otros_nombres')
      .addGroupBy('tercero.primer_apellido')
      .addGroupBy('tercero.segundo_apellido')
      .addGroupBy('tercero.razon_social')
      .addGroupBy('tercero.nombre_completo')
      .addGroupBy('tercero.direccion')
      .addGroupBy('tercero.pais_codigo')
      .addGroupBy('tercero.departamento_codigo')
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
    const mapeoPorCuenta = new Map(mapeos.map((m) => [m.cuenta_id, m]));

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
        const desglose = desglosarNombresTerceroDian({
          tipo_identificacion: emp?.tipo_identificacion,
          tipo_persona: emp?.tipo_persona,
          numero_identificacion: doc,
          digito_verificacion: emp?.digito_verificacion,
          razon_social: emp?.razon_social,
          nombre_completo: emp?.nombre_completo,
          primer_nombre: emp?.primer_nombre,
          otros_nombres: emp?.otros_nombres,
          primer_apellido: emp?.primer_apellido,
          segundo_apellido: emp?.segundo_apellido,
        });
        const geo = extraerDeptoYMunicipioDian(emp?.departamento_codigo, emp?.codigo_municipio);
        const acc = porEmpleado.get(doc) ?? {
          formato: '2276',
          concepto: '2276',
          tipo_documento: desglose.tipo_documento_dian,
          numero_documento: doc,
          dv: emp?.digito_verificacion != null ? String(emp.digito_verificacion) : '',
          primer_apellido: desglose.primer_apellido,
          segundo_apellido: desglose.segundo_apellido,
          primer_nombre: desglose.primer_nombre,
          otros_nombres: desglose.otros_nombres,
          razon_social_o_nombre: desglose.razon_social || emp?.nombre_completo || 'Empleado',
          direccion: emp?.direccion || '',
          departamento: geo.departamento,
          municipio_dane: geo.municipio_dane_5,
          municipio_codigo_3: geo.municipio,
          pais: normalizarPaisDian(emp?.pais_codigo),
          valor_principal: 0,
          valor_retencion_o_iva: 0,
          auxilio_transporte: 0,
          cesantias_intereses: 0,
          aportes_salud: 0,
          aportes_pension_fsp: 0,
        };
        acc.valor_principal = Number((acc.valor_principal + Number(d.total_devengado || 0)).toFixed(2));
        acc.valor_retencion_o_iva = Number(
          (acc.valor_retencion_o_iva + Number(d.deduccion_retefuente || 0)).toFixed(2),
        );
        acc.auxilio_transporte = Number(
          ((acc.auxilio_transporte || 0) + Number(d.auxilio_transporte_periodo || 0)).toFixed(2),
        );
        acc.cesantias_intereses = Number(
          (
            (acc.cesantias_intereses || 0) +
            Number(d.prov_cesantias || 0) +
            Number(d.prov_intereses_cesantias || 0)
          ).toFixed(2),
        );
        acc.aportes_salud = Number(
          ((acc.aportes_salud || 0) + Number(d.deduccion_salud || 0)).toFixed(2),
        );
        acc.aportes_pension_fsp = Number(
          (
            (acc.aportes_pension_fsp || 0) +
            Number(d.deduccion_pension || 0) +
            Number(d.deduccion_fsp || 0)
          ).toFixed(2),
        );
        porEmpleado.set(doc, acc);
      }
      filas = Array.from(porEmpleado.values());
    } else {
      const configFormato: Record<
        string,
        { prefijos: string[]; excluidos?: string[]; concepto: string; esSaldo: boolean; esCredito: boolean; usaCuantias: boolean }
      > = {
        '1001': { prefijos: ['51', '52', '61'], excluidos: CUENTAS_EXCLUIDAS_1001_PREFIJOS, concepto: '5016', esSaldo: false, esCredito: false, usaCuantias: true },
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
        cfg.excluidos || [],
      );

      // Agrupar por (concepto_dian + tipo_documento_dian + numero_documento) soportando mapeo multi-concepto
      const agrupadas = new Map<string, FilaExogenaDian>();
      for (const r of rows) {
        const mapeo = r.cuenta_id ? mapeoPorCuenta.get(r.cuenta_id) : undefined;
        const concepto = mapeo?.concepto_dian || cfg.concepto;
        const deb = Number(r.deb || 0);
        const cred = Number(r.cred || 0);
        const esCred = mapeo?.tipo_valor === 'CREDITO_NETO' ? true : mapeo?.tipo_valor === 'DEBITO_NETO' ? false : cfg.esCredito;
        const valor = Math.max(0, esCred ? Number((cred - deb).toFixed(2)) : Number((deb - cred).toFixed(2)));
        const base = Number(Number(r.base || 0).toFixed(2));
        if (valor <= 0 && base <= 0) continue;

        const desglose = desglosarNombresTerceroDian({
          tipo_identificacion: r.tipo_doc,
          tipo_persona: r.tipo_persona,
          numero_identificacion: r.num_doc,
          digito_verificacion: r.dv,
          razon_social: r.razon_social || r.nombre,
          nombre_completo: r.nombre_completo || r.nombre,
          primer_nombre: r.primer_nombre,
          otros_nombres: r.otros_nombres,
          primer_apellido: r.primer_apellido,
          segundo_apellido: r.segundo_apellido,
        });
        const tdoc = desglose.tipo_documento_dian;
        const nid = String(r.num_doc || '222222222');
        const geo = extraerDeptoYMunicipioDian(r.departamento_codigo, r.municipio);
        const key = `${concepto}::${tdoc}::${nid}`;
        const acc = agrupadas.get(key) ?? {
          formato,
          concepto,
          tipo_documento: tdoc,
          numero_documento: nid,
          dv: tdoc === '31' ? String(r.dv || '') : '',
          primer_apellido: desglose.primer_apellido,
          segundo_apellido: desglose.segundo_apellido,
          primer_nombre: desglose.primer_nombre,
          otros_nombres: desglose.otros_nombres,
          razon_social_o_nombre: desglose.razon_social || r.nombre || 'CUANTIAS MENORES',
          direccion: r.direccion || '',
          departamento: geo.departamento,
          municipio_dane: geo.municipio_dane_5,
          municipio_codigo_3: geo.municipio,
          pais: normalizarPaisDian(r.pais_codigo),
          valor_principal: 0,
          valor_retencion_o_iva: 0,
        };
        acc.valor_principal = Number((acc.valor_principal + valor).toFixed(2));
        acc.valor_retencion_o_iva = Number((acc.valor_retencion_o_iva + base).toFixed(2));
        agrupadas.set(key, acc);
      }

      const brutas = Array.from(agrupadas.values());

      // Cruce oficial en Formato 1001 con Retefuente (2365) y ReteIVA (2367) reales practicadas por tercero
      if (formato === '1001' && brutas.length > 0) {
        const retRows = await this.consultarMovimientosAgrupadosTercero(
          empresaId,
          anio,
          ['2365', '2367'],
          [],
          false,
        );
        const retefuentePorDoc = new Map<string, number>();
        const reteivaPorDoc = new Map<string, number>();
        for (const rr of retRows || []) {
          const nid = String(rr.num_doc || '222222222');
          const cod = String(rr.puc_codigo || '');
          const neto = Math.max(0, Number((Number(rr.cred || 0) - Number(rr.deb || 0)).toFixed(2)));
          if (neto <= 0) continue;
          if (cod.startsWith('2367')) {
            reteivaPorDoc.set(nid, Number(((reteivaPorDoc.get(nid) || 0) + neto).toFixed(2)));
          } else if (cod.startsWith('2365')) {
            retefuentePorDoc.set(nid, Number(((retefuentePorDoc.get(nid) || 0) + neto).toFixed(2)));
          }
        }
        // Si los datos provienen de movimientos reales de retención, los asociamos sin duplicar a la fila principal del tercero
        if (retefuentePorDoc.size > 0 || reteivaPorDoc.size > 0) {
          const mejorFilaPorDoc = new Map<string, FilaExogenaDian>();
          for (const f of brutas) {
            f.valor_retencion_o_iva = 0;
            f.valor_reteiva = 0;
            const prev = mejorFilaPorDoc.get(f.numero_documento);
            if (!prev || f.valor_principal > prev.valor_principal) {
              mejorFilaPorDoc.set(f.numero_documento, f);
            }
          }
          for (const [nid, fila] of mejorFilaPorDoc.entries()) {
            fila.valor_retencion_o_iva = retefuentePorDoc.get(nid) || 0;
            fila.valor_reteiva = reteivaPorDoc.get(nid) || 0;
          }
        }
      }

      filas = cfg.usaCuantias
        ? this.aplicarCuantiasMenores(brutas, topeCuantiasMenores)
        : brutas;
    }

    const totalPrincipal = Number(
      filas.reduce((acc, f) => acc + f.valor_principal, 0).toFixed(2),
    );
    const totalRetencion = Number(
      filas.reduce((acc, f) => acc + (f.valor_retencion_o_iva || 0), 0).toFixed(2),
    );

    const xml = construirXmlExogenaRes000162(anio, formato, filas);

    const csvHeader =
      'Formato,Concepto,TipoDoc,NumeroDoc,DV,PrimerApellido,SegundoApellido,PrimerNombre,OtrosNombres,RazonSocial,Direccion,Depto,MunicipioDANE,Pais,ValorPrincipal,ValorRetencionOIva,ReteIVA';
    const csvLines = filas.map(
      (f) =>
        `${f.formato},${f.concepto},${f.tipo_documento},${f.numero_documento},${f.dv},"${(f.primer_apellido || '').replace(/"/g, '""')}","${(f.segundo_apellido || '').replace(/"/g, '""')}","${(f.primer_nombre || '').replace(/"/g, '""')}","${(f.otros_nombres || '').replace(/"/g, '""')}","${(f.razon_social_o_nombre || '').replace(/"/g, '""')}","${(f.direccion || '').replace(/"/g, '""')}",${f.departamento || ''},${f.municipio_dane},${f.pais || '169'},${f.valor_principal.toFixed(2)},${(f.valor_retencion_o_iva || 0).toFixed(2)},${(f.valor_reteiva || 0).toFixed(2)}`,
    );

    return {
      anio,
      formato,
      cantidad_registros: filas.length,
      total_principal: totalPrincipal,
      total_retencion_o_iva: totalRetencion,
      filas,
      xml,
      csv: [csvHeader, ...csvLines].join('\n'),
    };
  }

  /**
   * Reporte de Cuadre Exógena DIAN vs Balance / PyG / Nómina del año gravable
   */
  async generarReporteCuadreExogena(empresaId: string, anio: number) {
    const [f1001, f1005, f1006, f1007, f1008, f1009, f1012, f2276] = await Promise.all([
      this.generarExogena(empresaId, anio, '1001', 0),
      this.generarExogena(empresaId, anio, '1005', 0),
      this.generarExogena(empresaId, anio, '1006', 0),
      this.generarExogena(empresaId, anio, '1007', 0),
      this.generarExogena(empresaId, anio, '1008', 0),
      this.generarExogena(empresaId, anio, '1009', 0),
      this.generarExogena(empresaId, anio, '1012', 0),
      this.generarExogena(empresaId, anio, '2276', 0),
    ]);

    const sumarCuenta = async (prefijos: string[], esSaldo = false, esCredito = false, excluidos: string[] = []) => {
      const rows = await this.consultarMovimientosAgrupadosTercero(
        empresaId,
        anio,
        prefijos,
        [],
        esSaldo,
        excluidos,
      );
      let total = 0;
      for (const r of rows || []) {
        const val = esCredito ? Number(r.cred || 0) - Number(r.deb || 0) : Number(r.deb || 0) - Number(r.cred || 0);
        total += Math.max(0, val);
      }
      return Number(total.toFixed(2));
    };

    const [
      contGastos1001,
      contRetefuente,
      contIvaDesc,
      contIvaGen,
      contIngresos,
      contCxc,
      contCxp,
      contBancos,
      contNominaGasto,
    ] = await Promise.all([
      sumarCuenta(['51', '52', '61'], false, false, CUENTAS_EXCLUIDAS_1001_PREFIJOS),
      sumarCuenta(['2365', '2367'], false, true),
      sumarCuenta(['2408'], false, false),
      sumarCuenta(['2408'], false, true),
      sumarCuenta(['41', '42'], false, true),
      sumarCuenta(['13'], true, false),
      sumarCuenta(['22', '23'], true, true),
      sumarCuenta(['1110'], true, false),
      sumarCuenta(['5105', '5205'], false, false),
    ]);

    const construirCruce = (
      formato: string,
      concepto: string,
      valorExogena: number,
      valorContabilidad: number,
    ) => {
      const diferencia = Number((valorExogena - valorContabilidad).toFixed(2));
      return {
        formato,
        concepto,
        valor_exogena: Number(valorExogena.toFixed(2)),
        valor_contabilidad: Number(valorContabilidad.toFixed(2)),
        diferencia,
        estado: Math.abs(diferencia) <= 100 ? 'CUADRADO' : 'CON_DIFERENCIA',
      };
    };

    const cruces = [
      construirCruce('1001', 'Pagos/Abonos en cuenta (51+52+61 excl. nómina/deprec/prov)', f1001.total_principal, contGastos1001),
      construirCruce('1001', 'Retefuente + ReteIVA practicadas (2365+2367)', (f1001.total_retencion_o_iva || 0) + f1001.filas.reduce((a, f) => a + (f.valor_reteiva || 0), 0), contRetefuente),
      construirCruce('1005', 'IVA Descontable en Compras (2408 Débito)', f1005.total_principal, contIvaDesc),
      construirCruce('1006', 'IVA Generado en Ventas (2408 Crédito)', f1006.total_principal, contIvaGen),
      construirCruce('1007', 'Ingresos Operacionales y No Operacionales (41+42)', f1007.total_principal, contIngresos),
      construirCruce('1008', 'Saldo Cuentas por Cobrar Dic 31 (13*)', f1008.total_principal, contCxc),
      construirCruce('1009', 'Saldo Cuentas por Pagar Dic 31 (22*+23*)', f1009.total_principal, contCxp),
      construirCruce('1012', 'Saldos Bancos Dic 31 (1110*)', f1012.total_principal, contBancos),
      construirCruce('2276', 'Devengos Laborales Nómina vs Gasto Personal (5105+5205)', f2276.total_principal, contNominaGasto),
    ];

    return {
      anio,
      total_cruces: cruces.length,
      cuadrados: cruces.filter((c) => c.estado === 'CUADRADO').length,
      con_diferencia: cruces.filter((c) => c.estado === 'CON_DIFERENCIA').length,
      cruces,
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
      fecha_expedicion: new Date().toISOString().slice(0, 10),
      agente_retenedor: {
        razon_social: empresa?.razon_social,
        nit: empresa?.nit,
        digito_verificacion: (empresa as any)?.digito_verificacion || '',
        direccion: (empresa as any)?.direccion || '',
        ciudad: (empresa as any)?.ciudad || '',
        telefono: (empresa as any)?.telefono || '',
      },
      sujeto_retenido: {
        id: tercero.id,
        tipo_identificacion: mapearTipoDocumentoDian(tercero.tipo_identificacion, tercero.numero_identificacion, tercero.digito_verificacion),
        numero_identificacion: tercero.numero_identificacion,
        digito_verificacion: tercero.digito_verificacion ?? '',
        razon_social: tercero.razon_social || tercero.nombre_completo,
        direccion: tercero.direccion || '',
        municipio_dane: tercero.codigo_municipio || '11001',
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
      fecha_expedicion: new Date().toISOString().slice(0, 10),
      empleador: {
        razon_social: empresa?.razon_social,
        nit: empresa?.nit,
        digito_verificacion: (empresa as any)?.digito_verificacion || '',
        direccion: (empresa as any)?.direccion || '',
        ciudad: (empresa as any)?.ciudad || '',
      },
      trabajador: {
        id: tercero.id,
        tipo_identificacion: mapearTipoDocumentoDian(tercero.tipo_identificacion, tercero.numero_identificacion, tercero.digito_verificacion),
        numero_identificacion: tercero.numero_identificacion,
        nombre_completo: tercero.nombre_completo,
        direccion: tercero.direccion || '',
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

  /**
   * Envío masivo por correo electrónico de Certificados de Retención (Retefuente/ReteIVA/ReteICA) o Formulario 220
   */
  async enviarCertificadosMasivo(dto: EnviarCertificadosMasivoDto, usuario?: any) {
    const empresa = await this.empresaRepo.findOne({ where: { id: dto.empresa_id } });
    if (!empresa) throw new NotFoundException('Empresa no encontrada.');

    let candidatos: Tercero[] = [];
    if (dto.tercero_ids && dto.tercero_ids.length > 0) {
      candidatos = await this.terceroRepo
        .createQueryBuilder('t')
        .where('t.empresa_id = :empresaId', { empresaId: dto.empresa_id })
        .andWhere('t.id IN (:...ids)', { ids: dto.tercero_ids })
        .getMany();
    } else if (dto.tipo === 'FORMULARIO_220') {
      const detalles = await this.nominaDetalleRepo
        .createQueryBuilder('det')
        .innerJoinAndSelect('det.periodo', 'per')
        .innerJoinAndSelect('det.contrato', 'ctr')
        .innerJoinAndSelect('ctr.empleado', 'ter')
        .where('per.empresa_id = :empresaId', { empresaId: dto.empresa_id })
        .andWhere('per.anio = :anio', { anio: dto.anio })
        .andWhere("per.estado <> 'ANULADA'")
        .getMany();
      const map = new Map<string, Tercero>();
      detalles.forEach((d) => {
        if (d.contrato?.empleado) map.set(d.contrato.empleado.id, d.contrato.empleado);
      });
      candidatos = Array.from(map.values());
    } else {
      const prefijo = dto.tipo === 'RETEFUENTE' ? '2365' : dto.tipo === 'RETEIVA' ? '2367' : '2368';
      const rows = await this.lineaRepo
        .createQueryBuilder('linea')
        .innerJoin(Asiento, 'asiento', 'asiento.id = linea.asiento_id')
        .innerJoin(PucCuenta, 'puc', 'puc.id = linea.cuenta_id')
        .where('asiento.empresa_id = :empresaId', { empresaId: dto.empresa_id })
        .andWhere('asiento.estado = :estado', { estado: EstadoAsiento.CONTABILIZADO })
        .andWhere('asiento.fecha_contable >= :ini', { ini: `${dto.anio}-01-01` })
        .andWhere('asiento.fecha_contable <= :fin', { fin: `${dto.anio}-12-31` })
        .andWhere('linea.tercero_id IS NOT NULL')
        .andWhere('puc.codigo LIKE :prefijo', { prefijo: `${prefijo}%` })
        .select('DISTINCT linea.tercero_id', 'tercero_id')
        .getRawMany();
      const ids = rows.map((r) => r.tercero_id).filter(Boolean);
      if (ids.length > 0) {
        candidatos = await this.terceroRepo
          .createQueryBuilder('t')
          .where('t.empresa_id = :empresaId', { empresaId: dto.empresa_id })
          .andWhere('t.id IN (:...ids)', { ids })
          .getMany();
      }
    }

    const resultados: Array<{
      tercero_id: string;
      nombre: string;
      email: string | null;
      estado: 'SMTP' | 'SIMULADO_SIN_SMTP' | 'SIN_EMAIL' | 'ERROR';
      detalle: string;
    }> = [];

    for (const terc of candidatos) {
      const nombre = terc.razon_social || terc.nombre_completo;
      if (!terc.email || !terc.email.includes('@')) {
        resultados.push({
          tercero_id: terc.id,
          nombre,
          email: terc.email || null,
          estado: 'SIN_EMAIL',
          detalle: 'Tercero sin correo electrónico registrado en su ficha.',
        });
        continue;
      }

      let asunto = '';
      let htmlBody = '';
      let texto = '';

      if (dto.tipo === 'FORMULARIO_220') {
        const f220 = await this.generarFormulario220(dto.empresa_id, terc.id, dto.anio);
        asunto = `Certificado de Ingresos y Retenciones F220 (${dto.anio}) — ${empresa.razon_social}`;
        texto = `Adjuntamos el resumen oficial de tu Certificado de Ingresos y Retenciones Año ${dto.anio}: Devengos $${f220.totales.pagos_salarios_y_devengos.toLocaleString('es-CO')}, Retefuente $${f220.totales.valor_retencion_en_la_fuente.toLocaleString('es-CO')}.`;
        htmlBody = `<div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;border:1px solid #cbd5e1;border-radius:10px;padding:24px;color:#0f172a;">
          <h2 style="margin:0 0 8px;color:#312e81;">${empresa.razon_social} (NIT ${empresa.nit})</h2>
          <p style="margin:0 0 16px;font-size:13px;color:#475569;">Certificado de Ingresos y Retenciones (Formulario 220) — Año Gravable ${dto.anio}</p>
          <p><strong>Trabajador:</strong> ${nombre} (${terc.numero_identificacion})</p>
          <table style="width:100%;border-collapse:collapse;font-size:13px;margin-top:12px;">
            <tr><td style="padding:6px;border-bottom:1px solid #e2e8f0;">Salarios y demás ingresos laborales</td><td style="padding:6px;border-bottom:1px solid #e2e8f0;text-align:right;font-weight:bold;">$${f220.totales.pagos_salarios_y_devengos.toLocaleString('es-CO')}</td></tr>
            <tr><td style="padding:6px;border-bottom:1px solid #e2e8f0;">Auxilio de transporte</td><td style="padding:6px;border-bottom:1px solid #e2e8f0;text-align:right;">$${f220.totales.auxilio_transporte.toLocaleString('es-CO')}</td></tr>
            <tr><td style="padding:6px;border-bottom:1px solid #e2e8f0;">Cesantías e intereses</td><td style="padding:6px;border-bottom:1px solid #e2e8f0;text-align:right;">$${f220.totales.cesantias_e_intereses_provisionados.toLocaleString('es-CO')}</td></tr>
            <tr><td style="padding:6px;border-bottom:1px solid #e2e8f0;">Aportes obligatorios a Salud</td><td style="padding:6px;border-bottom:1px solid #e2e8f0;text-align:right;">$${f220.totales.aportes_salud_trabajador.toLocaleString('es-CO')}</td></tr>
            <tr><td style="padding:6px;border-bottom:1px solid #e2e8f0;">Aportes a Pensión y FSP</td><td style="padding:6px;border-bottom:1px solid #e2e8f0;text-align:right;">$${f220.totales.aportes_pension_y_fsp_trabajador.toLocaleString('es-CO')}</td></tr>
            <tr><td style="padding:8px;background:#f8fafc;font-weight:bold;">Valor Retención en la Fuente</td><td style="padding:8px;background:#f8fafc;text-align:right;font-weight:bold;color:#1d4ed8;">$${f220.totales.valor_retencion_en_la_fuente.toLocaleString('es-CO')}</td></tr>
          </table>
          <p style="margin-top:16px;font-size:11px;color:#64748b;">Expedido el ${f220.fecha_expedicion}. Generado automáticamente por PACYOLO ERP.</p>
        </div>`;
      } else {
        const cert = await this.generarCertificadoRetencion(dto.empresa_id, terc.id, dto.anio, dto.tipo);
        asunto = `Certificado Anual de ${dto.tipo} (${dto.anio}) — ${empresa.razon_social}`;
        texto = `Certificado ${dto.tipo} Año ${dto.anio}: Base $${cert.total_base.toLocaleString('es-CO')} | Total Retenido $${cert.total_retenido.toLocaleString('es-CO')}.`;
        const filasHtml = cert.conceptos
          .map(
            (c) =>
              `<tr><td style="padding:6px;border-bottom:1px solid #e2e8f0;">${c.codigo_puc} - ${c.concepto}</td><td style="padding:6px;border-bottom:1px solid #e2e8f0;text-align:right;">$${c.base_gravable.toLocaleString('es-CO')}</td><td style="padding:6px;border-bottom:1px solid #e2e8f0;text-align:right;font-weight:bold;">$${c.valor_retenido.toLocaleString('es-CO')}</td></tr>`,
          )
          .join('');
        htmlBody = `<div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;border:1px solid #cbd5e1;border-radius:10px;padding:24px;color:#0f172a;">
          <h2 style="margin:0 0 8px;color:#312e81;">${empresa.razon_social} (NIT ${empresa.nit})</h2>
          <p style="margin:0 0 16px;font-size:13px;color:#475569;">Certificado Anual de ${dto.tipo} — Año Gravable ${dto.anio}</p>
          <p><strong>Sujeto Retenido:</strong> ${nombre} (${terc.numero_identificacion})</p>
          <table style="width:100%;border-collapse:collapse;font-size:13px;margin-top:12px;">
            <thead><tr style="background:#f1f5f9;"><th style="padding:6px;text-align:left;">Concepto</th><th style="padding:6px;text-align:right;">Base</th><th style="padding:6px;text-align:right;">Retenido</th></tr></thead>
            <tbody>${filasHtml || '<tr><td colspan="3" style="padding:8px;">Sin retenciones registradas en el año</td></tr>'}</tbody>
            <tfoot><tr style="background:#f8fafc;font-weight:bold;"><td style="padding:8px;">TOTALES</td><td style="padding:8px;text-align:right;">$${cert.total_base.toLocaleString('es-CO')}</td><td style="padding:8px;text-align:right;color:#1d4ed8;">$${cert.total_retenido.toLocaleString('es-CO')}</td></tr></tfoot>
          </table>
          <p style="margin-top:16px;font-size:11px;color:#64748b;">Expedido el ${cert.fecha_expedicion}. Generado automáticamente por PACYOLO ERP.</p>
        </div>`;
      }

      const envio = this.mailService
        ? await this.mailService.enviarCorreoCorporativo({
            emailDestino: terc.email,
            asunto,
            textoPlano: texto,
            html: htmlBody,
            nombreRemitente: empresa.razon_social,
          })
        : { enviado: false, modo: 'SIMULADO_SIN_SMTP' as const, detalle: 'MailService no inyectado' };

      resultados.push({
        tercero_id: terc.id,
        nombre,
        email: terc.email,
        estado: envio.modo,
        detalle: envio.detalle,
      });
    }

    await this.auditoriaService?.registrarLog({
      empresa_id: dto.empresa_id,
      usuario_id: usuario?.id || usuario?.sub || null,
      usuario_email: usuario?.email || 'sistema@pacyolo.com',
      metodo_http: 'POST',
      ruta: '/api/v1/tributario/certificados/enviar-masivo',
      accion: 'ENVIO_MASIVO_CERTIFICADOS',
      modulo: 'TRIBUTARIO',
      entidad_id: dto.empresa_id,
      datos_nuevos: { tipo: dto.tipo, anio: dto.anio, total_destinatarios: resultados.length },
    });

    return {
      tipo: dto.tipo,
      anio: dto.anio,
      smtp_configurado: this.mailService?.smtpConfigurado() ?? false,
      total_procesados: resultados.length,
      enviados_smtp: resultados.filter((r) => r.estado === 'SMTP').length,
      simulados_sin_smtp: resultados.filter((r) => r.estado === 'SIMULADO_SIN_SMTP').length,
      sin_email: resultados.filter((r) => r.estado === 'SIN_EMAIL').length,
      errores: resultados.filter((r) => r.estado === 'ERROR').length,
      detalle: resultados,
    };
  }
}
