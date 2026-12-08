import {
  Controller,
  Get,
  Post,
  Put,
  Patch,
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
import { NominaService } from './nomina.service.js';
import {
  UpsertParametroNominaDto,
  CreateNominaContratoDto,
  UpdateNominaContratoDto,
  LiquidarNominaDto,
  PagarNominaDto,
  LiquidarDefinitivaContratoDto,
  LiquidarPrimaSemestralDto,
} from './dto/nomina.dto.js';

@ApiTags('Nómina Electrónica & Seguridad Social (UGPP / DIAN)')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Controller('nomina')
export class NominaController {
  constructor(private readonly nominaService: NominaService) {}

  private resolverEmpresaId(req: any, empresaIdQuery?: string): string {
    const empresaId = empresaIdQuery || req.headers['x-empresa-id'] || req.user?.empresa_activa_id;
    if (!empresaId) throw new BadRequestException('Debe especificar empresa_id.');
    return empresaId;
  }

  @Get('parametros')
  @ApiOperation({ summary: 'Obtener parámetros legales de nómina (SMMLV, Auxilio, UVT y PUC)' })
  async obtenerParametros(
    @Request() req: any,
    @Query('empresa_id') empresaIdQuery?: string,
    @Query('anio') anioQuery?: string,
  ) {
    const empresaId = this.resolverEmpresaId(req, empresaIdQuery);
    const anio = anioQuery ? Number(anioQuery) : new Date().getFullYear();
    return await this.nominaService.obtenerParametros(empresaId, anio);
  }

  @Put('parametros')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER)
  @ApiOperation({ summary: 'Guardar parámetros legales anuales y mapeo PUC de nómina' })
  async guardarParametros(@Body() dto: UpsertParametroNominaDto) {
    return await this.nominaService.guardarParametros(dto);
  }

  @Get('contratos')
  @ApiOperation({ summary: 'Listar contratos laborales de empleados' })
  async listarContratos(@Request() req: any, @Query('empresa_id') empresaIdQuery?: string) {
    const empresaId = this.resolverEmpresaId(req, empresaIdQuery);
    return await this.nominaService.listarContratos(empresaId);
  }

  @Post('contratos')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER, RolUsuario.AUXILIAR_CONTABLE)
  @ApiOperation({ summary: 'Crear contrato laboral vinculado al Maestro de Terceros' })
  async crearContrato(@Request() req: any, @Body() dto: CreateNominaContratoDto) {
    return await this.nominaService.crearContrato(dto, req.user);
  }

  @Patch('contratos/:id')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER, RolUsuario.AUXILIAR_CONTABLE)
  @ApiOperation({ summary: 'Actualizar condiciones salariales, tipo de contrato, área o entidades SS de un contrato' })
  async actualizarContrato(
    @Request() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateNominaContratoDto,
    @Query('empresa_id') empresaIdQuery?: string,
  ) {
    const empresaId = this.resolverEmpresaId(req, empresaIdQuery);
    return await this.nominaService.actualizarContrato(empresaId, id, dto, req.user);
  }

  @Get('periodos')
  @ApiOperation({ summary: 'Listar nóminas liquidadas por período' })
  async listarPeriodos(@Request() req: any, @Query('empresa_id') empresaIdQuery?: string) {
    const empresaId = this.resolverEmpresaId(req, empresaIdQuery);
    return await this.nominaService.listarPeriodos(empresaId);
  }

  @Post('periodos/liquidar')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER, RolUsuario.AUXILIAR_CONTABLE)
  @ApiOperation({ summary: 'Liquidar nómina del período con novedades, deducciones, aportes y provisiones' })
  async liquidar(@Request() req: any, @Body() dto: LiquidarNominaDto) {
    return await this.nominaService.liquidarPeriodo(dto, req.user);
  }

  @Post('periodos/:id/causar')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER)
  @ApiOperation({ summary: 'Causar contablemente la nómina (CAU) y generar XML + CUNE DIAN' })
  async causar(
    @Request() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('empresa_id') empresaIdQuery?: string,
  ) {
    const empresaId = this.resolverEmpresaId(req, empresaIdQuery);
    return await this.nominaService.causarPeriodo(empresaId, id, req.user);
  }

  @Post('periodos/:id/pagar')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER)
  @ApiOperation({ summary: 'Pagar nómina causada generando Comprobante de Egreso (EGR)' })
  async pagar(
    @Request() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PagarNominaDto,
  ) {
    return await this.nominaService.pagarPeriodo(id, dto, req.user);
  }

  @Get('detalles/:id/xml')
  @ApiOperation({ summary: 'Obtener XML de Nómina Electrónica DIAN y CUNE de un empleado' })
  async obtenerXml(
    @Request() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('empresa_id') empresaIdQuery?: string,
  ) {
    const empresaId = this.resolverEmpresaId(req, empresaIdQuery);
    return await this.nominaService.obtenerXmlDetalle(empresaId, id);
  }

  @Post('contratos/:id/liquidar-definitiva')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER)
  @ApiOperation({ summary: 'Ejecutar liquidación definitiva de contrato laboral por retiro' })
  async liquidarDefinitiva(
    @Request() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: LiquidarDefinitivaContratoDto,
  ) {
    return await this.nominaService.liquidarDefinitivaContrato(id, dto, req.user);
  }

  @Post('prestaciones/prima')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER)
  @ApiOperation({ summary: 'Liquidar y causar Prima de Servicios Semestral' })
  async liquidarPrima(@Request() req: any, @Body() dto: LiquidarPrimaSemestralDto) {
    return await this.nominaService.liquidarPrimaSemestral(dto, req.user);
  }
}
