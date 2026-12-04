import {
  Controller,
  Get,
  Post,
  Body,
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
import { PeriodosService } from './periodos.service.js';
import { CambiarEstadoPeriodoDto, CerrarMensualDto } from './dto/periodo-contable.dto.js';

@ApiTags('Períodos Contables & Cierres NIIF')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Controller('periodos')
export class PeriodosController {
  constructor(private readonly periodosService: PeriodosService) {}

  @Get()
  @ApiOperation({ summary: 'Listar los 12 períodos contables de un año fiscal para la empresa' })
  async listar(
    @Request() req: any,
    @Query('empresa_id') empresaIdQuery?: string,
    @Query('anio') anioQuery?: string,
  ) {
    const empresaId = empresaIdQuery || req.headers['x-empresa-id'] || req.user?.empresa_activa_id;
    if (!empresaId) {
      throw new BadRequestException('Debe especificar empresa_id.');
    }
    const anio = anioQuery ? Number(anioQuery) : new Date().getFullYear();
    return await this.periodosService.listarPeriodos(empresaId, anio);
  }

  @Post('estado')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER)
  @ApiOperation({
    summary: 'Cerrar, bloquear por auditoría o reabrir un período contable mensual',
  })
  async cambiarEstado(@Request() req: any, @Body() dto: CambiarEstadoPeriodoDto) {
    return await this.periodosService.cambiarEstadoPeriodo(dto, req.user);
  }

  @Get('pre-cierre-mensual')
  @ApiOperation({
    summary: 'Ejecutar checklist de pre-cierre mensual (descuadres, borradores y resumen de resultados)',
  })
  async preCierreMensual(
    @Request() req: any,
    @Query('empresa_id') empresaIdQuery?: string,
    @Query('anio') anioQuery?: string,
    @Query('mes') mesQuery?: string,
  ) {
    const empresaId = empresaIdQuery || req.headers['x-empresa-id'] || req.user?.empresa_activa_id;
    if (!empresaId) {
      throw new BadRequestException('Debe especificar empresa_id.');
    }
    const anio = anioQuery ? Number(anioQuery) : new Date().getFullYear();
    const mes = mesQuery ? Number(mesQuery) : new Date().getMonth() + 1;
    return await this.periodosService.preCierreMensual(empresaId, anio, mes);
  }

  @Post('cerrar-mensual')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER)
  @ApiOperation({
    summary: 'Validar checklist de pre-cierre mensual y activar candado CERRADO_MENSUAL',
  })
  async cerrarMensual(@Request() req: any, @Body() body: CerrarMensualDto) {
    return await this.periodosService.cerrarMensual(
      body.empresa_id,
      body.anio,
      body.mes,
      body.motivo,
      req.user,
    );
  }
}
