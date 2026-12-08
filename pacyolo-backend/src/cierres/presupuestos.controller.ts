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
  Res,
  UseGuards,
  BadRequestException,
  ParseUUIDPipe,
} from '@nestjs/common';
import type { Response } from 'express';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { AuthGuard } from '@nestjs/passport';
import { RolesGuard } from '../auth/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { RolUsuario } from '../usuarios/enums/rol-usuario.enum.js';
import { PresupuestosService } from './presupuestos.service.js';
import {
  CreatePresupuestoDto,
  UpdatePresupuestoDto,
  ClonarPresupuestoDto,
} from './dto/presupuesto.dto.js';

@ApiTags('Presupuestos Contables & Control por Centro de Costos')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Controller('cierres/presupuestos')
export class PresupuestosController {
  constructor(private readonly presupuestosService: PresupuestosService) {}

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
  @ApiOperation({ summary: 'Listar presupuestos contables de la empresa' })
  async listar(
    @Request() req: any,
    @Query('empresa_id') empresaIdQuery?: string,
    @Query('anio') anioQuery?: string,
  ) {
    const empresaId = this.resolverEmpresaId(req, empresaIdQuery);
    return await this.presupuestosService.listar(empresaId, anioQuery ? Number(anioQuery) : undefined);
  }

  @Get(':id')
  @Roles(
    RolUsuario.SUPER_ADMIN,
    RolUsuario.ADMIN_EMPRESA,
    RolUsuario.CONTADOR_LIDER,
    RolUsuario.AUXILIAR_CONTABLE,
    RolUsuario.AUDITOR_CONSULTA,
  )
  @ApiOperation({ summary: 'Obtener detalle completo de un presupuesto' })
  async obtener(
    @Request() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('empresa_id') empresaIdQuery?: string,
  ) {
    return await this.presupuestosService.obtener(this.resolverEmpresaId(req, empresaIdQuery), id);
  }

  @Get(':id/ejecucion')
  @Roles(
    RolUsuario.SUPER_ADMIN,
    RolUsuario.ADMIN_EMPRESA,
    RolUsuario.CONTADOR_LIDER,
    RolUsuario.AUXILIAR_CONTABLE,
    RolUsuario.AUDITOR_CONSULTA,
  )
  @ApiOperation({ summary: 'Comparar presupuesto vs ejecución contable real por centro de costos' })
  async ejecucion(
    @Request() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('empresa_id') empresaIdQuery?: string,
    @Query('mes_inicio') mesInicioQuery?: string,
    @Query('mes_fin') mesFinQuery?: string,
  ) {
    return await this.presupuestosService.obtenerEjecucionVsReal(
      this.resolverEmpresaId(req, empresaIdQuery),
      id,
      mesInicioQuery ? Number(mesInicioQuery) : 1,
      mesFinQuery ? Number(mesFinQuery) : 12,
    );
  }

  @Get(':id/exportar-xlsx')
  @Roles(
    RolUsuario.SUPER_ADMIN,
    RolUsuario.ADMIN_EMPRESA,
    RolUsuario.CONTADOR_LIDER,
    RolUsuario.AUXILIAR_CONTABLE,
    RolUsuario.AUDITOR_CONSULTA,
  )
  @ApiOperation({ summary: 'Descargar comparación Presupuesto vs Ejecución en Excel (.xlsx) multi-hoja' })
  async exportarXlsx(
    @Request() req: any,
    @Res() res: Response,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('empresa_id') empresaIdQuery?: string,
    @Query('mes_inicio') mesInicioQuery?: string,
    @Query('mes_fin') mesFinQuery?: string,
  ) {
    const { filename, buffer } = await this.presupuestosService.exportarEjecucionXlsx(
      this.resolverEmpresaId(req, empresaIdQuery),
      id,
      mesInicioQuery ? Number(mesInicioQuery) : 1,
      mesFinQuery ? Number(mesFinQuery) : 12,
    );
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(buffer);
  }

  @Post()
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER)
  @ApiOperation({ summary: 'Crear presupuesto contable por cuenta PUC y centro de costos opcional' })
  async crear(@Request() req: any, @Body() dto: CreatePresupuestoDto) {
    return await this.presupuestosService.crear(
      this.resolverEmpresaId(req, dto.empresa_id),
      dto,
      req.user,
    );
  }

  @Patch(':id')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER)
  @ApiOperation({ summary: 'Actualizar presupuesto en estado BORRADOR' })
  async actualizar(
    @Request() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePresupuestoDto,
    @Query('empresa_id') empresaIdQuery?: string,
  ) {
    return await this.presupuestosService.actualizar(
      this.resolverEmpresaId(req, empresaIdQuery),
      id,
      dto,
      req.user,
    );
  }

  @Post(':id/aprobar')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER)
  @ApiOperation({ summary: 'Aprobar presupuesto para control ejecutivo' })
  async aprobar(
    @Request() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('empresa_id') empresaIdQuery?: string,
  ) {
    return await this.presupuestosService.aprobar(
      this.resolverEmpresaId(req, empresaIdQuery),
      id,
      req.user,
    );
  }

  @Post(':id/clonar')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER)
  @ApiOperation({ summary: 'Clonar presupuesto a otro año con porcentaje de variación' })
  async clonar(
    @Request() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ClonarPresupuestoDto,
    @Query('empresa_id') empresaIdQuery?: string,
  ) {
    return await this.presupuestosService.clonar(
      this.resolverEmpresaId(req, empresaIdQuery),
      id,
      dto,
      req.user,
    );
  }

  @Delete(':id')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER)
  @ApiOperation({ summary: 'Eliminar presupuesto solo si está en BORRADOR y sin uso' })
  async eliminar(
    @Request() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('empresa_id') empresaIdQuery?: string,
  ) {
    return await this.presupuestosService.eliminar(
      this.resolverEmpresaId(req, empresaIdQuery),
      id,
      req.user,
    );
  }
}
