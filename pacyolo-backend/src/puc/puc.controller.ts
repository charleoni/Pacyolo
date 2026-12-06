import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  Query,
  ParseUUIDPipe,
  Request,
  BadRequestException,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiQuery, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { RolUsuario } from '../usuarios/enums/rol-usuario.enum.js';
import { PucService } from './puc.service.js';
import { CreatePucCuentaDto } from './dto/create-puc-cuenta.dto.js';
import { UpdatePucCuentaDto } from './dto/update-puc-cuenta.dto.js';
import { ToggleEstadoPucDto } from './dto/toggle-estado-puc.dto.js';
import { PucCuenta } from './entities/puc.entity.js';

@ApiTags('PUC (Plan Único de Cuentas NIIF)')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('puc')
export class PucController {
  constructor(private readonly pucService: PucService) {}

  private resolverEmpresaId(req: any, queryEmpresaId?: string): string {
    const empresaId = queryEmpresaId || req.headers?.['x-empresa-id'] || req.user?.empresa_activa_id;
    if (!empresaId) {
      throw new BadRequestException('empresa_id es requerido como query param o header x-empresa-id');
    }
    return empresaId;
  }

  @Post('sembrar/:empresa_id')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER)
  @ApiOperation({
    summary: 'Sembrar el catálogo PUC estándar NIIF para una empresa',
    description:
      'Inyecta el árbol oficial de cuentas contables de Colombia NIIF (Activos, Pasivos, Patrimonio, Ingresos, Gastos, Costos) para la empresa indicada.',
  })
  @ApiResponse({ status: 201, description: 'Catálogo sembrado' })
  async sembrarPuc(
    @Param('empresa_id', ParseUUIDPipe) empresaId: string,
  ): Promise<{ total_cuentas: number; mensaje: string }> {
    return await this.pucService.sembrarPucEmpresa(empresaId);
  }

  @Post()
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER)
  @ApiOperation({ summary: 'Crear una cuenta contable personalizada en el PUC' })
  @ApiResponse({ status: 201, description: 'Cuenta creada exitosamente', type: PucCuenta })
  @ApiResponse({ status: 400, description: 'Inconsistencia jerárquica o de clase PUC' })
  @ApiResponse({ status: 409, description: 'Ya existe una cuenta con ese código' })
  async create(
    @Body() createPucCuentaDto: CreatePucCuentaDto,
    @Request() req: any,
  ): Promise<PucCuenta> {
    return await this.pucService.create(createPucCuentaDto, req.user?.sub);
  }

  @Get()
  @ApiOperation({ summary: 'Listar todas las cuentas del PUC de una empresa' })
  @ApiQuery({ name: 'empresa_id', required: false })
  @ApiQuery({ name: 'incluir_inactivas', required: false, type: Boolean })
  @ApiResponse({ status: 200, type: [PucCuenta] })
  async findAll(
    @Request() req: any,
    @Query('empresa_id') queryEmpresaId?: string,
    @Query('incluir_inactivas') incluirInactivas?: string,
  ): Promise<PucCuenta[]> {
    const empresaId = this.resolverEmpresaId(req, queryEmpresaId);
    const verInactivas = incluirInactivas === 'true';
    return await this.pucService.findAll(empresaId, verInactivas);
  }

  @Get('auxiliares')
  @ApiOperation({
    summary: 'Listar únicamente cuentas auxiliares (que permiten movimiento)',
    description: 'Ideal para poblar selectores en creación de asientos o mapeos.',
  })
  @ApiQuery({ name: 'empresa_id', required: false })
  @ApiResponse({ status: 200, type: [PucCuenta] })
  async findAuxiliares(
    @Request() req: any,
    @Query('empresa_id') queryEmpresaId?: string,
  ): Promise<PucCuenta[]> {
    const empresaId = this.resolverEmpresaId(req, queryEmpresaId);
    return await this.pucService.findAuxiliares(empresaId);
  }

  @Get('arbol')
  @ApiOperation({
    summary: 'Obtener el catálogo PUC estructurado en árbol jerárquico',
    description: 'Devuelve las clases raíz (1 al 6) con sus ramas de hijos anidados.',
  })
  @ApiQuery({ name: 'empresa_id', required: false })
  @ApiResponse({ status: 200, type: [PucCuenta] })
  async getTree(
    @Request() req: any,
    @Query('empresa_id') queryEmpresaId?: string,
  ): Promise<PucCuenta[]> {
    const empresaId = this.resolverEmpresaId(req, queryEmpresaId);
    return await this.pucService.getTree(empresaId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Obtener el detalle de una cuenta contable por ID' })
  @ApiResponse({ status: 200, type: PucCuenta })
  @ApiResponse({ status: 404, description: 'Cuenta no encontrada' })
  async findOne(@Param('id', ParseUUIDPipe) id: string): Promise<PucCuenta> {
    return await this.pucService.findOne(id);
  }

  @Patch(':id')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER)
  @ApiOperation({ summary: 'Actualizar cuenta contable del PUC (protegido si ya tiene asientos)' })
  @ApiResponse({ status: 200, type: PucCuenta })
  @ApiResponse({ status: 400, description: 'Restricción contable por movimientos o jerarquía' })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePucCuentaDto,
    @Request() req: any,
  ): Promise<PucCuenta> {
    const empresaContext = req.user?.es_super_admin ? undefined : req.headers?.['x-empresa-id'];
    return await this.pucService.update(id, dto, empresaContext, req.user?.sub);
  }

  @Patch(':id/estado')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER)
  @ApiOperation({ summary: 'Activar o desactivar una cuenta contable del PUC' })
  @ApiResponse({ status: 200, type: PucCuenta })
  async toggleEstado(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ToggleEstadoPucDto,
    @Request() req: any,
  ): Promise<PucCuenta> {
    const empresaContext = req.user?.es_super_admin ? undefined : req.headers?.['x-empresa-id'];
    return await this.pucService.toggleEstado(id, dto.activo, empresaContext, req.user?.sub);
  }
}
