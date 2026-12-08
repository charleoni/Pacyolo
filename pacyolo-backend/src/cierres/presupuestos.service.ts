import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ConflictException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import {
  PresupuestoContable,
  PresupuestoContableLinea,
  EstadoPresupuesto,
} from './entities/presupuesto-contable.entity.js';
import { PucCuenta } from '../puc/entities/puc.entity.js';
import { Asiento, AsientoLinea, EstadoAsiento } from '../asientos/entities/asiento.entity.js';
import { AuditoriaService } from '../auditoria/auditoria.service.js';
import {
  CreatePresupuestoDto,
  UpdatePresupuestoDto,
  ClonarPresupuestoDto,
  PresupuestoLineaDto,
} from './dto/presupuesto.dto.js';
import { generarBufferXlsxMultiHoja } from '../common/xlsx.helper.js';

const MESES_CLAVES = [
  'mes_01',
  'mes_02',
  'mes_03',
  'mes_04',
  'mes_05',
  'mes_06',
  'mes_07',
  'mes_08',
  'mes_09',
  'mes_10',
  'mes_11',
  'mes_12',
] as const;

@Injectable()
export class PresupuestosService {
  constructor(
    @InjectRepository(PresupuestoContable)
    private readonly presupuestoRepo: Repository<PresupuestoContable>,
    @InjectRepository(PresupuestoContableLinea)
    private readonly lineaPresupuestoRepo: Repository<PresupuestoContableLinea>,
    @InjectRepository(PucCuenta)
    private readonly pucRepo: Repository<PucCuenta>,
    @InjectRepository(AsientoLinea)
    private readonly asientoLineaRepo: Repository<AsientoLinea>,
    @Optional()
    private readonly auditoriaService?: AuditoriaService,
  ) {}

  private redondear(v: number): number {
    return Number((Number(v) || 0).toFixed(2));
  }

  private async construirLineas(
    empresaId: string,
    lineasDto: PresupuestoLineaDto[],
  ): Promise<{ lineas: Partial<PresupuestoContableLinea>[]; totalAnual: number }> {
    if (!lineasDto || lineasDto.length === 0) {
      throw new BadRequestException('Debe incluir al menos una cuenta contable en el presupuesto.');
    }

    const cuentaIds = [...new Set(lineasDto.map((l) => l.cuenta_id))];
    const cuentas = await this.pucRepo.find({
      where: { empresa_id: empresaId, id: In(cuentaIds) },
    });
    const mapaCuentas = new Map(cuentas.map((c) => [c.id, c]));

    let totalPresupuesto = 0;
    const lineas: Partial<PresupuestoContableLinea>[] = [];

    for (const item of lineasDto) {
      const cta = mapaCuentas.get(item.cuenta_id);
      if (!cta) {
        throw new BadRequestException(`La cuenta PUC ${item.cuenta_id} no pertenece a esta empresa.`);
      }
      let subtotal = 0;
      const meses: Record<string, number> = {};
      for (const k of MESES_CLAVES) {
        const val = this.redondear(Number((item as any)[k] || 0));
        meses[k] = val;
        subtotal += val;
      }
      const totalLinea = this.redondear(subtotal);
      totalPresupuesto += totalLinea;
      lineas.push({
        cuenta_id: cta.id,
        puc_codigo: cta.codigo,
        puc_nombre: cta.nombre,
        centro_costo_id: item.centro_costo_id || null,
        ...meses,
        total_anual: totalLinea,
      });
    }

    return { lineas, totalAnual: this.redondear(totalPresupuesto) };
  }

  async listar(empresaId: string, anio?: number): Promise<PresupuestoContable[]> {
    const where: any = { empresa_id: empresaId };
    if (anio) where.anio = anio;
    return await this.presupuestoRepo.find({
      where,
      relations: { centro_costo: true, lineas: true },
      order: { anio: 'DESC', codigo: 'ASC' },
    });
  }

  async obtener(empresaId: string, id: string): Promise<PresupuestoContable> {
    const p = await this.presupuestoRepo.findOne({
      where: { id, empresa_id: empresaId },
      relations: { centro_costo: true, lineas: true },
    });
    if (!p) throw new NotFoundException('Presupuesto no encontrado.');
    return p;
  }

  async crear(empresaId: string, dto: CreatePresupuestoDto, usuario?: any): Promise<PresupuestoContable> {
    const codigo = dto.codigo.trim().toUpperCase();
    const existente = await this.presupuestoRepo.findOne({ where: { empresa_id: empresaId, codigo } });
    if (existente) {
      throw new ConflictException(`Ya existe un presupuesto con el código '${codigo}'.`);
    }

    const { lineas, totalAnual } = await this.construirLineas(empresaId, dto.lineas);

    const presupuesto = this.presupuestoRepo.create({
      empresa_id: empresaId,
      codigo,
      nombre: dto.nombre.trim(),
      anio: dto.anio,
      centro_costo_id: dto.centro_costo_id || null,
      observaciones: dto.observaciones?.trim() || null,
      estado: EstadoPresupuesto.BORRADOR,
      total_anual: totalAnual,
      en_uso: false,
      creado_por: usuario?.email || 'SISTEMA',
      lineas: lineas as PresupuestoContableLinea[],
    });

    const guardado = await this.presupuestoRepo.save(presupuesto);
    await this.auditoriaService?.registrarLog({
      empresa_id: empresaId,
      usuario_id: usuario?.id || usuario?.userId || null,
      usuario_email: usuario?.email || 'sistema@pacyolo.com',
      metodo_http: 'POST',
      ruta: '/api/v1/cierres/presupuestos',
      modulo: 'CIERRES',
      accion: 'CREAR_PRESUPUESTO',
      entidad_id: guardado.id,
      datos_nuevos: { codigo: guardado.codigo, anio: guardado.anio, total_anual: totalAnual },
    });

    return await this.obtener(empresaId, guardado.id);
  }

  async actualizar(
    empresaId: string,
    id: string,
    dto: UpdatePresupuestoDto,
    usuario?: any,
  ): Promise<PresupuestoContable> {
    const p = await this.obtener(empresaId, id);
    if (p.estado === EstadoPresupuesto.CERRADO) {
      throw new BadRequestException('No se puede modificar un presupuesto cerrado.');
    }
    if (p.estado === EstadoPresupuesto.APROBADO) {
      throw new BadRequestException(
        'El presupuesto está aprobado. Reábralo a borrador o clone una nueva versión para editarlo.',
      );
    }

    if (dto.nombre !== undefined) p.nombre = dto.nombre.trim();
    if (dto.centro_costo_id !== undefined) p.centro_costo_id = dto.centro_costo_id;
    if (dto.observaciones !== undefined) p.observaciones = dto.observaciones;

    if (dto.lineas) {
      await this.lineaPresupuestoRepo.delete({ presupuesto_id: p.id });
      const { lineas, totalAnual } = await this.construirLineas(empresaId, dto.lineas);
      p.lineas = lineas.map((l) =>
        this.lineaPresupuestoRepo.create({ ...l, presupuesto_id: p.id }),
      );
      p.total_anual = totalAnual;
    }

    await this.presupuestoRepo.save(p);
    await this.auditoriaService?.registrarLog({
      empresa_id: empresaId,
      usuario_id: usuario?.id || usuario?.userId || null,
      usuario_email: usuario?.email || 'sistema@pacyolo.com',
      metodo_http: 'PATCH',
      ruta: `/api/v1/cierres/presupuestos/${p.id}`,
      modulo: 'CIERRES',
      accion: 'ACTUALIZAR_PRESUPUESTO',
      entidad_id: p.id,
      datos_nuevos: { codigo: p.codigo, total_anual: p.total_anual },
    });

    return await this.obtener(empresaId, p.id);
  }

  async aprobar(empresaId: string, id: string, usuario?: any): Promise<PresupuestoContable> {
    const p = await this.obtener(empresaId, id);
    if (p.estado === EstadoPresupuesto.CERRADO) {
      throw new BadRequestException('Un presupuesto cerrado no puede volver a aprobarse.');
    }
    p.estado = EstadoPresupuesto.APROBADO;
    p.en_uso = true;
    p.aprobado_por = usuario?.email || 'SISTEMA';
    p.fecha_aprobacion = new Date();
    await this.presupuestoRepo.save(p);

    await this.auditoriaService?.registrarLog({
      empresa_id: empresaId,
      usuario_id: usuario?.id || usuario?.userId || null,
      usuario_email: usuario?.email || 'sistema@pacyolo.com',
      metodo_http: 'POST',
      ruta: `/api/v1/cierres/presupuestos/${p.id}/aprobar`,
      modulo: 'CIERRES',
      accion: 'APROBAR_PRESUPUESTO',
      entidad_id: p.id,
      datos_nuevos: { codigo: p.codigo, estado: p.estado },
    });

    return await this.obtener(empresaId, p.id);
  }

  async clonar(
    empresaId: string,
    id: string,
    dto: ClonarPresupuestoDto,
    usuario?: any,
  ): Promise<PresupuestoContable> {
    const origen = await this.obtener(empresaId, id);
    const factor = 1 + Number(dto.porcentaje_variacion || 0) / 100;

    const lineas: PresupuestoLineaDto[] = (origen.lineas || []).map((l) => {
      const obj: any = {
        cuenta_id: l.cuenta_id,
        centro_costo_id: l.centro_costo_id || undefined,
      };
      for (const k of MESES_CLAVES) {
        obj[k] = this.redondear(Number((l as any)[k] || 0) * factor);
      }
      return obj;
    });

    return await this.crear(
      empresaId,
      {
        codigo: dto.nuevo_codigo,
        nombre: dto.nuevo_nombre || `${origen.nombre} (${dto.nuevo_anio})`,
        anio: dto.nuevo_anio,
        centro_costo_id: origen.centro_costo_id || undefined,
        observaciones: `Clonado de ${origen.codigo} con variación ${dto.porcentaje_variacion || 0}%`,
        lineas,
      },
      usuario,
    );
  }

  async eliminar(empresaId: string, id: string, usuario?: any): Promise<{ ok: boolean }> {
    const p = await this.obtener(empresaId, id);
    if (p.en_uso || p.estado !== EstadoPresupuesto.BORRADOR) {
      throw new ConflictException(
        `El presupuesto ${p.codigo} está ${p.estado} o en uso y no puede eliminarse.`,
      );
    }
    await this.presupuestoRepo.remove(p);
    await this.auditoriaService?.registrarLog({
      empresa_id: empresaId,
      usuario_id: usuario?.id || usuario?.userId || null,
      usuario_email: usuario?.email || 'sistema@pacyolo.com',
      metodo_http: 'DELETE',
      ruta: `/api/v1/cierres/presupuestos/${id}`,
      modulo: 'CIERRES',
      accion: 'ELIMINAR_PRESUPUESTO',
      entidad_id: id,
      datos_anteriores: { codigo: p.codigo, estado: p.estado },
    });
    return { ok: true };
  }

  /**
   * Compara el presupuesto por cuenta y centro de costos contra las líneas contabilizadas reales.
   */
  async obtenerEjecucionVsReal(
    empresaId: string,
    presupuestoId: string,
    mesInicio = 1,
    mesFin = 12,
  ) {
    const mIni = Math.max(1, Math.min(12, Math.trunc(mesInicio || 1)));
    const mFin = Math.max(mIni, Math.min(12, Math.trunc(mesFin || 12)));
    const p = await this.obtener(empresaId, presupuestoId);

    const ultimoDiaMes = new Date(p.anio, mFin, 0).getDate();
    const fechaInicio = `${p.anio}-${String(mIni).padStart(2, '0')}-01`;
    const fechaFin = `${p.anio}-${String(mFin).padStart(2, '0')}-${String(ultimoDiaMes).padStart(2, '0')}`;

    const qb = this.asientoLineaRepo
      .createQueryBuilder('linea')
      .innerJoin(Asiento, 'asiento', 'asiento.id = linea.asiento_id')
      .where('asiento.empresa_id = :empresaId', { empresaId })
      .andWhere('asiento.estado = :estado', { estado: EstadoAsiento.CONTABILIZADO })
      .andWhere("(asiento.origen_documento_tipo IS NULL OR asiento.origen_documento_tipo <> 'REVERSION_NIIF')")
      .andWhere('asiento.fecha_contable >= :fechaInicio', { fechaInicio })
      .andWhere('asiento.fecha_contable <= :fechaFin', { fechaFin });

    if (p.centro_costo_id) {
      qb.andWhere('linea.centro_costo_id = :ccId', { ccId: p.centro_costo_id });
    }

    const raws = await qb
      .select('linea.cuenta_id', 'cuenta_id')
      .addSelect('linea.centro_costo_id', 'centro_costo_id')
      .addSelect('COALESCE(SUM(linea.debito), 0)', 'deb')
      .addSelect('COALESCE(SUM(linea.credito), 0)', 'cred')
      .groupBy('linea.cuenta_id')
      .addGroupBy('linea.centro_costo_id')
      .getRawMany();

    const mapaGlobal = new Map<string, { deb: number; cred: number }>();
    const mapaPorCc = new Map<string, { deb: number; cred: number }>();

    for (const r of raws || []) {
      const deb = Number(r.deb || 0);
      const cred = Number(r.cred || 0);
      const prevG = mapaGlobal.get(r.cuenta_id) || { deb: 0, cred: 0 };
      mapaGlobal.set(r.cuenta_id, { deb: prevG.deb + deb, cred: prevG.cred + cred });
      if (r.centro_costo_id) {
        const k = `${r.cuenta_id}::${r.centro_costo_id}`;
        const prevC = mapaPorCc.get(k) || { deb: 0, cred: 0 };
        mapaPorCc.set(k, { deb: prevC.deb + deb, cred: prevC.cred + cred });
      }
    }

    let totalPresupuestadoPeriodo = 0;
    let totalEjecutadoPeriodo = 0;

    const detalle = (p.lineas || []).map((linea) => {
      let presupuestadoPeriodo = 0;
      for (let m = mIni; m <= mFin; m++) {
        const clave = `mes_${String(m).padStart(2, '0')}`;
        presupuestadoPeriodo += Number((linea as any)[clave] || 0);
      }
      presupuestadoPeriodo = this.redondear(presupuestadoPeriodo);

      const ccFiltro = linea.centro_costo_id || p.centro_costo_id;
      const mov = ccFiltro
        ? mapaPorCc.get(`${linea.cuenta_id}::${ccFiltro}`) || { deb: 0, cred: 0 }
        : mapaGlobal.get(linea.cuenta_id) || { deb: 0, cred: 0 };

      const clase = (linea.puc_codigo || '').charAt(0);
      const esIngreso = clase === '4' || clase === '2' || clase === '3';
      const ejecutado = this.redondear(esIngreso ? mov.cred - mov.deb : mov.deb - mov.cred);

      const porcentaje =
        presupuestadoPeriodo > 0
          ? Number(((ejecutado / presupuestadoPeriodo) * 100).toFixed(2))
          : ejecutado > 0
            ? 100
            : 0;

      // En gastos/costos: variación positiva = ahorro disponible; negativo = sobrecosto.
      // En ingresos: variación positiva = superávit vs meta; negativo = déficit.
      const variacion = this.redondear(
        esIngreso ? ejecutado - presupuestadoPeriodo : presupuestadoPeriodo - ejecutado,
      );

      let semaforo: 'OPTIMO' | 'ALERTA' | 'EXCEDIDO' | 'CUMPLIDO';
      if (esIngreso) {
        semaforo = porcentaje >= 100 ? 'CUMPLIDO' : porcentaje >= 75 ? 'OPTIMO' : 'ALERTA';
      } else {
        semaforo = porcentaje > 100 ? 'EXCEDIDO' : porcentaje >= 85 ? 'ALERTA' : 'OPTIMO';
      }

      totalPresupuestadoPeriodo += presupuestadoPeriodo;
      totalEjecutadoPeriodo += ejecutado;

      return {
        cuenta_id: linea.cuenta_id,
        puc_codigo: linea.puc_codigo,
        puc_nombre: linea.puc_nombre,
        naturaleza_presupuesto: esIngreso ? 'INGRESO_META' : 'GASTO_COSTO_INVERSION',
        presupuestado_anual: this.redondear(Number(linea.total_anual)),
        presupuestado_periodo: presupuestadoPeriodo,
        ejecutado_real: ejecutado,
        variacion,
        porcentaje_ejecucion: porcentaje,
        semaforo,
      };
    });

    totalPresupuestadoPeriodo = this.redondear(totalPresupuestadoPeriodo);
    totalEjecutadoPeriodo = this.redondear(totalEjecutadoPeriodo);

    return {
      presupuesto: {
        id: p.id,
        codigo: p.codigo,
        nombre: p.nombre,
        anio: p.anio,
        estado: p.estado,
        centro_costo_id: p.centro_costo_id,
        centro_costo_nombre: p.centro_costo?.nombre || 'Consolidado Empresa',
        total_anual: this.redondear(Number(p.total_anual)),
      },
      rango: { mes_inicio: mIni, mes_fin: mFin, fecha_inicio: fechaInicio, fecha_fin: fechaFin },
      resumen: {
        total_presupuestado_periodo: totalPresupuestadoPeriodo,
        total_ejecutado_periodo: totalEjecutadoPeriodo,
        variacion_neta: this.redondear(totalPresupuestadoPeriodo - totalEjecutadoPeriodo),
        porcentaje_global:
          totalPresupuestadoPeriodo > 0
            ? Number(((totalEjecutadoPeriodo / totalPresupuestadoPeriodo) * 100).toFixed(2))
            : 0,
      },
      lineas: detalle,
    };
  }

  async exportarEjecucionXlsx(
    empresaId: string,
    presupuestoId: string,
    mesInicio = 1,
    mesFin = 12,
  ): Promise<{ filename: string; buffer: Buffer }> {
    const reporte = await this.obtenerEjecucionVsReal(empresaId, presupuestoId, mesInicio, mesFin);
    const buf = generarBufferXlsxMultiHoja([
      {
        nombre: 'Resumen',
        encabezados: ['Campo', 'Valor'],
        filas: [
          ['Código', reporte.presupuesto.codigo],
          ['Nombre', reporte.presupuesto.nombre],
          ['Año', reporte.presupuesto.anio],
          ['Centro de Costos', reporte.presupuesto.centro_costo_nombre],
          ['Estado', reporte.presupuesto.estado],
          ['Rango Meses', `${reporte.rango.mes_inicio} a ${reporte.rango.mes_fin}`],
          ['Total Presupuestado Período', reporte.resumen.total_presupuestado_periodo],
          ['Total Ejecutado Real', reporte.resumen.total_ejecutado_periodo],
          ['Variación Neta', reporte.resumen.variacion_neta],
          ['% Ejecución Global', reporte.resumen.porcentaje_global],
        ],
      },
      {
        nombre: 'Ejecucion_Vs_Real',
        encabezados: [
          'Código PUC',
          'Cuenta',
          'Tipo',
          'Presupuestado Anual',
          'Presupuestado Período',
          'Ejecutado Real',
          'Variación',
          '% Ejecución',
          'Semáforo',
        ],
        filas: reporte.lineas.map((l) => [
          l.puc_codigo,
          l.puc_nombre,
          l.naturaleza_presupuesto,
          l.presupuestado_anual,
          l.presupuestado_periodo,
          l.ejecutado_real,
          l.variacion,
          l.porcentaje_ejecucion,
          l.semaforo,
        ]),
      },
    ]);

    return {
      filename: `Ejecucion_Presupuestal_${reporte.presupuesto.codigo}_M${reporte.rango.mes_inicio}-${reporte.rango.mes_fin}.xlsx`,
      buffer: buf,
    };
  }
}
