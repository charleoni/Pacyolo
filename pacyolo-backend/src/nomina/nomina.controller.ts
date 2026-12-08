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
  CreateLibranzaPrestamoDto,
  ImportarContratosMasivoDto,
  CambiarEstadoLibranzaDto,
  AnularNominaPeriodoDto,
  ImportarNovedadesMasivoDto,
  NotaAjusteDianDto,
  TransmitirNominaDianDto,
  EnviarDesprendiblesMasivoDto,
} from './dto/nomina.dto.js';
import type { FormatoDispersionAch } from './nomina-export.helper.js';
import { EstadoLibranzaPrestamo } from './entities/nomina-novedades-contratos.entity.js';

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

  @Get('contratos/alertas-vencimiento')
  @ApiOperation({ summary: 'Alertas de contratos a término fijo próximos a vencer (preaviso Art. 46 CST)' })
  async alertasVencimiento(
    @Request() req: any,
    @Query('empresa_id') empresaIdQuery?: string,
    @Query('dias') diasQuery?: string,
  ) {
    const empresaId = this.resolverEmpresaId(req, empresaIdQuery);
    const dias = diasQuery ? Math.max(1, Number(diasQuery)) : 35;
    return await this.nominaService.obtenerAlertasVencimiento(empresaId, dias);
  }

  @Post('contratos')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER, RolUsuario.AUXILIAR_CONTABLE)
  @ApiOperation({ summary: 'Crear contrato laboral vinculado al Maestro de Terceros' })
  async crearContrato(@Request() req: any, @Body() dto: CreateNominaContratoDto) {
    return await this.nominaService.crearContrato(dto, req.user);
  }

  @Post('contratos/importar-masivo')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER, RolUsuario.AUXILIAR_CONTABLE)
  @ApiOperation({ summary: 'Importación masiva de contratos laborales vinculando terceros por identificación' })
  async importarMasivo(@Request() req: any, @Body() dto: ImportarContratosMasivoDto) {
    return await this.nominaService.importarContratosMasivo(dto, req.user);
  }

  @Get('contratos/:id/historial')
  @ApiOperation({ summary: 'Historial de altas, modificaciones salariales (otrosíes) y retiro del contrato' })
  async historialContrato(
    @Request() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('empresa_id') empresaIdQuery?: string,
  ) {
    const empresaId = this.resolverEmpresaId(req, empresaIdQuery);
    return await this.nominaService.obtenerHistorialContrato(empresaId, id);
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

  @Post('periodos/importar-novedades')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER, RolUsuario.AUXILIAR_CONTABLE)
  @ApiOperation({ summary: 'Importar masivamente novedades CSV/JSON y liquidar período (escala Mega Empresa)' })
  async importarNovedades(@Request() req: any, @Body() dto: ImportarNovedadesMasivoDto) {
    return await this.nominaService.importarNovedadesMasivo(dto, req.user);
  }

  @Get('periodos/:id/pila')
  @ApiOperation({ summary: 'Generar archivo plano PILA (Resolución 2388 de 2016) para operadores de pago' })
  async generarPila(
    @Request() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('empresa_id') empresaIdQuery?: string,
    @Query('operador') operador?: string,
  ) {
    const empresaId = this.resolverEmpresaId(req, empresaIdQuery);
    return await this.nominaService.generarPilaPeriodo(empresaId, id, operador);
  }

  @Get('periodos/:id/dispersion-bancaria')
  @ApiOperation({ summary: 'Generar archivo de Dispersión Bancaria Masiva (Bancolombia PAB / ACH / CSV)' })
  async generarDispersion(
    @Request() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('empresa_id') empresaIdQuery?: string,
    @Query('formato') formato?: FormatoDispersionAch,
    @Query('cuenta_origen') cuentaOrigen?: string,
  ) {
    const empresaId = this.resolverEmpresaId(req, empresaIdQuery);
    return await this.nominaService.generarDispersionBancariaPeriodo(empresaId, id, formato, cuentaOrigen);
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

  @Post('periodos/:id/anular-pago')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER)
  @ApiOperation({ summary: 'Reversar pago de nómina (EGR) en orden LIFO regresando a CAUSADA' })
  async anularPago(
    @Request() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AnularNominaPeriodoDto,
  ) {
    return await this.nominaService.anularPagoPeriodo(dto.empresa_id, id, dto.motivo, req.user);
  }

  @Post('periodos/:id/anular')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER)
  @ApiOperation({ summary: 'Anular nómina en orden LIFO reversando CAU, libranzas y saldo vacaciones' })
  async anularPeriodo(
    @Request() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AnularNominaPeriodoDto,
  ) {
    return await this.nominaService.anularPeriodo(dto.empresa_id, id, dto.motivo, req.user);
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

  @Get('periodos/:id/dian-consolidado-mensual')
  @ApiOperation({ summary: 'Consolidar nóminas quincenales Q1+Q2 del mes en XML 102 y ZIP DIAN' })
  async consolidarDianMensual(
    @Request() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('empresa_id') empresaIdQuery?: string,
  ) {
    const empresaId = this.resolverEmpresaId(req, empresaIdQuery);
    return await this.nominaService.consolidarDianMensual(empresaId, id);
  }

  @Post('periodos/:id/transmitir-dian')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER)
  @ApiOperation({ summary: 'Empaquetar ZIP + SOAP SendTestSetAsync/SendNominaSync y registrar TrackId DIAN' })
  async transmitirDian(
    @Request() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TransmitirNominaDianDto,
  ) {
    return await this.nominaService.transmitirDianPeriodo(dto.empresa_id, id, dto, req.user);
  }

  @Post('periodos/:id/enviar-desprendibles')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER, RolUsuario.NOMINA_OPERADOR)
  @ApiOperation({ summary: 'Enviar masivamente desprendibles de nómina por correo electrónico' })
  async enviarDesprendibles(
    @Request() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: EnviarDesprendiblesMasivoDto,
  ) {
    return await this.nominaService.enviarDesprendiblesPeriodo(dto.empresa_id, id, dto, req.user);
  }

  @Post('detalles/:id/nota-ajuste-dian')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER)
  @ApiOperation({ summary: 'Generar Nota de Ajuste <NominaIndividualDeAjuste TipoXML="103"> (Reemplazo/Eliminación)' })
  async notaAjusteDian(
    @Request() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: NotaAjusteDianDto,
  ) {
    return await this.nominaService.generarNotaAjusteDian(dto.empresa_id, id, dto, req.user);
  }

  @Post('contratos/:id/previsualizar-definitiva')
  @ApiOperation({ summary: 'Previsualizar liquidación definitiva exacta (360 días, indemnización Art. 64 CST)' })
  async previsualizarDefinitiva(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: LiquidarDefinitivaContratoDto,
  ) {
    return await this.nominaService.previsualizarDefinitivaContrato(id, dto);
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

  @Get('libranzas')
  @ApiOperation({ summary: 'Listar libranzas, préstamos internos y embargos por cuotas' })
  async listarLibranzas(
    @Request() req: any,
    @Query('empresa_id') empresaIdQuery?: string,
    @Query('contrato_id') contratoId?: string,
  ) {
    const empresaId = this.resolverEmpresaId(req, empresaIdQuery);
    return await this.nominaService.listarLibranzas(empresaId, contratoId);
  }

  @Post('libranzas')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER, RolUsuario.AUXILIAR_CONTABLE)
  @ApiOperation({ summary: 'Crear libranza, préstamo o embargo descontable en cuotas automáticas' })
  async crearLibranza(@Request() req: any, @Body() dto: CreateLibranzaPrestamoDto) {
    return await this.nominaService.crearLibranza(dto, req.user);
  }

  @Patch('libranzas/:id/estado')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER)
  @ApiOperation({ summary: 'Cambiar estado de libranza/préstamo (ACTIVO / SUSPENDIDO / PAGADO)' })
  async cambiarEstadoLibranza(
    @Request() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CambiarEstadoLibranzaDto,
    @Query('empresa_id') empresaIdQuery?: string,
  ) {
    const empresaId = this.resolverEmpresaId(req, empresaIdQuery);
    const est = String(dto.estado).trim().toUpperCase() as EstadoLibranzaPrestamo;
    if (!Object.values(EstadoLibranzaPrestamo).includes(est)) {
      throw new BadRequestException(`Estado inválido: ${dto.estado}`);
    }
    return await this.nominaService.cambiarEstadoLibranza(empresaId, id, est);
  }

  @Post('prestaciones/prima/previsualizar')
  @ApiOperation({ summary: 'Previsualizar Prima de Servicios Semestral prorrateada por empleado' })
  async previsualizarPrima(@Body() dto: LiquidarPrimaSemestralDto) {
    return await this.nominaService.previsualizarPrimaSemestral(dto);
  }

  @Post('prestaciones/prima')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER)
  @ApiOperation({ summary: 'Liquidar y causar Prima de Servicios Semestral' })
  async liquidarPrima(@Request() req: any, @Body() dto: LiquidarPrimaSemestralDto) {
    return await this.nominaService.liquidarPrimaSemestral(dto, req.user);
  }
}
