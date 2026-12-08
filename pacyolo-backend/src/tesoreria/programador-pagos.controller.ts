import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  ParseUUIDPipe,
  Request,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { RolUsuario } from '../usuarios/enums/rol-usuario.enum.js';
import { ProgramadorPagosService } from './programador-pagos.service.js';
import {
  CreatePagoRecurrenteDto,
  UpdatePagoRecurrenteDto,
  CreateAnticipoProveedorDto,
  CruzarAnticipoCxpDto,
  CreateProgramacionPagoDto,
  MotivoAccionProgramacionDto,
} from './dto/programador-pagos.dto.js';

@ApiTags('Tesorería — Programador de Pagos, Recurrentes & Anticipos')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('tesoreria/programador')
export class ProgramadorPagosController {
  constructor(private readonly programadorService: ProgramadorPagosService) {}

  private resolverEmpresaId(req: any, empresaBody?: string): string {
    return empresaBody || req.headers['x-empresa-id'] || req.user?.empresa_activa_id;
  }

  @Get('agenda')
  @ApiOperation({ summary: 'Agenda unificada de obligaciones por vencer vs liquidez disponible en bancos' })
  async obtenerAgenda(@Request() req: any) {
    return await this.programadorService.obtenerAgendaPagos(this.resolverEmpresaId(req));
  }

  @Get('flujo-caja-proyectado')
  @ApiOperation({ summary: 'Flujo de caja proyectado 360 (CxC vs Pasivos/Nómina/Créditos) y flujo diario real 1105/1110' })
  async flujoCajaProyectado(
    @Request() req: any,
    @Query('fecha_inicio') fechaInicio?: string,
    @Query('fecha_fin') fechaFin?: string,
  ) {
    return await this.programadorService.obtenerFlujoCajaProyectado360(
      this.resolverEmpresaId(req),
      fechaInicio,
      fechaFin,
    );
  }

  // ---- Compromisos Recurrentes ----
  @Get('recurrentes')
  @ApiOperation({ summary: 'Listar compromisos de pago recurrentes con conteo de uso' })
  async listarRecurrentes(@Request() req: any) {
    return await this.programadorService.listarRecurrentes(this.resolverEmpresaId(req));
  }

  @Post('recurrentes')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER)
  async crearRecurrente(@Request() req: any, @Body() dto: CreatePagoRecurrenteDto) {
    return await this.programadorService.crearRecurrente(this.resolverEmpresaId(req, dto.empresa_id), dto);
  }

  @Patch('recurrentes/:id')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER)
  async actualizarRecurrente(
    @Request() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePagoRecurrenteDto,
  ) {
    return await this.programadorService.actualizarRecurrente(this.resolverEmpresaId(req), id, dto);
  }

  @Delete('recurrentes/:id')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER)
  async eliminarRecurrente(@Request() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return await this.programadorService.eliminarRecurrente(this.resolverEmpresaId(req), id);
  }

  // ---- Anticipos a Proveedores (133005) ----
  @Get('anticipos')
  async listarAnticipos(@Request() req: any) {
    return await this.programadorService.listarAnticipos(this.resolverEmpresaId(req));
  }

  @Post('anticipos')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER, RolUsuario.AUXILIAR_CONTABLE)
  async crearAnticipo(@Request() req: any, @Body() dto: CreateAnticipoProveedorDto) {
    return await this.programadorService.crearAnticipo(
      this.resolverEmpresaId(req, dto.empresa_id),
      dto,
      req.user,
    );
  }

  @Post('anticipos/:id/cruzar')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER)
  async cruzarAnticipo(
    @Request() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CruzarAnticipoCxpDto,
  ) {
    return await this.programadorService.cruzarAnticipoConCxp(
      this.resolverEmpresaId(req, dto.empresa_id),
      id,
      dto,
      req.user,
    );
  }

  // ---- Lotes / Programaciones de Pago ----
  @Get('lotes')
  async listarProgramaciones(@Request() req: any) {
    return await this.programadorService.listarProgramaciones(this.resolverEmpresaId(req));
  }

  @Post('lotes')
  async crearProgramacion(@Request() req: any, @Body() dto: CreateProgramacionPagoDto) {
    return await this.programadorService.crearProgramacion(
      this.resolverEmpresaId(req, dto.empresa_id),
      dto,
      req.user,
    );
  }

  @Post('lotes/:id/enviar-aprobacion')
  async enviarAAprobacion(@Request() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return await this.programadorService.enviarAAprobacion(this.resolverEmpresaId(req), id);
  }

  @Post('lotes/:id/aprobar')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER)
  async aprobarProgramacion(@Request() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return await this.programadorService.aprobarProgramacion(this.resolverEmpresaId(req), id, req.user);
  }

  @Post('lotes/:id/rechazar')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER)
  async rechazarProgramacion(
    @Request() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: MotivoAccionProgramacionDto,
  ) {
    return await this.programadorService.rechazarOAnularProgramacion(
      this.resolverEmpresaId(req, dto.empresa_id),
      id,
      'RECHAZADA',
      dto.motivo,
      req.user,
    );
  }

  @Post('lotes/:id/anular')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER)
  async anularProgramacion(
    @Request() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: MotivoAccionProgramacionDto,
  ) {
    return await this.programadorService.rechazarOAnularProgramacion(
      this.resolverEmpresaId(req, dto.empresa_id),
      id,
      'ANULADA',
      dto.motivo,
      req.user,
    );
  }

  @Post('lotes/:id/ejecutar')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER)
  async ejecutarProgramacion(@Request() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return await this.programadorService.ejecutarProgramacion(this.resolverEmpresaId(req), id, req.user);
  }

  @Get('lotes/:id/ach')
  async generarAch(@Request() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return await this.programadorService.generarArchivoAch(this.resolverEmpresaId(req), id);
  }
}
