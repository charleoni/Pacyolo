import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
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
import { Roles } from '../auth/decorators/roles.decorator.js';
import { RolUsuario } from '../usuarios/enums/rol-usuario.enum.js';
import { ActivosFijosService } from './activos-fijos.service.js';
import {
  CreateActivoFijoDto,
  UpdateActivoFijoDto,
  EjecutarDepreciacionMensualDto,
  RegistrarDeterioroDto,
  RegistrarBajaActivoDto,
  AnularActivoDto,
  ReversarDepreciacionDto,
} from './dto/activos-fijos.dto.js';

@ApiTags('Activos Fijos & Propiedad, Planta y Equipo (NIC 16)')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Controller('activos-fijos')
export class ActivosFijosController {
  constructor(private readonly activosService: ActivosFijosService) {}

  private resolverEmpresaId(req: any, empresaIdQuery?: string): string {
    const empresaId = empresaIdQuery || req.headers['x-empresa-id'] || req.user?.empresa_activa_id;
    if (!empresaId) {
      throw new BadRequestException('Debe especificar empresa_id.');
    }
    return empresaId;
  }

  @Post()
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER, RolUsuario.AUXILIAR_CONTABLE)
  @ApiOperation({ summary: 'Registrar activo fijo con ficha técnica NIIF (y alta contable opcional)' })
  async crear(@Request() req: any, @Body() dto: CreateActivoFijoDto) {
    return await this.activosService.crearActivo(dto, req.user);
  }

  @Get()
  @ApiOperation({ summary: 'Listar catálogo maestro de activos fijos de la empresa' })
  async listar(@Request() req: any, @Query('empresa_id') empresaIdQuery?: string) {
    const empresaId = this.resolverEmpresaId(req, empresaIdQuery);
    return await this.activosService.listarActivos(empresaId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Obtener ficha técnica, historial de depreciaciones y movimientos de un activo' })
  async detalle(
    @Request() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('empresa_id') empresaIdQuery?: string,
  ) {
    const empresaId = this.resolverEmpresaId(req, empresaIdQuery);
    return await this.activosService.obtenerDetalleActivo(empresaId, id);
  }

  @Patch(':id')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER)
  @ApiOperation({ summary: 'Actualizar ficha técnica de activo fijo (con protección NIIF si tiene historial)' })
  async actualizar(
    @Request() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateActivoFijoDto,
    @Query('empresa_id') empresaIdQuery?: string,
  ) {
    const empresaId = this.resolverEmpresaId(req, empresaIdQuery);
    return await this.activosService.actualizarActivo(empresaId, id, dto, req.user);
  }

  @Post(':id/anular')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER)
  @ApiOperation({ summary: 'Anular alta de activo fijo sin depreciaciones ni movimientos posteriores' })
  async anular(
    @Request() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AnularActivoDto,
  ) {
    return await this.activosService.anularActivo(id, dto, req.user);
  }

  @Post('depreciar-mes')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER)
  @ApiOperation({ summary: 'Ejecutar motor de depreciación mensual automática (5160/5260 vs 1592)' })
  async depreciarMes(@Request() req: any, @Body() dto: EjecutarDepreciacionMensualDto) {
    return await this.activosService.ejecutarDepreciacionMensual(dto, req.user);
  }

  @Post('depreciar-mes/reversar')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER)
  @ApiOperation({ summary: 'Reversar depreciación mensual de un período en orden cronológico LIFO' })
  async reversarDepreciacion(@Request() req: any, @Body() dto: ReversarDepreciacionDto) {
    return await this.activosService.reversarDepreciacionMes(dto, req.user);
  }

  @Post(':id/deterioro')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER)
  @ApiOperation({ summary: 'Registrar pérdida por deterioro de valor NIC 36' })
  async deterioro(
    @Request() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RegistrarDeterioroDto,
  ) {
    return await this.activosService.registrarDeterioro(id, dto, req.user);
  }

  @Post(':id/baja')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER)
  @ApiOperation({ summary: 'Registrar baja por obsolescencia o enajenación/venta con utilidad o pérdida' })
  async baja(
    @Request() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RegistrarBajaActivoDto,
  ) {
    return await this.activosService.darDeBajaOEnajenar(id, dto, req.user);
  }
}
