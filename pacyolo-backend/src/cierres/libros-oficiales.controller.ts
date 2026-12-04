import {
  Controller,
  Get,
  Query,
  Request,
  UseGuards,
  BadRequestException,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { AuthGuard } from '@nestjs/passport';
import { RolesGuard } from '../auth/roles.guard.js';
import { LibrosOficialesService } from './libros-oficiales.service.js';

@ApiTags('Libros Oficiales de Comercio & Revisoría Fiscal')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Controller('cierres/libros-oficiales')
export class LibrosOficialesController {
  constructor(private readonly librosService: LibrosOficialesService) {}

  private resolverEmpresaId(req: any, empresaIdQuery?: string): string {
    const empresaId = empresaIdQuery || req.headers['x-empresa-id'] || req.user?.empresa_activa_id;
    if (!empresaId) {
      throw new BadRequestException('Debe especificar empresa_id.');
    }
    return empresaId;
  }

  @Get('mayor-balances')
  @ApiOperation({ summary: 'Generar Libro Mayor y Balances mensual (niveles 1 a 5)' })
  async mayorYBalances(
    @Request() req: any,
    @Query('empresa_id') empresaIdQuery?: string,
    @Query('anio') anioQuery?: string,
    @Query('mes') mesQuery?: string,
    @Query('nivel_max') nivelMaxQuery?: string,
  ) {
    const empresaId = this.resolverEmpresaId(req, empresaIdQuery);
    const hoy = new Date();
    const anio = anioQuery ? Number(anioQuery) : hoy.getFullYear();
    const mes = mesQuery ? Number(mesQuery) : hoy.getMonth() + 1;
    const nivelMax = nivelMaxQuery ? Math.min(5, Math.max(1, Number(nivelMaxQuery))) : 3;

    return await this.librosService.libroMayorYBalances(empresaId, anio, mes, nivelMax);
  }

  @Get('diario-columnario')
  @ApiOperation({ summary: 'Generar Libro Diario Columnario mensual por tipo de comprobante' })
  async diarioColumnario(
    @Request() req: any,
    @Query('empresa_id') empresaIdQuery?: string,
    @Query('anio') anioQuery?: string,
    @Query('mes') mesQuery?: string,
  ) {
    const empresaId = this.resolverEmpresaId(req, empresaIdQuery);
    const hoy = new Date();
    const anio = anioQuery ? Number(anioQuery) : hoy.getFullYear();
    const mes = mesQuery ? Number(mesQuery) : hoy.getMonth() + 1;

    return await this.librosService.libroDiarioColumnario(empresaId, anio, mes);
  }

  @Get('auxiliar-integral')
  @ApiOperation({ summary: 'Generar Libro Auxiliar Integral con saldo progresivo por cuenta y tercero' })
  async auxiliarIntegral(
    @Request() req: any,
    @Query('empresa_id') empresaIdQuery?: string,
    @Query('cuenta_id') cuentaId?: string,
    @Query('fecha_inicio') fechaInicio?: string,
    @Query('fecha_fin') fechaFin?: string,
    @Query('tercero_id') terceroId?: string,
  ) {
    const empresaId = this.resolverEmpresaId(req, empresaIdQuery);
    if (!cuentaId) {
      throw new BadRequestException('Debe especificar cuenta_id.');
    }

    const hoy = new Date();
    const anio = hoy.getFullYear();
    const inicio = fechaInicio || `${anio}-01-01`;
    const fin = fechaFin || hoy.toISOString().split('T')[0];

    return await this.librosService.libroAuxiliarIntegral(
      empresaId,
      cuentaId,
      inicio,
      fin,
      terceroId,
    );
  }

  @Get('inventarios-balances')
  @ApiOperation({ summary: 'Generar Libro de Inventarios y Balances anual al 31 de diciembre' })
  async inventariosYBalances(
    @Request() req: any,
    @Query('empresa_id') empresaIdQuery?: string,
    @Query('anio') anioQuery?: string,
  ) {
    const empresaId = this.resolverEmpresaId(req, empresaIdQuery);
    const anio = anioQuery ? Number(anioQuery) : new Date().getFullYear();

    return await this.librosService.libroInventariosYBalances(empresaId, anio);
  }
}
