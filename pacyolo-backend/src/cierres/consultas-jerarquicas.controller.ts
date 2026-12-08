import {
  Controller,
  Get,
  Param,
  Query,
  Request,
  UseGuards,
  BadRequestException,
  ParseUUIDPipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { AuthGuard } from '@nestjs/passport';
import { RolesGuard } from '../auth/roles.guard.js';
import { ConsultasJerarquicasService } from './consultas-jerarquicas.service.js';

@ApiTags('Períodos Contables & Cierres NIIF')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Controller('cierres/puc-jerarquico')
export class ConsultasJerarquicasController {
  constructor(private readonly consultasService: ConsultasJerarquicasService) {}

  @Get()
  @ApiOperation({
    summary: 'Consultar balance jerárquico consolidado del PUC (Niveles 1 al 5)',
  })
  async consultar(
    @Request() req: any,
    @Query('empresa_id') empresaIdQuery?: string,
    @Query('fecha_inicio') fechaInicio?: string,
    @Query('fecha_fin') fechaFin?: string,
    @Query('nivel_max') nivelMaxQuery?: string,
    @Query('incluir_cero') incluirCeroQuery?: string,
  ) {
    const empresaId = empresaIdQuery || req.headers['x-empresa-id'] || req.user?.empresa_activa_id;
    if (!empresaId) {
      throw new BadRequestException('Debe especificar empresa_id.');
    }

    const hoy = new Date();
    const anio = hoy.getFullYear();
    const inicio = fechaInicio || `${anio}-01-01`;
    const fin = fechaFin || hoy.toISOString().split('T')[0];
    const nivelMax = nivelMaxQuery ? Math.min(5, Math.max(1, Number(nivelMaxQuery))) : 5;
    const incluirCero = incluirCeroQuery === 'true';

    return await this.consultasService.consultarPucJerarquico(
      empresaId,
      inicio,
      fin,
      nivelMax,
      incluirCero,
    );
  }

  @Get('balance-terceros')
  @ApiOperation({ summary: 'Balance de prueba consolidado por tercero' })
  async balanceTerceros(
    @Request() req: any,
    @Query('empresa_id') empresaIdQuery?: string,
    @Query('fecha_inicio') fechaInicio?: string,
    @Query('fecha_fin') fechaFin?: string,
    @Query('prefijo_puc') prefijoPuc?: string,
  ) {
    const empresaId = empresaIdQuery || req.headers['x-empresa-id'] || req.user?.empresa_activa_id;
    if (!empresaId) throw new BadRequestException('Debe especificar empresa_id.');
    const hoy = new Date();
    const anio = hoy.getFullYear();
    return await this.consultasService.consultarBalancePorTerceros(
      empresaId,
      fechaInicio || `${anio}-01-01`,
      fechaFin || hoy.toISOString().split('T')[0],
      prefijoPuc,
    );
  }

  @Get(':cuentaId/terceros')
  @ApiOperation({
    summary: 'Drill-down analítico por tercero para una cuenta contable o prefijo PUC',
  })
  async drillDownTerceros(
    @Request() req: any,
    @Param('cuentaId', ParseUUIDPipe) cuentaId: string,
    @Query('empresa_id') empresaIdQuery?: string,
    @Query('fecha_inicio') fechaInicio?: string,
    @Query('fecha_fin') fechaFin?: string,
  ) {
    const empresaId = empresaIdQuery || req.headers['x-empresa-id'] || req.user?.empresa_activa_id;
    if (!empresaId) {
      throw new BadRequestException('Debe especificar empresa_id.');
    }

    const hoy = new Date();
    const anio = hoy.getFullYear();
    const inicio = fechaInicio || `${anio}-01-01`;
    const fin = fechaFin || hoy.toISOString().split('T')[0];

    return await this.consultasService.drillDownPorTercero(empresaId, cuentaId, inicio, fin);
  }
}
