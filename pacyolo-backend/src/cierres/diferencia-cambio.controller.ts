import { Controller, Post, Body, Request, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { AuthGuard } from '@nestjs/passport';
import { RolesGuard } from '../auth/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { RolUsuario } from '../usuarios/enums/rol-usuario.enum.js';
import { DiferenciaCambioService } from './diferencia-cambio.service.js';
import { DiferenciaCambioDto } from './dto/diferencia-cambio.dto.js';

@ApiTags('Períodos Contables & Cierres NIIF')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Controller('cierres/diferencia-cambio')
export class DiferenciaCambioController {
  constructor(private readonly dxcService: DiferenciaCambioService) {}

  @Post('previsualizar')
  @ApiOperation({
    summary: 'Previsualizar reexpresión y diferencia en cambio NIC 21 según TRM de cierre',
  })
  async previsualizar(@Body() dto: DiferenciaCambioDto) {
    return await this.dxcService.previsualizar(dto);
  }

  @Post('ejecutar')
  @Roles(RolUsuario.SUPER_ADMIN, RolUsuario.ADMIN_EMPRESA, RolUsuario.CONTADOR_LIDER)
  @ApiOperation({
    summary: 'Contabilizar comprobante AJU de diferencia en cambio NIC 21 (530525 / 421020)',
  })
  async ejecutar(@Request() req: any, @Body() dto: DiferenciaCambioDto) {
    return await this.dxcService.ejecutar(dto, req.user);
  }
}
