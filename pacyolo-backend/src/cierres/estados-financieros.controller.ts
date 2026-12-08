import {
  Controller,
  Get,
  Query,
  Request,
  Res,
  UseGuards,
  BadRequestException,
} from '@nestjs/common';
import type { Response } from 'express';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { AuthGuard } from '@nestjs/passport';
import { RolesGuard } from '../auth/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { RolUsuario } from '../usuarios/enums/rol-usuario.enum.js';
import { EstadosFinancierosService } from './estados-financieros.service.js';
import { generarBufferXlsxMultiHoja } from '../common/xlsx.helper.js';

@ApiTags('Los 5 Estados Financieros NIIF (NIC 1 / NIC 7)')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Roles(
  RolUsuario.SUPER_ADMIN,
  RolUsuario.ADMIN_EMPRESA,
  RolUsuario.CONTADOR_LIDER,
  RolUsuario.AUXILIAR_CONTABLE,
  RolUsuario.AUDITOR_CONSULTA,
)
@Controller('cierres/estados-financieros')
export class EstadosFinancierosController {
  constructor(private readonly efService: EstadosFinancierosService) {}

  private resolverParametros(
    req: any,
    empresaIdQuery?: string,
    fechaInicio?: string,
    fechaFin?: string,
  ) {
    const empresaId = empresaIdQuery || req.headers['x-empresa-id'] || req.user?.empresa_activa_id;
    if (!empresaId) {
      throw new BadRequestException('Debe especificar empresa_id.');
    }
    const hoy = new Date();
    const anio = hoy.getFullYear();
    return {
      empresaId,
      inicio: fechaInicio || `${anio}-01-01`,
      fin: fechaFin || hoy.toISOString().split('T')[0],
    };
  }

  @Get('situacion-financiera')
  @ApiOperation({ summary: '1. Estado de Situación Financiera (ESF / Balance General NIIF)' })
  async situacionFinanciera(
    @Request() req: any,
    @Query('empresa_id') empresaIdQuery?: string,
    @Query('fecha_inicio') fechaInicio?: string,
    @Query('fecha_corte') fechaCorte?: string,
  ) {
    const { empresaId, inicio, fin } = this.resolverParametros(
      req,
      empresaIdQuery,
      fechaInicio,
      fechaCorte,
    );
    return await this.efService.estadoSituacionFinanciera(empresaId, inicio, fin);
  }

  @Get('resultado-integral')
  @ApiOperation({ summary: '2. Estado de Resultado Integral (ERI — NIC 1)' })
  async resultadoIntegral(
    @Request() req: any,
    @Query('empresa_id') empresaIdQuery?: string,
    @Query('fecha_inicio') fechaInicio?: string,
    @Query('fecha_fin') fechaFin?: string,
  ) {
    const { empresaId, inicio, fin } = this.resolverParametros(
      req,
      empresaIdQuery,
      fechaInicio,
      fechaFin,
    );
    return await this.efService.estadoResultadoIntegral(empresaId, inicio, fin);
  }

  @Get('cambios-patrimonio')
  @ApiOperation({ summary: '3. Estado de Cambios en el Patrimonio (ECP — NIC 1)' })
  async cambiosPatrimonio(
    @Request() req: any,
    @Query('empresa_id') empresaIdQuery?: string,
    @Query('fecha_inicio') fechaInicio?: string,
    @Query('fecha_fin') fechaFin?: string,
  ) {
    const { empresaId, inicio, fin } = this.resolverParametros(
      req,
      empresaIdQuery,
      fechaInicio,
      fechaFin,
    );
    return await this.efService.estadoCambiosPatrimonio(empresaId, inicio, fin);
  }

  @Get('flujos-efectivo')
  @ApiOperation({ summary: '4. Estado de Flujos de Efectivo (NIC 7 — Directo e Indirecto)' })
  async flujosEfectivo(
    @Request() req: any,
    @Query('empresa_id') empresaIdQuery?: string,
    @Query('fecha_inicio') fechaInicio?: string,
    @Query('fecha_fin') fechaFin?: string,
  ) {
    const { empresaId, inicio, fin } = this.resolverParametros(
      req,
      empresaIdQuery,
      fechaInicio,
      fechaFin,
    );
    return await this.efService.estadoFlujosEfectivo(empresaId, inicio, fin);
  }

  @Get('notas-revelaciones')
  @ApiOperation({ summary: '5. Notas y Revelaciones a los Estados Financieros (NIC 1)' })
  async notasRevelaciones(
    @Request() req: any,
    @Query('empresa_id') empresaIdQuery?: string,
    @Query('fecha_inicio') fechaInicio?: string,
    @Query('fecha_fin') fechaFin?: string,
  ) {
    const { empresaId, inicio, fin } = this.resolverParametros(
      req,
      empresaIdQuery,
      fechaInicio,
      fechaFin,
    );
    return await this.efService.notasRevelaciones(empresaId, inicio, fin);
  }

  @Get('comparativos')
  @ApiOperation({ summary: '6. Estados Financieros Comparativos (ESF y ERI entre 2 períodos)' })
  async comparativos(
    @Request() req: any,
    @Query('empresa_id') empresaIdQuery?: string,
    @Query('fecha_inicio') fechaInicio?: string,
    @Query('fecha_fin') fechaFin?: string,
    @Query('fecha_inicio_comp') fechaInicioComp?: string,
    @Query('fecha_fin_comp') fechaFinComp?: string,
  ) {
    const { empresaId, inicio, fin } = this.resolverParametros(req, empresaIdQuery, fechaInicio, fechaFin);
    const anioPrev = new Date(inicio).getFullYear() - 1;
    return await this.efService.estadosComparativos(
      empresaId,
      inicio,
      fin,
      fechaInicioComp || `${anioPrev}-01-01`,
      fechaFinComp || `${anioPrev}-12-31`,
    );
  }

  @Get('centro-costos')
  @ApiOperation({ summary: '7. Estado de Resultados por Centro de Costos' })
  async centroCostos(
    @Request() req: any,
    @Query('empresa_id') empresaIdQuery?: string,
    @Query('fecha_inicio') fechaInicio?: string,
    @Query('fecha_fin') fechaFin?: string,
  ) {
    const { empresaId, inicio, fin } = this.resolverParametros(req, empresaIdQuery, fechaInicio, fechaFin);
    return await this.efService.resultadosPorCentroCostos(empresaId, inicio, fin);
  }

  @Get('exportar-xlsx')
  @ApiOperation({ summary: 'Exportar Paquete Completo de Estados Financieros NIIF (.xlsx multi-hoja)' })
  async exportarPaqueteXlsx(
    @Request() req: any,
    @Res() res: Response,
    @Query('empresa_id') empresaIdQuery?: string,
    @Query('fecha_inicio') fechaInicio?: string,
    @Query('fecha_fin') fechaFin?: string,
  ) {
    const { empresaId, inicio, fin } = this.resolverParametros(req, empresaIdQuery, fechaInicio, fechaFin);
    const [esf, eri, flujos, centros] = await Promise.all([
      this.efService.estadoSituacionFinanciera(empresaId, inicio, fin),
      this.efService.estadoResultadoIntegral(empresaId, inicio, fin),
      this.efService.estadoFlujosEfectivo(empresaId, inicio, fin),
      this.efService.resultadosPorCentroCostos(empresaId, inicio, fin),
    ]);

    const flattenEsf = (arr: any[], seccion: string) =>
      (arr || []).map((c: any) => [seccion, c.codigo || '', c.nombre || '', Number(c.saldo ?? c.valor ?? 0)]);

    const buffer = generarBufferXlsxMultiHoja([
      {
        nombre: 'Situacion_Financiera',
        encabezados: ['Sección', 'Código PUC', 'Cuenta', 'Saldo'],
        filas: [
          ...flattenEsf((esf as any)?.activo_corriente, 'ACTIVO CORRIENTE'),
          ...flattenEsf((esf as any)?.activo_no_corriente, 'ACTIVO NO CORRIENTE'),
          ...flattenEsf((esf as any)?.pasivo_corriente, 'PASIVO CORRIENTE'),
          ...flattenEsf((esf as any)?.pasivo_no_corriente, 'PASIVO NO CORRIENTE'),
          ...flattenEsf((esf as any)?.patrimonio, 'PATRIMONIO'),
          ['RESUMEN', '', 'TOTAL ACTIVOS', Number((esf as any)?.totales?.total_activos || 0)],
          ['RESUMEN', '', 'TOTAL PASIVO + PATRIMONIO', Number((esf as any)?.totales?.total_pasivo_y_patrimonio || 0)],
        ],
      },
      {
        nombre: 'Resultado_Integral',
        encabezados: ['Concepto', 'Valor'],
        filas: [
          ['Ingresos Operacionales', Number((eri as any)?.resumen?.ingresos_operacionales || 0)],
          ['Costos de Venta', Number((eri as any)?.resumen?.costos_venta || 0)],
          ['Utilidad Bruta', Number((eri as any)?.resumen?.utilidad_bruta || 0)],
          ['Gastos Administración', Number((eri as any)?.resumen?.gastos_administracion || 0)],
          ['Gastos Ventas', Number((eri as any)?.resumen?.gastos_ventas || 0)],
          ['Utilidad Operacional', Number((eri as any)?.resumen?.utilidad_operacional || 0)],
          ['Utilidad Neta del Ejercicio', Number((eri as any)?.resumen?.utilidad_neta || 0)],
        ],
      },
      {
        nombre: 'Flujos_Efectivo_NIC7',
        encabezados: ['Actividad', 'Concepto', 'Valor'],
        filas: [
          ['Operación', 'Flujo Neto de Operación (Indirecto)', Number((flujos as any)?.metodo_indirecto?.flujo_operacion || 0)],
          ['Inversión', 'Flujo de Inversión', Number((flujos as any)?.metodo_indirecto?.flujo_inversion || 0)],
          ['Financiación', 'Flujo de Financiación', Number((flujos as any)?.metodo_indirecto?.flujo_financiacion || 0)],
          ['Directo', 'Cobros a Clientes', Number((flujos as any)?.metodo_directo?.cobros_clientes || 0)],
          ['Directo', 'Pagos a Proveedores/Gastos', Number((flujos as any)?.metodo_directo?.pagos_proveedores || 0)],
          ['Directo', 'Pagos Nómina', Number((flujos as any)?.metodo_directo?.pagos_nomina || 0)],
        ],
      },
      {
        nombre: 'Centros_Costo',
        encabezados: ['Código CC', 'Centro de Costos', 'Ingresos', 'Costos', 'Gastos', 'Resultado Neto', 'Margen %'],
        filas: (centros?.centros || []).map((c: any) => [
          c.codigo,
          c.nombre,
          c.ingresos,
          c.costos,
          c.gastos,
          c.resultado_neto,
          c.margen_pct,
        ]),
      },
    ]);

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="Estados_Financieros_NIIF_${inicio}_a_${fin}.xlsx"`,
    );
    res.send(buffer);
  }
}
