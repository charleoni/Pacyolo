import {
  Controller,
  Get,
  Query,
  Request,
  UseGuards,
  BadRequestException,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { AuthGuard } from '@nestjs/passport';
import { RolesGuard } from '../auth/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { RolUsuario } from '../usuarios/enums/rol-usuario.enum.js';
import { EstadosFinancierosService } from './estados-financieros.service.js';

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
}
