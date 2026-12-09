import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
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
import { AsientosRecurrentesService } from './asientos-recurrentes.service.js';
import { AutoSchedulerService } from './auto-scheduler.service.js';
import {
  CreateAsientoRecurrenteDto,
  UpdateAsientoRecurrenteDto,
  EjecutarRecurrenteDto,
} from './dto/asiento-recurrente.dto.js';

@ApiTags('Asientos Contables Recurrentes')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Controller('asientos/recurrentes')
export class AsientosRecurrentesController {
  constructor(
    private readonly recurrentesService: AsientosRecurrentesService,
    private readonly autoScheduler: AutoSchedulerService,
  ) {}

  private resolverEmpresaId(req: any, empresaIdQuery?: string): string {
    const empresaId = empresaIdQuery || req.headers['x-empresa-id'] || req.user?.empresa_activa_id;
    if (!empresaId) throw new BadRequestException('Debe especificar empresa_id.');
    return empresaId;
  }

  @Get()
  @Roles(
    RolUsuario.SUPER_ADMIN,
    RolUsuario.ADMIN_EMPRESA,
    RolUsuario.CONTADOR_LIDER,
    RolUsuario.AUXILIAR_CONTABLE,
    RolUsuario.AUDITOR_CONSULTA,
  )
  @ApiOperation({ summary: 'Listar plantillas de asientos contables recurrentes' })
  async listar(@Request() req: any, @Query('empresa_id') empresaIdQuery?: string) {
    return await this.recurrentesService.listar(this.resolverEmpresaId(req, empresaIdQuery));
  }

  @Get(':id')
  @Roles(
    RolUsuario.SUPER_ADMIN,
    RolUsuario.ADMIN_EMPRESA,
    RolUsuario.CONTADOR_LIDER,
    RolUsuario.AUXILIAR_CONTABLE,
    RolUsuario.AUDITOR_CONSULTA,
  )
  @ApiOperation({ summary: 'Obtener detalle de plantilla de asiento recurrente' })
  async obtener(
    @Request() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('empresa_id') empresaIdQuery?: string,
  ) {
    return await this.recurrentesService.obtener(this.resolverEmpresaId(req, empresaIdQuery), id);
  }

  @Post()
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER, RolUsuario.AUXILIAR_CONTABLE)
  @ApiOperation({ summary: 'Crear plantilla de asiento contable recurrente' })
  async crear(@Request() req: any, @Body() dto: CreateAsientoRecurrenteDto) {
    return await this.recurrentesService.crear(
      this.resolverEmpresaId(req, dto.empresa_id),
      dto,
      req.user,
    );
  }

  @Patch(':id')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER, RolUsuario.AUXILIAR_CONTABLE)
  @ApiOperation({ summary: 'Actualizar plantilla de asiento recurrente o activar/pausar' })
  async actualizar(
    @Request() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAsientoRecurrenteDto,
    @Query('empresa_id') empresaIdQuery?: string,
  ) {
    return await this.recurrentesService.actualizar(
      this.resolverEmpresaId(req, empresaIdQuery),
      id,
      dto,
      req.user,
    );
  }

  @Post('ejecutar-vencidos')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER)
  @ApiOperation({ summary: 'Ejecutar todos los asientos recurrentes vencidos hasta la fecha de corte' })
  async ejecutarVencidos(@Request() req: any, @Body() dto: EjecutarRecurrenteDto) {
    return await this.recurrentesService.ejecutarVencidos(
      this.resolverEmpresaId(req, dto?.empresa_id),
      dto?.fecha_contable,
      req.user,
    );
  }

  @Post('cron-global')
  @Roles(RolUsuario.SUPER_ADMIN)
  @ApiOperation({ summary: 'Ejecutar barrido global de plantillas recurrentes vencidas en todas las empresas' })
  async cronGlobal(@Body('fecha_corte') fechaCorte?: string) {
    return await this.autoScheduler.ejecutarCicloTodasEmpresas(fechaCorte);
  }

  @Post(':id/ejecutar')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER, RolUsuario.AUXILIAR_CONTABLE)
  @ApiOperation({ summary: 'Ejecutar manualmente un asiento recurrente y avanzar próxima fecha' })
  async ejecutarUno(
    @Request() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: EjecutarRecurrenteDto,
  ) {
    return await this.recurrentesService.ejecutarPlantilla(
      this.resolverEmpresaId(req, dto?.empresa_id),
      id,
      dto?.fecha_contable,
      req.user,
    );
  }

  @Delete(':id')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER)
  @ApiOperation({ summary: 'Eliminar plantilla solo si no ha generado comprobantes (protección en_uso)' })
  async eliminar(
    @Request() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('empresa_id') empresaIdQuery?: string,
  ) {
    return await this.recurrentesService.eliminar(
      this.resolverEmpresaId(req, empresaIdQuery),
      id,
      req.user,
    );
  }
}
