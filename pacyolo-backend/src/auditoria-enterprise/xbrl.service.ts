import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { EstadosFinancierosService } from '../cierres/estados-financieros.service.js';
import { Empresa } from '../empresas/entities/empresa.entity.js';
import { PucCuenta } from '../puc/entities/puc.entity.js';
import { AuditoriaService } from '../auditoria/auditoria.service.js';
import { ExportarXbrlDto, UpsertXbrlMapeoDto } from './dto/auditoria-enterprise.dto.js';
import { GrupoNiifXbrl, XbrlMapeoPuc } from './entities/xbrl-mapeo.entity.js';

@Injectable()
export class XbrlService {
  constructor(
    @InjectRepository(XbrlMapeoPuc)
    private readonly mapeoRepo: Repository<XbrlMapeoPuc>,
    @InjectRepository(Empresa)
    private readonly empresaRepo: Repository<Empresa>,
    @InjectRepository(PucCuenta)
    private readonly pucRepo: Repository<PucCuenta>,
    private readonly estadosFinancierosService: EstadosFinancierosService,
    private readonly auditoriaService: AuditoriaService,
  ) {}

  async listarMapeos(empresaId: string) {
    return this.mapeoRepo.find({
      where: { empresa_id: empresaId },
      relations: { puc: true },
      order: { estado_financiero: 'ASC', etiqueta_xbrl: 'ASC' },
    });
  }

  async guardarMapeo(empresaId: string, dto: UpsertXbrlMapeoDto, usuarioId: string | null) {
    const puc = await this.pucRepo.findOne({ where: { id: dto.puc_id, empresa_id: empresaId } });
    if (!puc) throw new NotFoundException('Cuenta PUC no encontrada para esta empresa.');

    let registro = await this.mapeoRepo.findOne({
      where: { empresa_id: empresaId, puc_id: dto.puc_id, grupo_niif: dto.grupo_niif },
    });

    if (registro) {
      registro.etiqueta_xbrl = dto.etiqueta_xbrl;
      registro.estado_financiero = dto.estado_financiero;
      registro.descripcion_taxonomia = dto.descripcion_taxonomia || null;
    } else {
      registro = this.mapeoRepo.create({
        empresa_id: empresaId,
        puc_id: dto.puc_id,
        grupo_niif: dto.grupo_niif,
        etiqueta_xbrl: dto.etiqueta_xbrl,
        estado_financiero: dto.estado_financiero,
        descripcion_taxonomia: dto.descripcion_taxonomia || null,
      });
    }

    const saved = await this.mapeoRepo.save(registro);
    await this.auditoriaService.registrarLog({
      empresa_id: empresaId,
      usuario_id: usuarioId,
      accion: 'UPSERT_MAPEO_XBRL',
      modulo: 'AUDITORIA_ENTERPRISE',
      entidad_id: saved.id,
      ruta: '/auditoria-enterprise/xbrl/mapeos',
      metodo_http: 'POST',
      datos_nuevos: { codigo_puc: puc.codigo, etiqueta_xbrl: dto.etiqueta_xbrl, grupo_niif: dto.grupo_niif },
    });
    return saved;
  }

  private escapeXml(value: string): string {
    return String(value || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  /**
   * Genera instancia XML compatible con taxonomía Supersociedades STORM / XBRL Express.
   */
  async generarExportacionXbrl(
    empresaId: string,
    dto: ExportarXbrlDto,
    usuarioId: string | null,
  ) {
    const empresa = await this.empresaRepo.findOne({ where: { id: empresaId } });
    if (!empresa) throw new NotFoundException('Empresa no encontrada.');

    const grupo = dto.grupo_niif || GrupoNiifXbrl.GRUPO_2_PYMES;
    const nsPrefix = grupo === GrupoNiifXbrl.GRUPO_1_PLENAS ? 'ifrs-full' : 'ifrs-smes';
    const schemaRef =
      grupo === GrupoNiifXbrl.GRUPO_1_PLENAS
        ? 'http://xbrl.supersociedades.gov.co/taxonomy/2024/ifrs_full_entry_point.xsd'
        : 'http://xbrl.supersociedades.gov.co/taxonomy/2024/ifrs_smes_entry_point.xsd';

    const [esf, eri, flujos] = await Promise.all([
      this.estadosFinancierosService.estadoSituacionFinanciera(
        empresaId,
        dto.fecha_inicio,
        dto.fecha_corte,
      ),
      this.estadosFinancierosService.estadoResultadoIntegral(
        empresaId,
        dto.fecha_inicio,
        dto.fecha_corte,
      ),
      this.estadosFinancierosService.estadoFlujosEfectivo(
        empresaId,
        dto.fecha_inicio,
        dto.fecha_corte,
      ),
    ]);

    const conceptos = [
      { tag: 'Assets', context: 'ctx_instante', valor: esf.activo.total_activo },
      { tag: 'CurrentAssets', context: 'ctx_instante', valor: esf.activo.total_corriente },
      { tag: 'NoncurrentAssets', context: 'ctx_instante', valor: esf.activo.total_no_corriente },
      { tag: 'Liabilities', context: 'ctx_instante', valor: esf.pasivo.total_pasivo },
      { tag: 'CurrentLiabilities', context: 'ctx_instante', valor: esf.pasivo.total_corriente },
      { tag: 'NoncurrentLiabilities', context: 'ctx_instante', valor: esf.pasivo.total_no_corriente },
      { tag: 'Equity', context: 'ctx_instante', valor: esf.patrimonio.total_patrimonio },
      { tag: 'Revenue', context: 'ctx_periodo', valor: eri.secciones.ingresos_operacionales },
      { tag: 'CostOfSales', context: 'ctx_periodo', valor: eri.secciones.costos_ventas_y_produccion },
      { tag: 'GrossProfit', context: 'ctx_periodo', valor: eri.secciones.utilidad_bruta },
      { tag: 'ProfitLossFromOperatingActivities', context: 'ctx_periodo', valor: eri.secciones.utilidad_operacional },
      { tag: 'ProfitLoss', context: 'ctx_periodo', valor: eri.secciones.utilidad_neta_periodo },
      { tag: 'CashFlowsFromUsedInOperatingActivities', context: 'ctx_periodo', valor: flujos.metodo_indirecto.flujo_neto_operacion },
      { tag: 'CashFlowsFromUsedInInvestingActivities', context: 'ctx_periodo', valor: flujos.metodo_indirecto.flujo_neto_inversion },
      { tag: 'CashFlowsFromUsedInFinancingActivities', context: 'ctx_periodo', valor: flujos.metodo_indirecto.flujo_neto_financiacion },
    ];

    const nitEntity = `${empresa.nit}${empresa.dv ? `-${empresa.dv}` : ''}`;
    const ciiu = dto.codigo_ciiu || '6201';

    const lineasXml = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      `<xbrli:xbrl xmlns:xbrli="http://www.xbrl.org/2003/instance"`,
      `  xmlns:link="http://www.xbrl.org/2003/linkbase"`,
      `  xmlns:xlink="http://www.w3.org/1999/xlink"`,
      `  xmlns:iso4217="http://www.xbrl.org/2003/iso4217"`,
      `  xmlns:${nsPrefix}="http://xbrl.ifrs.org/taxonomy/2024-03-27/${nsPrefix}"`,
      `  xmlns:co-ss="http://www.supersociedades.gov.co/xbrl/2024">`,
      `  <link:schemaRef xlink:type="simple" xlink:href="${schemaRef}"/>`,
      `  <xbrli:context id="ctx_instante">`,
      `    <xbrli:entity><xbrli:identifier scheme="http://www.dian.gov.co/nit">${this.escapeXml(nitEntity)}</xbrli:identifier></xbrli:entity>`,
      `    <xbrli:period><xbrli:instant>${dto.fecha_corte}</xbrli:instant></xbrli:period>`,
      `  </xbrli:context>`,
      `  <xbrli:context id="ctx_periodo">`,
      `    <xbrli:entity><xbrli:identifier scheme="http://www.dian.gov.co/nit">${this.escapeXml(nitEntity)}</xbrli:identifier></xbrli:entity>`,
      `    <xbrli:period><xbrli:startDate>${dto.fecha_inicio}</xbrli:startDate><xbrli:endDate>${dto.fecha_corte}</xbrli:endDate></xbrli:period>`,
      `  </xbrli:context>`,
      `  <xbrli:unit id="COP"><xbrli:measure>iso4217:COP</xbrli:measure></xbrli:unit>`,
      `  <!-- Caratula Institucional Supersociedades -->`,
      `  <co-ss:NombreDeLaEntidad contextRef="ctx_periodo">${this.escapeXml(empresa.razon_social)}</co-ss:NombreDeLaEntidad>`,
      `  <co-ss:NumeroIdentificacionTributariaNIT contextRef="ctx_periodo">${this.escapeXml(nitEntity)}</co-ss:NumeroIdentificacionTributariaNIT>`,
      `  <co-ss:CodigoCIIU contextRef="ctx_periodo">${this.escapeXml(ciiu)}</co-ss:CodigoCIIU>`,
      `  <co-ss:GrupoNIIF contextRef="ctx_periodo">${grupo}</co-ss:GrupoNIIF>`,
      `  <!-- Hechos Financieros Taxonomia ${nsPrefix} -->`,
      ...conceptos.map(
        (c) =>
          `  <${nsPrefix}:${c.tag} contextRef="${c.context}" unitRef="COP" decimals="2">${Number(c.valor || 0).toFixed(2)}</${nsPrefix}:${c.tag}>`,
      ),
      `</xbrli:xbrl>`,
    ];

    const xml = lineasXml.join('\n');

    await this.auditoriaService.registrarLog({
      empresa_id: empresaId,
      usuario_id: usuarioId,
      accion: 'EXPORTAR_XBRL',
      modulo: 'AUDITORIA_ENTERPRISE',
      entidad_id: empresaId,
      ruta: '/auditoria-enterprise/xbrl/exportar',
      metodo_http: 'POST',
      datos_nuevos: { fecha_inicio: dto.fecha_inicio, fecha_corte: dto.fecha_corte, grupo_niif: grupo },
    });

    return {
      archivo_nombre: `XBRL_Supersociedades_${empresa.nit}_${dto.fecha_corte}.xml`,
      grupo_niif: grupo,
      caratula: {
        razon_social: empresa.razon_social,
        nit: nitEntity,
        ciiu,
        fecha_inicio: dto.fecha_inicio,
        fecha_corte: dto.fecha_corte,
      },
      conceptos,
      xml,
    };
  }
}
