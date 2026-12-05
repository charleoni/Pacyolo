import { BadRequestException, Body, Controller, Get, Post, Req, UseGuards } from '@nestjs/common';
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

  private resolverEmpresaId(req: any): string {
    const empresaId =
      req.headers?.['x-empresa-id'] ||
      req.user?.empresa_activa_id ||
      req.user?.empresa_id ||
      req.user?.empresas?.[0]?.empresa_id;
    if (!empresaId) {
      throw new BadRequestException('Debe especificar una empresa activa (x-empresa-id).');
    }
    return empresaId;
  }

  @Post('ejecutar')
  @Roles(RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER, RolUsuario.SUPER_ADMIN)
  ejecutarYCertificar(@Req() req: any, @Body() dto: EjecutarAuditoriaDto) {
    return this.sustantivaService.ejecutarYCertificar(
      this.resolverEmpresaId(req),
      req.user.sub,
      dto.fecha_corte,
    );
  }

  @Get('certificaciones')
  @Roles(RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER, RolUsuario.AUDITOR_CONSULTA, RolUsuario.SUPER_ADMIN)
  listarCertificaciones(@Req() req: any) {
    return this.sustantivaService.listarCertificaciones(this.resolverEmpresaId(req));
  }

  @Get('xbrl/mapeos')
  @Roles(RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER, RolUsuario.AUDITOR_CONSULTA, RolUsuario.SUPER_ADMIN)
  listarMapeos(@Req() req: any) {
    return this.xbrlService.listarMapeos(this.resolverEmpresaId(req));
  }

  @Post('xbrl/mapeos')
  @Roles(RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER, RolUsuario.SUPER_ADMIN)
  guardarMapeo(@Req() req: any, @Body() dto: UpsertXbrlMapeoDto) {
    return this.xbrlService.guardarMapeo(this.resolverEmpresaId(req), dto, req.user.sub);
  }

  @Post('xbrl/exportar')
  @Roles(RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER, RolUsuario.AUDITOR_CONSULTA, RolUsuario.SUPER_ADMIN)
  exportarXbrl(@Req() req: any, @Body() dto: ExportarXbrlDto) {
    return this.xbrlService.generarExportacionXbrl(this.resolverEmpresaId(req), dto, req.user.sub);
  }
}
