import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  ParseUUIDPipe,
  Request,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { RolUsuario } from '../usuarios/enums/rol-usuario.enum.js';
import { PasivosService } from './pasivos.service.js';
import {
  CreateObligacionFinancieraDto,
  PagarCuotaObligacionDto,
  AnularObligacionDto,
} from './dto/pasivos.dto.js';

@ApiTags('Centro Integral de Pasivos & Obligaciones Financieras')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('pasivos')
export class PasivosController {
  constructor(private readonly pasivosService: PasivosService) {}

  private resolverEmpresaId(req: any, empresaBody?: string): string {
    return empresaBody || req.headers['x-empresa-id'] || req.user?.empresa_activa_id;
  }

  @Get('tablero-unificado')
  @ApiOperation({ summary: 'Tablero consolidado de pasivos (CxP + Nómina + Impuestos + Créditos + Recurrentes) vs Liquidez' })
  async tableroUnificado(@Request() req: any) {
    return await this.pasivosService.obtenerTableroPasivosUnificado(this.resolverEmpresaId(req));
  }

  @Get('cuadre-balance')
  @ApiOperation({ summary: 'Cuadre automático de auxiliares de pasivo contra Libro Mayor (21/22/23/24/25/1330)' })
  async cuadreBalance(@Request() req: any) {
    return await this.pasivosService.obtenerCuadrePasivosBalance(this.resolverEmpresaId(req));
  }

  @Get('obligaciones')
  @ApiOperation({ summary: 'Listar obligaciones financieras y tabla de cuotas' })
  async listarObligaciones(@Request() req: any) {
    return await this.pasivosService.listarObligaciones(this.resolverEmpresaId(req));
  }

  @Post('obligaciones')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER)
  @ApiOperation({ summary: 'Crear obligación financiera / crédito con tabla de amortización' })
  async crearObligacion(@Request() req: any, @Body() dto: CreateObligacionFinancieraDto) {
    return await this.pasivosService.crearObligacion(
      this.resolverEmpresaId(req, dto.empresa_id),
      dto,
      req.user,
    );
  }

  @Post('obligaciones/:id/cuotas/:cuotaId/pagar')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER)
  @ApiOperation({ summary: 'Pagar cuota de obligación financiera con Comprobante de Egreso EGR (Capital + Intereses)' })
  async pagarCuota(
    @Request() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('cuotaId', ParseUUIDPipe) cuotaId: string,
    @Body() dto: PagarCuotaObligacionDto,
  ) {
    return await this.pasivosService.pagarCuota(
      this.resolverEmpresaId(req, dto.empresa_id),
      id,
      cuotaId,
      dto,
      req.user,
    );
  }

  @Post('obligaciones/:id/anular')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER)
  @ApiOperation({ summary: 'Anular obligación financiera (bloquea si existen cuotas pagadas)' })
  async anularObligacion(
    @Request() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AnularObligacionDto,
  ) {
    return await this.pasivosService.anularObligacion(
      this.resolverEmpresaId(req, dto.empresa_id),
      id,
      dto.motivo,
      req.user,
    );
  }
}
