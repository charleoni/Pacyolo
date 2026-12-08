import {
  Controller,
  Get,
  Post,
  Patch,
  Put,
  Delete,
  Body,
  Param,
  Query,
  Headers,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiHeader } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { RolUsuario } from '../usuarios/enums/rol-usuario.enum.js';
import { InventariosService } from './inventarios.service.js';
import {
  CreateArticuloDto,
  UpdateArticuloDto,
  CreateEntradaAlmacenDto,
  CreateNotaAjusteDto,
  CreateTrasladoDto,
  CreateLoteArticuloDto,
  CreatePresentacionDto,
  UpdatePresentacionDto,
  SetComboComponentesDto,
  RegistrarConteoFisicoDto,
  CreateListaPrecioDto,
  UpdateListaPrecioDto,
  SetListaPrecioItemsDto,
} from './dto/inventarios.dto.js';

@ApiTags('Inventarios')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('inventarios')
export class InventariosController {
  constructor(private readonly inventariosService: InventariosService) {}

  // ==========================================
  // ARTÍCULOS
  // ==========================================

  @Get('articulos')
  @ApiOperation({ summary: 'Listar catálogo de artículos y servicios' })
  @ApiHeader({ name: 'x-empresa-id', required: false })
  async listarArticulos(
    @Headers('x-empresa-id') empresaId?: string,
    @Query('tipo') tipo?: string,
    @Query('busqueda') busqueda?: string,
  ) {
    return await this.inventariosService.listarArticulos(empresaId, { tipo, busqueda });
  }

  @Get('articulos/:id')
  @ApiOperation({ summary: 'Obtener detalle de un artículo' })
  async obtenerArticulo(@Param('id') id: string) {
    return await this.inventariosService.obtenerArticulo(id);
  }

  @Post('articulos')
  @ApiOperation({ summary: 'Crear nuevo artículo o servicio (NIC 2)' })
  @ApiHeader({ name: 'x-empresa-id', required: false })
  async crearArticulo(
    @Body() dto: CreateArticuloDto,
    @Headers('x-empresa-id') empresaId?: string,
  ) {
    return await this.inventariosService.crearArticulo({
      ...dto,
      empresa_id: dto.empresa_id || empresaId,
    });
  }

  @Patch('articulos/:id')
  @ApiOperation({ summary: 'Actualizar datos de un artículo' })
  async actualizarArticulo(@Param('id') id: string, @Body() dto: UpdateArticuloDto) {
    return await this.inventariosService.actualizarArticulo(id, dto);
  }

  @Patch('articulos/:id/estado')
  @ApiOperation({ summary: 'Activar o inactivar un artículo' })
  async cambiarEstadoArticulo(
    @Param('id') id: string,
    @Body('activo') activo: boolean,
  ) {
    return await this.inventariosService.cambiarEstadoArticulo(id, activo);
  }

  // ==========================================
  // ENTRADAS DE ALMACÉN & KARDEX
  // ==========================================

  @Get('entradas')
  @ApiOperation({ summary: 'Listar historial de entradas de almacén' })
  @ApiHeader({ name: 'x-empresa-id', required: false })
  async listarEntradas(@Headers('x-empresa-id') empresaId?: string) {
    return await this.inventariosService.listarEntradasAlmacen(empresaId);
  }

  @Post('entradas')
  @ApiOperation({ summary: 'Registrar recepción física de mercancía (Entrada de Almacén)' })
  @ApiHeader({ name: 'x-empresa-id', required: false })
  async registrarEntrada(
    @Body() dto: CreateEntradaAlmacenDto,
    @Headers('x-empresa-id') empresaId?: string,
  ) {
    return await this.inventariosService.registrarEntradaAlmacen({
      ...dto,
      empresa_id: dto.empresa_id || empresaId,
    });
  }

  // ==========================================
  // NOTAS DE AJUSTE
  // ==========================================

  @Get('ajustes')
  @ApiOperation({ summary: 'Listar historial de notas de ajuste de inventario' })
  @ApiHeader({ name: 'x-empresa-id', required: false })
  async listarAjustes(@Headers('x-empresa-id') empresaId?: string) {
    return await this.inventariosService.listarNotasAjuste(empresaId);
  }

  @Post('ajustes')
  @ApiOperation({ summary: 'Registrar nota de ajuste (sobrante, faltante, merma, cierre)' })
  @ApiHeader({ name: 'x-empresa-id', required: false })
  async registrarAjuste(
    @Body() dto: CreateNotaAjusteDto,
    @Headers('x-empresa-id') empresaId?: string,
    @Req() req?: any,
  ) {
    const usuarioId = req?.user?.sub || req?.user?.id || dto.usuario_id;
    const creadoPor = req?.user?.email || dto.creado_por;
    return await this.inventariosService.registrarNotaAjuste({
      ...dto,
      empresa_id: dto.empresa_id || empresaId,
      usuario_id: usuarioId,
      creado_por: creadoPor,
    });
  }

  @Post('ajustes/:id/anular')
  @ApiOperation({ summary: 'Anular formalmente una nota de ajuste (revierte Kardex, stock y asiento contable)' })
  async anularAjuste(
    @Param('id') id: string,
    @Body('motivo') motivo?: string,
    @Req() req?: any,
  ) {
    const usuarioId = req?.user?.sub || req?.user?.id;
    return await this.inventariosService.anularNotaAjuste(
      id,
      motivo || 'Anulación formal de nota de ajuste por usuario',
      usuarioId,
    );
  }

  // ==========================================
  // KARDEX & EXISTENCIAS
  // ==========================================

  @Get('kardex')
  @ApiOperation({ summary: 'Consultar movimientos de Kardex continuo NIIF' })
  @ApiHeader({ name: 'x-empresa-id', required: false })
  async consultarKardex(
    @Headers('x-empresa-id') empresaId?: string,
    @Query('articulo_id') articuloId?: string,
    @Query('bodega_id') bodegaId?: string,
    @Query('desde') desde?: string,
    @Query('hasta') hasta?: string,
  ) {
    return await this.inventariosService.consultarKardex({
      empresaId,
      articuloId,
      bodegaId,
      fechaDesde: desde,
      fechaHasta: hasta,
    });
  }

  @Get('existencias')
  @ApiOperation({ summary: 'Consultar stock y saldos valorados por bodega' })
  @ApiHeader({ name: 'x-empresa-id', required: false })
  async consultarExistencias(
    @Headers('x-empresa-id') empresaId?: string,
    @Query('bodega_id') bodegaId?: string,
  ) {
    return await this.inventariosService.consultarExistenciasBodega(empresaId, bodegaId);
  }

  // ==========================================
  // TRASLADOS ENTRE BODEGAS
  // ==========================================

  @Get('traslados')
  @ApiOperation({ summary: 'Listar historial de traslados entre bodegas' })
  @ApiHeader({ name: 'x-empresa-id', required: false })
  async listarTraslados(@Headers('x-empresa-id') empresaId?: string) {
    return await this.inventariosService.listarTraslados(empresaId);
  }

  @Post('traslados')
  @ApiOperation({ summary: 'Registrar traslado de mercancía entre bodegas' })
  @ApiHeader({ name: 'x-empresa-id', required: false })
  async registrarTraslado(
    @Body() dto: CreateTrasladoDto,
    @Headers('x-empresa-id') empresaId?: string,
  ) {
    return await this.inventariosService.registrarTrasladoBodegas({
      ...dto,
      empresa_id: dto.empresa_id || empresaId,
    });
  }

  // ==========================================
  // SPRINT 21: LOTES FEFO, CONTEO FÍSICO, PRESENTACIONES & COMBOS
  // ==========================================

  @Get('pos-catalogo')
  @ApiOperation({ summary: 'Catálogo enriquecido para POS (artículos activos, presentaciones y combos)' })
  @ApiHeader({ name: 'x-empresa-id', required: false })
  async obtenerCatalogoPos(@Headers('x-empresa-id') empresaId?: string, @Req() req?: any) {
    const emp = empresaId || req?.user?.empresa_activa_id;
    return await this.inventariosService.obtenerCatalogoPos(emp);
  }

  @Get('lotes')
  @ApiOperation({ summary: 'Listar lotes y fechas de vencimiento (orden FEFO)' })
  async listarLotes(
    @Headers('x-empresa-id') empresaId?: string,
    @Query('articulo_id') articuloId?: string,
    @Query('bodega_id') bodegaId?: string,
    @Query('solo_con_saldo') soloConSaldo?: string,
    @Req() req?: any,
  ) {
    const emp = empresaId || req?.user?.empresa_activa_id;
    return await this.inventariosService.listarLotes(emp, {
      articuloId,
      bodegaId,
      soloConSaldo: soloConSaldo === 'true',
    });
  }

  @Get('lotes/alertas-vencimiento')
  @ApiOperation({ summary: 'Alertas FEFO de lotes vencidos o próximos a vencer' })
  async alertasVencimientoFEFO(
    @Headers('x-empresa-id') empresaId?: string,
    @Query('dias') dias?: string,
    @Req() req?: any,
  ) {
    const emp = empresaId || req?.user?.empresa_activa_id;
    return await this.inventariosService.consultarAlertasVencimientoFEFO(emp, dias ? Number(dias) : 30);
  }

  @Post('lotes')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER, RolUsuario.AUXILIAR_CONTABLE, RolUsuario.ALMACENISTA)
  @ApiOperation({ summary: 'Registrar lote FEFO para existencias disponibles en bodega' })
  async crearLote(
    @Body() dto: CreateLoteArticuloDto,
    @Headers('x-empresa-id') empresaId?: string,
    @Req() req?: any,
  ) {
    const emp = dto.empresa_id || empresaId || req?.user?.empresa_activa_id;
    return await this.inventariosService.crearLote(emp, dto);
  }

  @Post('conteo-fisico')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER, RolUsuario.AUXILIAR_CONTABLE, RolUsuario.ALMACENISTA)
  @ApiOperation({ summary: 'Registrar conteo físico rápido y generar ajustes automáticos contabilizados' })
  async conteoFisico(
    @Body() dto: RegistrarConteoFisicoDto,
    @Headers('x-empresa-id') empresaId?: string,
    @Req() req?: any,
  ) {
    const emp = dto.empresa_id || empresaId || req?.user?.empresa_activa_id;
    return await this.inventariosService.registrarConteoFisico(emp, dto, req?.user);
  }

  @Get('presentaciones')
  @ApiOperation({ summary: 'Listar presentaciones / unidades de venta por artículo' })
  async listarPresentaciones(
    @Headers('x-empresa-id') empresaId?: string,
    @Query('articulo_id') articuloId?: string,
    @Req() req?: any,
  ) {
    const emp = empresaId || req?.user?.empresa_activa_id;
    return await this.inventariosService.listarPresentaciones(emp, articuloId);
  }

  @Post('presentaciones')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER, RolUsuario.AUXILIAR_CONTABLE, RolUsuario.ALMACENISTA)
  @ApiOperation({ summary: 'Crear presentación multi-empaque/fracción para un artículo' })
  async crearPresentacion(
    @Body() dto: CreatePresentacionDto,
    @Headers('x-empresa-id') empresaId?: string,
    @Req() req?: any,
  ) {
    const emp = dto.empresa_id || empresaId || req?.user?.empresa_activa_id;
    return await this.inventariosService.crearPresentacion(emp, dto);
  }

  @Patch('presentaciones/:id')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER, RolUsuario.AUXILIAR_CONTABLE, RolUsuario.ALMACENISTA)
  @ApiOperation({ summary: 'Actualizar presentación de artículo' })
  async actualizarPresentacion(
    @Param('id') id: string,
    @Body() dto: UpdatePresentacionDto,
    @Headers('x-empresa-id') empresaId?: string,
    @Req() req?: any,
  ) {
    const emp = empresaId || req?.user?.empresa_activa_id;
    return await this.inventariosService.actualizarPresentacion(emp, id, dto);
  }

  @Delete('presentaciones/:id')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER)
  @ApiOperation({ summary: 'Eliminar presentación de artículo (protegida por en_uso)' })
  async eliminarPresentacion(
    @Param('id') id: string,
    @Headers('x-empresa-id') empresaId?: string,
    @Req() req?: any,
  ) {
    const emp = empresaId || req?.user?.empresa_activa_id;
    return await this.inventariosService.eliminarPresentacion(emp, id);
  }

  @Get('combos/:articuloId')
  @ApiOperation({ summary: 'Consultar componentes/receta de un artículo combo' })
  async obtenerComponentesCombo(
    @Param('articuloId') articuloId: string,
    @Headers('x-empresa-id') empresaId?: string,
    @Req() req?: any,
  ) {
    const emp = empresaId || req?.user?.empresa_activa_id;
    return await this.inventariosService.obtenerComponentesCombo(emp, articuloId);
  }

  @Put('combos/:articuloId')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER, RolUsuario.AUXILIAR_CONTABLE, RolUsuario.ALMACENISTA)
  @ApiOperation({ summary: 'Configurar componentes/receta de un artículo combo' })
  async guardarComponentesCombo(
    @Param('articuloId') articuloId: string,
    @Body() dto: SetComboComponentesDto,
    @Headers('x-empresa-id') empresaId?: string,
    @Req() req?: any,
  ) {
    const emp = dto.empresa_id || empresaId || req?.user?.empresa_activa_id;
    return await this.inventariosService.guardarComponentesCombo(emp, articuloId, dto);
  }

  // ==========================================
  // SPRINT 22: LISTAS DE PRECIOS POR CANAL / VOLUMEN
  // ==========================================

  @Get('listas-precios')
  @ApiOperation({ summary: 'Listar listas de precios por canal/volumen con conteo en_uso' })
  async listarListasPrecios(@Headers('x-empresa-id') empresaId?: string, @Req() req?: any) {
    const emp = empresaId || req?.user?.empresa_activa_id;
    return await this.inventariosService.listarListasPrecios(emp);
  }

  @Post('listas-precios')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER)
  @ApiOperation({ summary: 'Crear lista de precios' })
  async crearListaPrecio(
    @Body() dto: CreateListaPrecioDto,
    @Headers('x-empresa-id') empresaId?: string,
    @Req() req?: any,
  ) {
    const emp = dto.empresa_id || empresaId || req?.user?.empresa_activa_id;
    return await this.inventariosService.crearListaPrecio(emp, dto);
  }

  @Patch('listas-precios/:id')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER)
  @ApiOperation({ summary: 'Actualizar lista de precios' })
  async actualizarListaPrecio(
    @Param('id') id: string,
    @Body() dto: UpdateListaPrecioDto,
    @Headers('x-empresa-id') empresaId?: string,
    @Req() req?: any,
  ) {
    const emp = empresaId || req?.user?.empresa_activa_id;
    return await this.inventariosService.actualizarListaPrecio(emp, id, dto);
  }

  @Delete('listas-precios/:id')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER)
  @ApiOperation({ summary: 'Eliminar lista de precios (protegida por en_uso)' })
  async eliminarListaPrecio(
    @Param('id') id: string,
    @Headers('x-empresa-id') empresaId?: string,
    @Req() req?: any,
  ) {
    const emp = empresaId || req?.user?.empresa_activa_id;
    return await this.inventariosService.eliminarListaPrecio(emp, id);
  }

  @Put('listas-precios/:id/items')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER, RolUsuario.AUXILIAR_CONTABLE)
  @ApiOperation({ summary: 'Definir precios por artículo y volumen en la lista' })
  async guardarItemsListaPrecio(
    @Param('id') id: string,
    @Body() dto: SetListaPrecioItemsDto,
    @Headers('x-empresa-id') empresaId?: string,
    @Req() req?: any,
  ) {
    const emp = empresaId || req?.user?.empresa_activa_id;
    return await this.inventariosService.guardarItemsListaPrecio(emp, id, dto);
  }

  @Get('listas-precios/:id/cotizar')
  @ApiOperation({ summary: 'Cotizar precio de artículo según lista y cantidad/volumen' })
  async cotizarPrecioLista(
    @Param('id') id: string,
    @Query('articulo_id') articuloId: string,
    @Query('cantidad') cantidad?: string,
    @Headers('x-empresa-id') empresaId?: string,
    @Req() req?: any,
  ) {
    const emp = empresaId || req?.user?.empresa_activa_id;
    return await this.inventariosService.cotizarPrecioLista(emp, id, articuloId, cantidad ? Number(cantidad) : 1);
  }
}
