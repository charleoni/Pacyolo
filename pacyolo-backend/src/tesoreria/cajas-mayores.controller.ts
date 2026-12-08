import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Request,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { RolUsuario } from '../usuarios/enums/rol-usuario.enum.js';
import { CajasMayoresService } from './cajas-mayores.service.js';
import {
  AbrirTurnoCajaDto,
  CerrarTurnoCajaDto,
  CreateCajaMayorDto,
  CreateTrasladoFondoDto,
  UpdateCajaMayorDto,
} from './dto/cajas-mayores.dto.js';

@ApiTags('Tesorería — Cajas Mayores, Turnos POS y Traslados')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('tesoreria/cajas-mayores')
export class CajasMayoresController {
  constructor(private readonly service: CajasMayoresService) {}

  private empresaId(req: any): string {
    return req.headers['x-empresa-id'] || req.user?.empresa_activa_id;
  }

  @Get()
  listarCajas(@Request() req: any) {
    return this.service.listarCajas(this.empresaId(req));
  }

  @Post()
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER)
  crearCaja(@Request() req: any, @Body() dto: CreateCajaMayorDto) {
    return this.service.crearCaja(this.empresaId(req), dto);
  }

  @Patch(':id')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER)
  actualizarCaja(@Request() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateCajaMayorDto) {
    return this.service.actualizarCaja(this.empresaId(req), id, dto);
  }

  @Delete(':id')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER)
  eliminarCaja(@Request() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.eliminarCaja(this.empresaId(req), id);
  }

  @Get('turnos')
  listarTurnos(@Request() req: any) {
    return this.service.listarTurnos(this.empresaId(req));
  }

  @Post('turnos/abrir')
  abrirTurno(@Request() req: any, @Body() dto: AbrirTurnoCajaDto) {
    return this.service.abrirTurno(this.empresaId(req), dto, req.user);
  }

  @Get('turnos/:id/resumen')
  resumenTurno(@Request() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.obtenerResumenTurno(this.empresaId(req), id);
  }

  @Post('turnos/:id/cerrar')
  cerrarTurno(@Request() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CerrarTurnoCajaDto) {
    return this.service.cerrarTurno(this.empresaId(req), id, dto, req.user);
  }

  @Get('traslados')
  listarTraslados(@Request() req: any) {
    return this.service.listarTraslados(this.empresaId(req));
  }

  @Post('traslados')
  crearTraslado(@Request() req: any, @Body() dto: CreateTrasladoFondoDto) {
    return this.service.crearTraslado(this.empresaId(req), dto, req.user);
  }

  @Post('traslados/:id/anular')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER)
  anularTraslado(@Request() req: any, @Param('id', ParseUUIDPipe) id: string, @Body('motivo') motivo: string) {
    return this.service.anularTraslado(this.empresaId(req), id, motivo || 'Anulación solicitada por usuario', req.user);
  }
}
