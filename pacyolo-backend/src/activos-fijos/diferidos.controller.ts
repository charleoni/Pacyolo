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
import { DiferidosService } from './diferidos.service.js';
import {
  CreateDiferidoDto,
  UpdateDiferidoDto,
  EjecutarAmortizacionMesDto,
  ReversarAmortizacionMesDto,
} from './dto/diferidos.dto.js';

@ApiTags('Diferidos & Gastos Pagados por Anticipado (Grupo 17)')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Controller('diferidos')
export class DiferidosController {
  constructor(private readonly diferidosService: DiferidosService) {}

  private resolverEmpresaId(req: any, empresaIdQuery?: string): string {
    const empresaId = empresaIdQuery || req.headers['x-empresa-id'] || req.user?.empresa_activa_id;
    if (!empresaId) throw new BadRequestException('Debe especificar empresa_id.');
    return empresaId;
  }

  @Get()
  @ApiOperation({ summary: 'Listar gastos diferidos e intangibles amortizables (Grupo 17)' })
  async listar(@Request() req: any, @Query('empresa_id') empresaIdQuery?: string) {
    return await this.diferidosService.listar(this.resolverEmpresaId(req, empresaIdQuery));
  }

  @Get(':id')
  @ApiOperation({ summary: 'Detalle de diferido y tabla de cuotas amortizadas' })
  async obtener(
    @Request() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('empresa_id') empresaIdQuery?: string,
  ) {
    return await this.diferidosService.obtener(this.resolverEmpresaId(req, empresaIdQuery), id);
  }

  @Post()
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER, RolUsuario.AUXILIAR_CONTABLE)
  @ApiOperation({ summary: 'Crear gasto diferido (Grupo 17) con alta contable opcional' })
  async crear(@Request() req: any, @Body() dto: CreateDiferidoDto) {
    return await this.diferidosService.crear(
      this.resolverEmpresaId(req, dto.empresa_id),
      dto,
      req.user,
    );
  }

  @Patch(':id')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER)
  @ApiOperation({ summary: 'Actualizar metadatos o cuenta de gasto de un diferido' })
  async actualizar(
    @Request() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateDiferidoDto,
    @Query('empresa_id') empresaIdQuery?: string,
  ) {
    return await this.diferidosService.actualizar(
      this.resolverEmpresaId(req, empresaIdQuery),
      id,
      dto,
      req.user,
    );
  }

  @Post('amortizar-mes')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER)
  @ApiOperation({ summary: 'Ejecutar amortización mensual automática de diferidos (CAU 51/52 vs 17xx)' })
  async amortizarMes(@Request() req: any, @Body() dto: EjecutarAmortizacionMesDto) {
    return await this.diferidosService.ejecutarAmortizacionMensual(
      this.resolverEmpresaId(req, dto.empresa_id),
      dto,
      req.user,
    );
  }

  @Post('amortizar-mes/reversar')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER)
  @ApiOperation({ summary: 'Reversar amortización mensual de diferidos en orden LIFO' })
  async reversarMes(@Request() req: any, @Body() dto: ReversarAmortizacionMesDto) {
    return await this.diferidosService.reversarAmortizacionMes(
      this.resolverEmpresaId(req, dto.empresa_id),
      dto,
      req.user,
    );
  }

  @Post(':id/anular')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER)
  @ApiOperation({ summary: 'Anular diferido sin amortizaciones activas' })
  async anular(
    @Request() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { motivo?: string; empresa_id?: string },
  ) {
    return await this.diferidosService.anular(
      this.resolverEmpresaId(req, body?.empresa_id),
      id,
      body?.motivo || 'Anulación solicitada',
      req.user,
    );
  }
}
