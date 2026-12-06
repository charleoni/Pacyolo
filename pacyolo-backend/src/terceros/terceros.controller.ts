import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  Query,
  Headers,
  ParseUUIDPipe,
  UploadedFile,
  UseInterceptors,
  BadRequestException,
  UseGuards,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiTags, ApiOperation, ApiResponse, ApiQuery, ApiHeader, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { TercerosService } from './terceros.service.js';
import { RutParserService } from './rut-parser.service.js';
import { CreateTerceroDto } from './dto/create-tercero.dto.js';
import { UpdateTerceroDto } from './dto/update-tercero.dto.js';
import { Tercero } from './entities/tercero.entity.js';

@ApiTags('Terceros (Directorio NIIF)')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('terceros')
export class TercerosController {
  constructor(
    private readonly tercerosService: TercerosService,
    private readonly rutParserService: RutParserService,
  ) {}

  @Post()
  @ApiOperation({
    summary: 'Registrar un nuevo tercero (Cliente, Proveedor o Empleado)',
    description:
      'Crea un tercero asociado a una empresa específica. Si es tipo NIT, calcula automáticamente el dígito de verificación DIAN si no fue provisto.',
  })
  @ApiResponse({ status: 201, description: 'Tercero creado', type: Tercero })
  @ApiResponse({
    status: 409,
    description: 'Ya existe un tercero con ese número de documento en la empresa',
  })
  async create(@Body() createTerceroDto: CreateTerceroDto): Promise<Tercero> {
    return await this.tercerosService.create(createTerceroDto);
  }

  @Get()
  @ApiOperation({ summary: 'Listar terceros de una empresa' })
  @ApiHeader({ name: 'x-empresa-id', required: false })
  @ApiQuery({
    name: 'empresa_id',
    required: false,
    description: 'ID de la empresa para filtrar los terceros',
  })
  @ApiResponse({ status: 200, type: [Tercero] })
  async findByEmpresa(
    @Query('empresa_id') empresaIdQuery?: string,
    @Headers('x-empresa-id') empresaIdHeader?: string,
  ): Promise<Tercero[]> {
    const empresaId = empresaIdQuery || empresaIdHeader;
    return await this.tercerosService.findByEmpresa(empresaId);
  }

  @Post('importar-rut-pdf')
  @UseInterceptors(FileInterceptor('file'))
  @ApiOperation({ summary: 'Extraer datos tributarios automáticamente desde un PDF oficial del RUT DIAN' })
  async importarRutPdf(@UploadedFile() file: any) {
    if (!file || !file.buffer) {
      throw new BadRequestException('Debe adjuntar el archivo PDF del RUT en el campo "file".');
    }
    return await this.rutParserService.parsearPdfRut(file.buffer);
  }

  @Get('consultar-externo/:nit')
  @ApiOperation({ summary: 'Consultar datos del tercero por NIT en API externa RUES/DIAN (si está configurada)' })
  async consultarExterno(@Param('nit') nit: string) {
    return await this.rutParserService.consultarExternoNit(nit);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Obtener un tercero por ID' })
  @ApiResponse({ status: 200, type: Tercero })
  @ApiResponse({ status: 404, description: 'Tercero no encontrado' })
  async findOne(@Param('id', ParseUUIDPipe) id: string): Promise<Tercero> {
    return await this.tercerosService.findOne(id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Actualizar ficha integral de un tercero' })
  @ApiResponse({ status: 200, type: Tercero })
  @ApiResponse({ status: 404, description: 'Tercero no encontrado' })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() updateTerceroDto: UpdateTerceroDto,
  ): Promise<Tercero> {
    return await this.tercerosService.update(id, updateTerceroDto);
  }
}
