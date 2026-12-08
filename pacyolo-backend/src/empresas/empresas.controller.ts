import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  ParseUUIDPipe,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { EmpresasService } from './empresas.service.js';
import { CreateEmpresaDto, UpdatePerfilOperativoDto } from './dto/create-empresa.dto.js';
import { ToggleEstadoEmpresaDto } from './dto/toggle-estado-empresa.dto.js';
import { Empresa } from './entities/empresa.entity.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { RolUsuario } from '../usuarios/enums/rol-usuario.enum.js';

@ApiTags('Empresas (Tenants)')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('empresas')
export class EmpresasController {
  constructor(private readonly empresasService: EmpresasService) {}

  @Post()
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA)
  @ApiOperation({
    summary: 'Registrar una nueva empresa (Tenant contable)',
    description:
      'Crea una empresa en el sistema, calcula automáticamente su dígito de verificación DIAN y genera su API Key de integración.',
  })
  @ApiResponse({ status: 201, description: 'Empresa creada exitosamente', type: Empresa })
  @ApiResponse({ status: 409, description: 'Ya existe una empresa con ese NIT' })
  async create(@Body() createEmpresaDto: CreateEmpresaDto): Promise<Empresa> {
    return await this.empresasService.create(createEmpresaDto);
  }

  @Get()
  @ApiOperation({ summary: 'Listar todas las empresas registradas' })
  @ApiResponse({ status: 200, type: [Empresa] })
  async findAll(): Promise<Empresa[]> {
    return await this.empresasService.findAll();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Obtener detalle de una empresa por ID' })
  @ApiResponse({ status: 200, type: Empresa })
  @ApiResponse({ status: 404, description: 'Empresa no encontrada' })
  async findOne(@Param('id', ParseUUIDPipe) id: string): Promise<Empresa> {
    return await this.empresasService.findOne(id);
  }

  @Post(':id/regenerar-api-key')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA)
  @ApiOperation({ summary: 'Regenerar API Key de integración para una empresa' })
  @ApiResponse({ status: 200, description: 'Nueva API Key generada' })
  async regenerarApiKey(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<{ api_key: string }> {
    return await this.empresasService.regenerarApiKey(id);
  }

  @Patch(':id/estado')
  @Roles(RolUsuario.SUPER_ADMIN)
  @ApiOperation({ summary: 'Activar o suspender una empresa (Solo Super Admin)' })
  @ApiResponse({ status: 200, description: 'Estado actualizado', type: Empresa })
  async toggleEstado(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ToggleEstadoEmpresaDto,
  ): Promise<Empresa> {
    return await this.empresasService.toggleEstado(id, dto.activo);
  }

  @Patch(':id/perfil-operativo')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA)
  @ApiOperation({ summary: 'Cambiar perfil operativo entre TIENDA_PYME y EMPRESA_FULL' })
  async actualizarPerfilOperativo(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePerfilOperativoDto,
  ): Promise<Empresa> {
    return await this.empresasService.actualizarPerfilOperativo(id, dto.perfil_operativo);
  }

  @Get(':id/tablero-ejecutivo')
  @ApiOperation({ summary: 'Métricas reales en tiempo real del negocio/empresa para el tablero principal' })
  async obtenerTableroEjecutivo(@Param('id', ParseUUIDPipe) id: string) {
    return await this.empresasService.obtenerTableroEjecutivo(id);
  }
}
