import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  Query,
  Headers,
  Request,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiHeader } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { RolUsuario } from '../usuarios/enums/rol-usuario.enum.js';
import { ComprasService } from './compras.service.js';
import {
  CreateOrdenCompraDto,
  UpdateEstadoOrdenCompraDto,
  CausarOrdenCompraDto,
  CreateGastoExpressDto,
} from './dto/compras.dto.js';

@ApiTags('Compras')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('compras')
export class ComprasController {
  constructor(private readonly comprasService: ComprasService) {}

  @Get('ordenes')
  @ApiOperation({ summary: 'Listar órdenes de compra' })
  @ApiHeader({ name: 'x-empresa-id', required: false })
  async listarOrdenes(
    @Headers('x-empresa-id') empresaId?: string,
    @Query('estado') estado?: string,
  ) {
    return await this.comprasService.listarOrdenes(empresaId, estado);
  }

  @Get('ordenes/:id')
  @ApiOperation({ summary: 'Obtener detalle de una orden de compra' })
  async obtenerOrden(@Param('id') id: string) {
    return await this.comprasService.obtenerOrden(id);
  }

  @Get('ordenes/:id/three-way-match')
  @ApiOperation({ summary: 'Cruce 3 vías (Three-Way Match): Orden de Compra vs Entradas Almacén vs Factura CxP' })
  async threeWayMatch(@Param('id') id: string) {
    return await this.comprasService.obtenerThreeWayMatch(id);
  }

  @Post('ordenes')
  @ApiOperation({ summary: 'Crear nueva orden de compra a proveedor' })
  @ApiHeader({ name: 'x-empresa-id', required: false })
  async crearOrden(
    @Request() req: any,
    @Body() dto: CreateOrdenCompraDto,
    @Headers('x-empresa-id') empresaId?: string,
  ) {
    return await this.comprasService.crearOrden(
      {
        ...dto,
        empresa_id: dto.empresa_id || empresaId,
      },
      req.user,
    );
  }

  @Post('ordenes/:id/aprobar')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER)
  @ApiOperation({ summary: 'Aprobar orden de compra validando reglas de montos y segregación de funciones (SoD)' })
  async aprobarOrden(@Request() req: any, @Param('id') id: string) {
    return await this.comprasService.aprobarOrden(id, req.user);
  }

  @Patch('ordenes/:id/estado')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER)
  @ApiOperation({ summary: 'Actualizar estado de la orden de compra' })
  async cambiarEstado(
    @Param('id') id: string,
    @Body() dto: UpdateEstadoOrdenCompraDto,
  ) {
    return await this.comprasService.cambiarEstado(id, dto.estado);
  }

  @Post('ordenes/:id/causar')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER, RolUsuario.AUXILIAR_CONTABLE)
  @ApiOperation({ summary: 'Causar formalmente la orden en CxP y generar asiento contable NIIF (CAU)' })
  async causarOrden(
    @Param('id') id: string,
    @Body() dto: CausarOrdenCompraDto,
  ) {
    return await this.comprasService.causarOrden(id, dto);
  }

  @Get('gasto-express')
  @ApiOperation({ summary: 'Listar compras y gastos express de mostrador' })
  @ApiHeader({ name: 'x-empresa-id', required: false })
  async listarGastosExpress(@Request() req: any, @Headers('x-empresa-id') empresaId?: string) {
    const emp = empresaId || req.user?.empresa_activa_id;
    return await this.comprasService.listarGastosExpress(emp);
  }

  @Post('gasto-express')
  @Roles(
    RolUsuario.SUPER_ADMIN,
    RolUsuario.ADMIN_EMPRESA,
    RolUsuario.CONTADOR_LIDER,
    RolUsuario.AUXILIAR_CONTABLE,
    RolUsuario.CAJERO_POS,
    RolUsuario.ALMACENISTA,
  )
  @ApiOperation({ summary: 'Registrar compra o gasto express de mostrador con pago inmediato y EGR contable' })
  @ApiHeader({ name: 'x-empresa-id', required: false })
  async registrarGastoExpress(
    @Request() req: any,
    @Body() dto: CreateGastoExpressDto,
    @Headers('x-empresa-id') empresaId?: string,
  ) {
    const emp = dto.empresa_id || empresaId || req.user?.empresa_activa_id;
    return await this.comprasService.registrarGastoExpress(emp, dto, req.user);
  }
}
