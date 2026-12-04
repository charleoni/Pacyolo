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
import { CierreAnualService } from './cierre-anual.service.js';
import { EjecutarCierreAnualDto } from './dto/periodo-contable.dto.js';

@ApiTags('Períodos Contables & Cierres NIIF')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Controller('cierres/anual')
export class CierreAnualController {
  constructor(private readonly cierreAnualService: CierreAnualService) {}

  @Get()
  @ApiOperation({ summary: 'Listar historial de cierres anuales ejecutados en la empresa' })
  async listar(
    @Request() req: any,
    @Query('empresa_id') empresaIdQuery?: string,
  ) {
    const empresaId = empresaIdQuery || req.headers['x-empresa-id'] || req.user?.empresa_activa_id;
    if (!empresaId) {
      throw new BadRequestException('Debe especificar empresa_id.');
    }
    return await this.cierreAnualService.listarCierres(empresaId);
  }

  @Get('previsualizar')
  @ApiOperation({
    summary: 'Previsualizar el comprobante CIE de cierre anual NIIF al 31 de diciembre',
  })
  async previsualizar(
    @Request() req: any,
    @Query('empresa_id') empresaIdQuery?: string,
    @Query('anio') anioQuery?: string,
  ) {
    const empresaId = empresaIdQuery || req.headers['x-empresa-id'] || req.user?.empresa_activa_id;
    if (!empresaId) {
      throw new BadRequestException('Debe especificar empresa_id.');
    }
    const anio = anioQuery ? Number(anioQuery) : new Date().getFullYear();
    return await this.cierreAnualService.previsualizarCierreAnual(empresaId, anio);
  }

  @Post('ejecutar')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER)
  @ApiOperation({
    summary: 'Ejecutar el Cierre Anual NIIF generando el Comprobante CIE y sellando el año',
  })
  async ejecutar(@Request() req: any, @Body() dto: EjecutarCierreAnualDto) {
    return await this.cierreAnualService.ejecutarCierreAnual(dto, req.user);
  }
}
