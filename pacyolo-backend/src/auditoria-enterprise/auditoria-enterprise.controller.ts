import { Body, Controller, Get, Post, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { RolesGuard } from '../auth/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { RolUsuario } from '../usuarios/enums/rol-usuario.enum.js';
import { AuditoriaSustantivaService } from './auditoria-sustantiva.service.js';
import { XbrlService } from './xbrl.service.js';
import {
  EjecutarAuditoriaDto,
  ExportarXbrlDto,
  UpsertXbrlMapeoDto,
} from './dto/auditoria-enterprise.dto.js';

@Controller('auditoria-enterprise')
@UseGuards(AuthGuard('jwt'), RolesGuard)
export class AuditoriaEnterpriseController {
  constructor(
    private readonly sustantivaService: AuditoriaSustantivaService,
    private readonly xbrlService: XbrlService,
  ) {}

  @Post('ejecutar')
  @Roles(RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER, RolUsuario.SUPER_ADMIN)
  ejecutarYCertificar(@Req() req: any, @Body() dto: EjecutarAuditoriaDto) {
    return this.sustantivaService.ejecutarYCertificar(
      req.user.empresa_id,
      req.user.sub,
      dto.fecha_corte,
    );
  }

  @Get('certificaciones')
  @Roles(RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER, RolUsuario.AUDITOR_CONSULTA, RolUsuario.SUPER_ADMIN)
  listarCertificaciones(@Req() req: any) {
    return this.sustantivaService.listarCertificaciones(req.user.empresa_id);
  }

  @Get('xbrl/mapeos')
  @Roles(RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER, RolUsuario.AUDITOR_CONSULTA, RolUsuario.SUPER_ADMIN)
  listarMapeos(@Req() req: any) {
    return this.xbrlService.listarMapeos(req.user.empresa_id);
  }

  @Post('xbrl/mapeos')
  @Roles(RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER, RolUsuario.SUPER_ADMIN)
  guardarMapeo(@Req() req: any, @Body() dto: UpsertXbrlMapeoDto) {
    return this.xbrlService.guardarMapeo(req.user.empresa_id, dto, req.user.sub);
  }

  @Post('xbrl/exportar')
  @Roles(RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER, RolUsuario.AUDITOR_CONSULTA, RolUsuario.SUPER_ADMIN)
  exportarXbrl(@Req() req: any, @Body() dto: ExportarXbrlDto) {
    return this.xbrlService.generarExportacionXbrl(req.user.empresa_id, dto, req.user.sub);
  }
}
