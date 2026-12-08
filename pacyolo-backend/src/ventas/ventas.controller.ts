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
import { VentasService } from './ventas.service.js';
import { CreateFacturaVentaDto, CreateNotaCreditoDto, UpsertPosCuentaEsperaDto } from './dto/ventas.dto.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { RolUsuario } from '../usuarios/enums/rol-usuario.enum.js';

@Controller('ventas')
@UseGuards(JwtAuthGuard, RolesGuard)
export class VentasController {
  constructor(private readonly ventasService: VentasService) {}

  @Get('notas-credito')
  async listarNotasCredito(@Request() req: any, @Query('search') search?: string) {
    const empresaId = req.headers['x-empresa-id'] || req.user?.empresa_activa_id;
    return await this.ventasService.listarNotasCredito(empresaId, search);
  }

  @Get('notas-credito/:id')
  async obtenerNotaCreditoPorId(@Request() req: any, @Param('id') id: string) {
    const empresaId = req.headers['x-empresa-id'] || req.user?.empresa_activa_id;
    return await this.ventasService.obtenerNotaCreditoPorId(empresaId, id);
  }

  @Post('notas-credito')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER, RolUsuario.AUXILIAR_CONTABLE, RolUsuario.VENDEDOR)
  async emitirNotaCredito(@Request() req: any, @Body() dto: CreateNotaCreditoDto) {
    const empresaId = req.headers['x-empresa-id'] || req.user?.empresa_activa_id;
    return await this.ventasService.emitirNotaCredito(empresaId, dto, req.user);
  }

  @Get('reportes/resumen')
  async obtenerReporteComercial(
    @Request() req: any,
    @Query('fecha_inicio') fechaInicio?: string,
    @Query('fecha_fin') fechaFin?: string,
  ) {
    const empresaId = req.headers['x-empresa-id'] || req.user?.empresa_activa_id;
    return await this.ventasService.obtenerReporteComercial(empresaId, fechaInicio, fechaFin);
  }

  @Get('cuentas-espera')
  async listarCuentasEspera(@Request() req: any) {
    const empresaId = req.headers['x-empresa-id'] || req.user?.empresa_activa_id;
    return await this.ventasService.listarCuentasEspera(empresaId);
  }

  @Post('cuentas-espera')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER, RolUsuario.AUXILIAR_CONTABLE, RolUsuario.CAJERO_POS, RolUsuario.VENDEDOR)
  async guardarCuentaEspera(@Request() req: any, @Body() dto: UpsertPosCuentaEsperaDto) {
    const empresaId = req.headers['x-empresa-id'] || req.user?.empresa_activa_id;
    return await this.ventasService.guardarCuentaEspera(empresaId, dto, req.user);
  }

  @Delete('cuentas-espera/:id')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER, RolUsuario.AUXILIAR_CONTABLE, RolUsuario.CAJERO_POS, RolUsuario.VENDEDOR)
  async cancelarCuentaEspera(@Request() req: any, @Param('id') id: string) {
    const empresaId = req.headers['x-empresa-id'] || req.user?.empresa_activa_id;
    return await this.ventasService.cancelarCuentaEspera(empresaId, id, req.user);
  }

  @Get('clientes/:clienteId/resumen-fiado')
  async obtenerResumenFiado(@Request() req: any, @Param('clienteId') clienteId: string) {
    const empresaId = req.headers['x-empresa-id'] || req.user?.empresa_activa_id;
    return await this.ventasService.obtenerResumenFiadoCliente(empresaId, clienteId);
  }

  @Get()
  async listar(@Request() req: any, @Query('search') search?: string) {
    const empresaId = req.headers['x-empresa-id'] || req.user?.empresa_activa_id;
    return await this.ventasService.listarFacturas(empresaId, search);
  }

  @Get(':id')
  async obtenerPorId(@Request() req: any, @Param('id') id: string) {
    const empresaId = req.headers['x-empresa-id'] || req.user?.empresa_activa_id;
    return await this.ventasService.obtenerFacturaPorId(empresaId, id);
  }

  @Post()
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER, RolUsuario.AUXILIAR_CONTABLE, RolUsuario.CAJERO_POS, RolUsuario.VENDEDOR)
  async emitir(@Request() req: any, @Body() dto: CreateFacturaVentaDto) {
    const empresaId = req.headers['x-empresa-id'] || req.user?.empresa_activa_id;
    return await this.ventasService.emitirFactura(empresaId, dto, req.user);
  }

  @Post(':id/anular')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER)
  async anular(
    @Request() req: any,
    @Param('id') id: string,
    @Body('motivo') motivo: string,
  ) {
    const empresaId = req.headers['x-empresa-id'] || req.user?.empresa_activa_id;
    return await this.ventasService.anularFactura(empresaId, id, motivo || 'Anulación por usuario', req.user);
  }
}
