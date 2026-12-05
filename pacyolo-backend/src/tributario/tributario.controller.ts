import {
  Controller,
  Get,
  Post,
  Put,
  Body,
  Query,
  Request,
  UseGuards,
  BadRequestException,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { AuthGuard } from '@nestjs/passport';
import { RolesGuard } from '../auth/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { RolUsuario } from '../usuarios/enums/rol-usuario.enum.js';
import { DeclaracionesService } from './declaraciones.service.js';
import { ExogenaCertificadosService } from './exogena-certificados.service.js';
import {
  UpsertMapeoExogenaDto,
  LiquidarIva300Dto,
  LiquidarRetefuente350Dto,
  LiquidarIcaDto,
  LiquidarRenta110Dto,
} from './dto/tributario.dto.js';

@ApiTags('Módulo Tributario, Impuestos & Información Exógena DIAN')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Controller('tributario')
export class TributarioController {
  constructor(
    private readonly declaracionesService: DeclaracionesService,
    private readonly exogenaService: ExogenaCertificadosService,
  ) {}

  private resolverEmpresaId(req: any, empresaIdQuery?: string): string {
    const empresaId = empresaIdQuery || req.headers['x-empresa-id'] || req.user?.empresa_activa_id;
    if (!empresaId) throw new BadRequestException('Debe especificar empresa_id.');
    return empresaId;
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
}
