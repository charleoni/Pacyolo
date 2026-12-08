import {
  Controller,
  Get,
  Post,
  Put,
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
import { DeclaracionesService } from './declaraciones.service.js';
import { ExogenaCertificadosService } from './exogena-certificados.service.js';
import { PreAuditoriaTributariaService } from './pre-auditoria-tributaria.service.js';
import {
  UpsertMapeoExogenaDto,
  LiquidarIva300Dto,
  LiquidarRetefuente350Dto,
  LiquidarIcaDto,
  LiquidarRenta110Dto,
  PagarDeclaracionDto,
  AnularDeclaracionDto,
  UpsertTarifaRstDto,
  LiquidarRst2593Dto,
  EnviarCertificadosMasivoDto,
} from './dto/tributario.dto.js';

@ApiTags('Módulo Tributario, Impuestos & Información Exógena DIAN')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Roles(
  RolUsuario.SUPER_ADMIN,
  RolUsuario.ADMIN_EMPRESA,
  RolUsuario.CONTADOR_LIDER,
  RolUsuario.AUDITOR_CONSULTA,
)
@Controller('tributario')
export class TributarioController {
  constructor(
    private readonly declaracionesService: DeclaracionesService,
    private readonly exogenaService: ExogenaCertificadosService,
    private readonly preAuditoriaService: PreAuditoriaTributariaService,
  ) {}

  private resolverEmpresaId(req: any, empresaIdQuery?: string): string {
    const empresaId = empresaIdQuery || req.headers['x-empresa-id'] || req.user?.empresa_activa_id;
    if (!empresaId) throw new BadRequestException('Debe especificar empresa_id.');
    return empresaId;
  }

  @Get('pre-auditoria')
  @ApiOperation({ summary: 'Auditoría Pre-Tributaria: líneas sin tercero/base, terceros incompletos y cuentas sin mapeo DIAN' })
  async preAuditoria(
    @Request() req: any,
    @Query('empresa_id') empresaIdQuery?: string,
    @Query('anio') anioQuery?: string,
  ) {
    const empresaId = this.resolverEmpresaId(req, empresaIdQuery);
    const anio = anioQuery ? Number(anioQuery) : new Date().getFullYear();
    return await this.preAuditoriaService.ejecutarPreAuditoria(empresaId, anio);
  }

  @Get('declaraciones')
  @ApiOperation({ summary: 'Listar declaraciones tributarias generadas' })
  async listarDeclaraciones(@Request() req: any, @Query('empresa_id') empresaIdQuery?: string) {
    return await this.declaracionesService.listarDeclaraciones(
      this.resolverEmpresaId(req, empresaIdQuery),
    );
  }

  @Post('declaraciones/iva-300')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER)
  @ApiOperation({ summary: 'Liquidar Formulario 300 (IVA) con cruce contable opcional de 2408' })
  async liquidarIva300(@Request() req: any, @Body() dto: LiquidarIva300Dto) {
    return await this.declaracionesService.liquidarIva300(dto, req.user);
  }

  @Post('declaraciones/retefuente-350')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER)
  @ApiOperation({ summary: 'Liquidar Formulario 350 (Retefuente + Autorretención Decreto 2201)' })
  async liquidarRetefuente350(@Request() req: any, @Body() dto: LiquidarRetefuente350Dto) {
    return await this.declaracionesService.liquidarRetefuente350(dto, req.user);
  }

  @Post('declaraciones/ica')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER)
  @ApiOperation({ summary: 'Liquidar declaración territorial de ICA o ReteICA por municipio DANE' })
  async liquidarIca(@Request() req: any, @Body() dto: LiquidarIcaDto) {
    return await this.declaracionesService.liquidarIcaOReteIca(dto, req.user);
  }

  @Post('declaraciones/renta-110')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER)
  @ApiOperation({ summary: 'Calcular Provisión Renta F110 & Tasa Mínima de Tributación (TTD 15%)' })
  async liquidarRenta110(@Request() req: any, @Body() dto: LiquidarRenta110Dto) {
    return await this.declaracionesService.liquidarProvisionRenta110(dto, req.user);
  }

  @Post('declaraciones/:id/pagar')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER)
  @ApiOperation({ summary: 'Registrar pago de declaración tributaria con Comprobante de Egreso (EGR)' })
  async pagarDeclaracion(
    @Request() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PagarDeclaracionDto,
  ) {
    return await this.declaracionesService.pagarDeclaracion(id, dto, req.user);
  }

  @Post('declaraciones/:id/anular-pago')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER)
  @ApiOperation({ summary: 'Anular pago EGR de declaración tributaria (Pilar 5 LIFO paso 1)' })
  async anularPagoDeclaracion(
    @Request() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AnularDeclaracionDto,
  ) {
    return await this.declaracionesService.anularPagoDeclaracion(id, dto.empresa_id, dto.motivo, req.user);
  }

  @Post('declaraciones/:id/anular')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER)
  @ApiOperation({ summary: 'Anular declaración tributaria y su asiento de causación AJU (Pilar 5 LIFO)' })
  async anularDeclaracion(
    @Request() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AnularDeclaracionDto,
  ) {
    return await this.declaracionesService.anularDeclaracion(id, dto.empresa_id, dto.motivo, req.user);
  }

  @Get('exogena/mapeos')
  @ApiOperation({ summary: 'Listar mapeos PUC -> Conceptos DIAN' })
  async listarMapeos(@Request() req: any, @Query('empresa_id') empresaIdQuery?: string) {
    return await this.exogenaService.listarMapeos(this.resolverEmpresaId(req, empresaIdQuery));
  }

  @Put('exogena/mapeos')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER)
  @ApiOperation({ summary: 'Configurar mapeo de cuenta PUC hacia formato/concepto DIAN' })
  async guardarMapeo(@Body() dto: UpsertMapeoExogenaDto) {
    return await this.exogenaService.guardarMapeo(dto);
  }

  @Post('exogena/mapeos/sembrar')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER)
  @ApiOperation({ summary: 'Sembrar mapeos multi-concepto estándar PUC -> Exógena DIAN' })
  async sembrarMapeos(@Request() req: any, @Body('empresa_id') empresaIdBody?: string) {
    return await this.exogenaService.sembrarMapeosEstandar(this.resolverEmpresaId(req, empresaIdBody));
  }

  @Delete('exogena/mapeos/:id')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER)
  @ApiOperation({ summary: 'Eliminar un mapeo PUC -> Exógena DIAN' })
  async eliminarMapeo(
    @Request() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('empresa_id') empresaIdQuery?: string,
  ) {
    await this.exogenaService.eliminarMapeo(this.resolverEmpresaId(req, empresaIdQuery), id);
    return { ok: true };
  }

  @Get('exogena/cuadre')
  @ApiOperation({ summary: 'Reporte de cuadre Exógena DIAN vs Balance / PyG / Nómina' })
  async cuadreExogena(
    @Request() req: any,
    @Query('empresa_id') empresaIdQuery?: string,
    @Query('anio') anioQuery?: string,
  ) {
    const empresaId = this.resolverEmpresaId(req, empresaIdQuery);
    const anio = anioQuery ? Number(anioQuery) : new Date().getFullYear();
    return await this.exogenaService.generarReporteCuadreExogena(empresaId, anio);
  }

  @Get('exogena/generar')
  @ApiOperation({ summary: 'Generar formato de Información Exógena DIAN (XML + CSV + Cuantías Menores 222222222)' })
  async generarExogena(
    @Request() req: any,
    @Query('empresa_id') empresaIdQuery?: string,
    @Query('anio') anioQuery?: string,
    @Query('formato') formato = '1001',
    @Query('tope_cuantias_menores') topeQuery?: string,
  ) {
    const empresaId = this.resolverEmpresaId(req, empresaIdQuery);
    const anio = anioQuery ? Number(anioQuery) : new Date().getFullYear();
    const tope = topeQuery ? Number(topeQuery) : 100000;
    return await this.exogenaService.generarExogena(empresaId, anio, formato, tope);
  }

  @Get('certificados/retencion')
  @ApiOperation({ summary: 'Generar Certificado Anual de Retención (Retefuente, ReteIVA o ReteICA)' })
  async certificadoRetencion(
    @Request() req: any,
    @Query('empresa_id') empresaIdQuery?: string,
    @Query('tercero_id') terceroId?: string,
    @Query('anio') anioQuery?: string,
    @Query('tipo') tipo: 'RETEFUENTE' | 'RETEIVA' | 'RETEICA' = 'RETEFUENTE',
  ) {
    const empresaId = this.resolverEmpresaId(req, empresaIdQuery);
    if (!terceroId) throw new BadRequestException('Debe especificar tercero_id.');
    const anio = anioQuery ? Number(anioQuery) : new Date().getFullYear();
    return await this.exogenaService.generarCertificadoRetencion(empresaId, terceroId, anio, tipo);
  }

  @Get('certificados/formulario-220')
  @ApiOperation({ summary: 'Generar Certificado de Ingresos y Retenciones Laborales (Formulario 220)' })
  async formulario220(
    @Request() req: any,
    @Query('empresa_id') empresaIdQuery?: string,
    @Query('tercero_id') terceroId?: string,
    @Query('anio') anioQuery?: string,
  ) {
    const empresaId = this.resolverEmpresaId(req, empresaIdQuery);
    if (!terceroId) throw new BadRequestException('Debe especificar tercero_id.');
    const anio = anioQuery ? Number(anioQuery) : new Date().getFullYear();
    return await this.exogenaService.generarFormulario220(empresaId, terceroId, anio);
  }

  @Post('certificados/enviar-masivo')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER)
  @ApiOperation({ summary: 'Enviar masivamente certificados tributarios (Retención / F220) por email' })
  async enviarCertificadosMasivo(@Request() req: any, @Body() dto: EnviarCertificadosMasivoDto) {
    return await this.exogenaService.enviarCertificadosMasivo(dto, req.user);
  }

  @Get('rst/tarifas')
  @ApiOperation({ summary: 'Listar tabla de tarifas progresivas Régimen Simple de Tributación (RST)' })
  async listarTarifasRst(@Request() req: any, @Query('empresa_id') empresaIdQuery?: string) {
    return await this.declaracionesService.listarTarifasRst(
      this.resolverEmpresaId(req, empresaIdQuery),
    );
  }

  @Post('rst/tarifas/sembrar')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER)
  @ApiOperation({ summary: 'Sembrar tabla oficial de tarifas RST (Grupos 1 a 4 por tramos UVT)' })
  async sembrarTarifasRst(@Request() req: any, @Body('empresa_id') empresaIdBody?: string) {
    return await this.declaracionesService.sembrarTarifasRst(
      this.resolverEmpresaId(req, empresaIdBody),
    );
  }

  @Put('rst/tarifas')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER)
  @ApiOperation({ summary: 'Crear o actualizar tramo de tarifa Régimen Simple RST' })
  async guardarTarifaRst(@Body() dto: UpsertTarifaRstDto) {
    return await this.declaracionesService.guardarTarifaRst(dto);
  }

  @Delete('rst/tarifas/:id')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER)
  @ApiOperation({ summary: 'Eliminar tramo de tarifa RST (protegido por en_uso)' })
  async eliminarTarifaRst(
    @Request() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('empresa_id') empresaIdQuery?: string,
  ) {
    return await this.declaracionesService.eliminarTarifaRst(
      this.resolverEmpresaId(req, empresaIdQuery),
      id,
    );
  }

  @Post('declaraciones/rst-2593')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER)
  @ApiOperation({ summary: 'Liquidar Anticipo Bimestral Régimen Simple (Formulario 2593)' })
  async liquidarRst2593(@Request() req: any, @Body() dto: LiquidarRst2593Dto) {
    return await this.declaracionesService.liquidarAnticipoRst2593(dto, req.user);
  }
}
