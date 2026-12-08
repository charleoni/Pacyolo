import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  ParseUUIDPipe,
  UseGuards,
  Request,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiParam, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { RolUsuario } from '../usuarios/enums/rol-usuario.enum.js';
import { CxpService } from './cxp.service.js';
import { CausarFacturaCxpDto } from './dto/causar-factura-cxp.dto.js';
import { FilterCxpDto } from './dto/filter-cxp.dto.js';
import { RegistrarPagoCxpDto } from './dto/registrar-pago-cxp.dto.js';
import { CrearNotaCreditoCxpDto } from './dto/crear-nota-credito-cxp.dto.js';
import { AnularCxpDto } from './dto/anular-cxp.dto.js';
import { CuentaPorPagar } from './entities/cuenta-por-pagar.entity.js';
import { PagoCxp } from './entities/pago-cxp.entity.js';
import { NotaCreditoCxp } from './entities/nota-credito-cxp.entity.js';

@ApiTags('Cuentas por Pagar (CxP)')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('cxp')
export class CxpController {
  constructor(private readonly cxpService: CxpService) {}

  @Post('causar')
  @ApiOperation({
    summary: 'Causar factura de compra/gasto de un proveedor',
    description: 'Recibe subtotal y concepto operativo, liquida IVA y retenciones en la fuente, genera el asiento contable balanceado (CAU) y registra la cuenta por pagar.',
  })
  @ApiResponse({ status: 201, description: 'Factura causada exitosamente.', type: CuentaPorPagar })
  @ApiResponse({ status: 400, description: 'Datos inválidos o descuadre.' })
  @ApiResponse({ status: 404, description: 'Empresa, proveedor o concepto no encontrado.' })
  causar(@Body() causarDto: CausarFacturaCxpDto): Promise<CuentaPorPagar> {
    return this.cxpService.causarFactura(causarDto);
  }

  @Get()
  @ApiOperation({
    summary: 'Listar cuentas por pagar de una empresa',
    description: 'Permite consultar las facturas de proveedores filtrando por estado, proveedor y solo vencidas.',
  })
  @ApiResponse({ status: 200, description: 'Listado de cuentas por pagar.', type: [CuentaPorPagar] })
  findAll(@Query() filterDto: FilterCxpDto): Promise<CuentaPorPagar[]> {
    return this.cxpService.findAll(filterDto);
  }

  @Get('notas-credito')
  @ApiOperation({ summary: 'Listar todas las notas crédito CxP de una empresa' })
  listarNotasCreditoEmpresa(@Query('empresa_id', ParseUUIDPipe) empresa_id: string): Promise<NotaCreditoCxp[]> {
    return this.cxpService.listarNotasCreditoEmpresa(empresa_id);
  }

  @Get('cartera/:empresa_id')
  @ApiOperation({
    summary: 'Obtener resumen ejecutivo de cartera de proveedores',
    description: 'Calcula el total de deuda a proveedores, desglose por vencer vs vencida y conteo de facturas abiertas.',
  })
  @ApiParam({ name: 'empresa_id', description: 'UUID de la empresa' })
  @ApiResponse({ status: 200, description: 'Resumen consolidado de cartera.' })
  obtenerCartera(@Param('empresa_id', ParseUUIDPipe) empresa_id: string) {
    return this.cxpService.obtenerResumenCartera(empresa_id);
  }

  // ==========================================
  // REPORTES ANALÍTICOS DE CXP & PROVEEDORES
  // ==========================================

  @Get('reportes/edades-cartera')
  @ApiOperation({ summary: 'Matriz de análisis de cartera de proveedores por edades de vencimiento' })
  obtenerEdadesCartera(@Query('empresa_id') empresa_id: string) {
    return this.cxpService.obtenerAnalisisEdadesCartera(empresa_id);
  }

  @Get('reportes/estado-cuenta/:proveedor_id')
  @ApiOperation({ summary: 'Estado de cuenta consolidado y facturas abiertas por proveedor' })
  obtenerEstadoCuenta(
    @Param('proveedor_id', ParseUUIDPipe) proveedor_id: string,
    @Query('empresa_id') empresa_id: string,
  ) {
    return this.cxpService.obtenerEstadoCuentaProveedor(empresa_id, proveedor_id);
  }

  @Get('reportes/extracto/:proveedor_id')
  @ApiOperation({ summary: 'Extracto cronológico de compras vs pagos por proveedor' })
  obtenerExtracto(
    @Param('proveedor_id', ParseUUIDPipe) proveedor_id: string,
    @Query('empresa_id') empresa_id: string,
    @Query('desde') desde?: string,
    @Query('hasta') hasta?: string,
  ) {
    return this.cxpService.obtenerExtractoProveedor(empresa_id, proveedor_id, desde, hasta);
  }

  @Post('pagar')
  @ApiOperation({
    summary: 'Registrar pago o abono a una factura (Comprobante de Egreso EGR)',
    description: 'Abona o liquida en su totalidad una factura pendiente, generando automáticamente el comprobante de egreso (EGR), cruzando la cuenta por pagar con banco/caja y actualizando el saldo.',
  })
  @ApiResponse({ status: 201, description: 'Pago registrado exitosamente.', type: PagoCxp })
  @ApiResponse({ status: 400, description: 'Monto excede el saldo o cuenta de banco no auxiliar.' })
  @ApiResponse({ status: 404, description: 'Cuenta por pagar no encontrada.' })
  pagar(@Body() pagarDto: RegistrarPagoCxpDto): Promise<PagoCxp> {
    return this.cxpService.registrarPago(pagarDto);
  }

  @Get(':id/pagos')
  @ApiOperation({ summary: 'Listar historial de pagos y egresos de una cuenta por pagar' })
  @ApiParam({ name: 'id', description: 'UUID de la cuenta por pagar' })
  @ApiResponse({ status: 200, description: 'Historial de pagos.', type: [PagoCxp] })
  listarPagos(@Param('id', ParseUUIDPipe) id: string): Promise<PagoCxp[]> {
    return this.cxpService.listarPagos(id);
  }

  @Post('pagos/:id/anular')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER)
  @ApiOperation({
    summary: 'Anular un pago de CxP formalmente',
    description: 'Revierte el saldo y estado de la cuenta por pagar, anula el comprobante de egreso contable (EGR), marca el pago como ANULADO y registra la pista de auditoría inmutable.',
  })
  @ApiParam({ name: 'id', description: 'UUID del pago a anular' })
  @ApiResponse({ status: 200, description: 'Pago anulado exitosamente.' })
  anularPago(
    @Param('id', ParseUUIDPipe) id: string,
    @Body('motivo') motivo?: string,
    @Body('usuario_id') usuarioId?: string,
    @Body('usuario_email') usuarioEmail?: string,
  ): Promise<PagoCxp> {
    return this.cxpService.anularPago(id, motivo || 'Anulación de pago solicitada por el usuario', usuarioId, usuarioEmail);
  }

  @Post('notas-credito')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER)
  @ApiOperation({
    summary: 'Emitir Nota Crédito de Proveedor aplicada a una CxP',
    description: 'Reduce saldo de CxP, genera asiento AJU reversando proporcionalmente IVA y retenciones, y registra auditoría.',
  })
  crearNotaCredito(@Request() req: any, @Body() dto: CrearNotaCreditoCxpDto): Promise<NotaCreditoCxp> {
    return this.cxpService.crearNotaCredito(dto, req.user);
  }

  @Get(':id/notas-credito')
  @ApiOperation({ summary: 'Listar notas crédito aplicadas a una factura CxP' })
  listarNotasCredito(@Param('id', ParseUUIDPipe) id: string): Promise<NotaCreditoCxp[]> {
    return this.cxpService.listarNotasCredito(id);
  }

  @Post(':id/anular')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER)
  @ApiOperation({
    summary: 'Anular causación de factura CxP (Pilar 5 LIFO)',
    description: 'Bloquea si tiene pagos o notas crédito aplicadas; reversa el comprobante CAU y marca ANULADA.',
  })
  anularCausacion(
    @Request() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AnularCxpDto,
  ): Promise<CuentaPorPagar> {
    return this.cxpService.anularCausacion(id, dto.motivo, req.user?.id || req.user?.sub, req.user?.email);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Consultar detalle de una cuenta por pagar' })
  @ApiParam({ name: 'id', description: 'UUID de la cuenta por pagar' })
  @ApiResponse({ status: 200, description: 'Detalle de la cuenta por pagar.', type: CuentaPorPagar })
  @ApiResponse({ status: 404, description: 'Cuenta por pagar no encontrada.' })
  findOne(@Param('id', ParseUUIDPipe) id: string): Promise<CuentaPorPagar> {
    return this.cxpService.findOne(id);
  }
}

