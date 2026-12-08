import {
  Controller,
  Get,
  Post,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  Request,
} from '@nestjs/common';
import { CxcService } from './cxc.service.js';
import { RegistrarRecaudoDto, RegistrarRecaudoMultipleDto, CreateAnticipoClienteDto, CruzarAnticipoCxcDto } from './dto/cxc.dto.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { RolUsuario } from '../usuarios/enums/rol-usuario.enum.js';

@Controller('cxc')
@UseGuards(JwtAuthGuard, RolesGuard)
export class CxcController {
  constructor(private readonly cxcService: CxcService) {}

  @Get()
  async listarCartera(
    @Request() req: any,
    @Query('search') search?: string,
    @Query('estado') estado?: string,
  ) {
    const empresaId = req.headers['x-empresa-id'] || req.user?.empresa_activa_id;
    return await this.cxcService.listarCartera(empresaId, search, estado);
  }

  @Get('recaudos')
  async listarTodosRecaudos(
    @Request() req: any,
    @Query('fecha_inicio') fechaInicio?: string,
    @Query('fecha_fin') fechaFin?: string,
  ) {
    const empresaId = req.headers['x-empresa-id'] || req.user?.empresa_activa_id;
    return await this.cxcService.listarTodosRecaudos(empresaId, fechaInicio, fechaFin);
  }

  @Post('recaudos')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER, RolUsuario.AUXILIAR_CONTABLE, RolUsuario.CAJERO_POS, RolUsuario.VENDEDOR)
  async registrarRecaudo(@Request() req: any, @Body() dto: RegistrarRecaudoDto) {
    const empresaId = req.headers['x-empresa-id'] || req.user?.empresa_activa_id;
    return await this.cxcService.registrarRecaudo(empresaId, dto, req.user);
  }

  @Post('recaudos-multiples')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER, RolUsuario.AUXILIAR_CONTABLE, RolUsuario.CAJERO_POS, RolUsuario.VENDEDOR)
  async registrarRecaudoMultiple(@Request() req: any, @Body() dto: RegistrarRecaudoMultipleDto) {
    const empresaId = req.headers['x-empresa-id'] || req.user?.empresa_activa_id;
    return await this.cxcService.registrarRecaudoMultiple(empresaId, dto, req.user);
  }

  @Get('recaudos/:cxcId')
  async listarRecaudosPorFactura(@Request() req: any, @Param('cxcId') cxcId: string) {
    const empresaId = req.headers['x-empresa-id'] || req.user?.empresa_activa_id;
    return await this.cxcService.listarRecaudosPorFactura(empresaId, cxcId);
  }

  @Get('anticipos')
  async listarAnticipos(@Request() req: any) {
    const empresaId = req.headers['x-empresa-id'] || req.user?.empresa_activa_id;
    return await this.cxcService.listarAnticipos(empresaId);
  }

  @Post('anticipos')
  async crearAnticipo(@Request() req: any, @Body() dto: CreateAnticipoClienteDto) {
    const empresaId = req.headers['x-empresa-id'] || req.user?.empresa_activa_id;
    return await this.cxcService.crearAnticipoCliente(empresaId, dto, req.user);
  }

  @Post('anticipos/:id/cruzar')
  async cruzarAnticipo(
    @Request() req: any,
    @Param('id') id: string,
    @Body() dto: CruzarAnticipoCxcDto,
  ) {
    const empresaId = req.headers['x-empresa-id'] || req.user?.empresa_activa_id;
    return await this.cxcService.cruzarAnticipoConCxc(empresaId, id, dto, req.user);
  }

  @Post('anticipos/:id/anular')
  async anularAnticipo(
    @Request() req: any,
    @Param('id') id: string,
    @Body('motivo') motivo: string,
  ) {
    const empresaId = req.headers['x-empresa-id'] || req.user?.empresa_activa_id;
    return await this.cxcService.anularAnticipoCliente(empresaId, id, motivo || 'Anulación solicitada por usuario', req.user);
  }

  @Delete('recaudos/:id')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER)
  async anularRecaudo(
    @Request() req: any,
    @Param('id') id: string,
    @Body('motivo') motivo: string,
  ) {
    const empresaId = req.headers['x-empresa-id'] || req.user?.empresa_activa_id;
    await this.cxcService.anularRecaudo(empresaId, id, motivo || 'Anulación por usuario', req.user);
    return { success: true, message: 'Recaudo anulado exitosamente.' };
  }

  @Get('reportes/estado-cuenta/:clienteId')
  async obtenerEstadoCuenta(@Request() req: any, @Param('clienteId') clienteId: string) {
    const empresaId = req.headers['x-empresa-id'] || req.user?.empresa_activa_id;
    return await this.cxcService.obtenerEstadoCuentaCliente(empresaId, clienteId);
  }

  @Get('reportes/extracto/:clienteId')
  async obtenerExtracto(@Request() req: any, @Param('clienteId') clienteId: string) {
    const empresaId = req.headers['x-empresa-id'] || req.user?.empresa_activa_id;
    return await this.cxcService.obtenerExtractoCliente(empresaId, clienteId);
  }

  @Get('reportes/matriz-edades')
  async obtenerMatrizEdades(@Request() req: any) {
    const empresaId = req.headers['x-empresa-id'] || req.user?.empresa_activa_id;
    return await this.cxcService.obtenerMatrizEdadesCartera(empresaId);
  }
}
