import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

export class CreatePagoRecurrenteDto {
  @ApiPropertyOptional()
  @IsUUID()
  @IsOptional()
  empresa_id?: string;

  @ApiProperty({ example: 'Canon Arrendamiento Bodega Norte' })
  @IsString()
  @IsNotEmpty()
  nombre: string;

  @ApiPropertyOptional()
  @IsUUID()
  @IsOptional()
  tipo_pasivo_id?: string;

  @ApiProperty()
  @IsUUID()
  @IsNotEmpty()
  tercero_id: string;

  @ApiPropertyOptional()
  @IsUUID()
  @IsOptional()
  cuenta_gasto_id?: string;

  @ApiPropertyOptional()
  @IsUUID()
  @IsOptional()
  cuenta_pasivo_id?: string;

  @ApiProperty({ enum: ['QUINCENAL', 'MENSUAL', 'BIMESTRAL', 'TRIMESTRAL', 'ANUAL'] })
  @IsEnum(['QUINCENAL', 'MENSUAL', 'BIMESTRAL', 'TRIMESTRAL', 'ANUAL'])
  periodicidad: 'QUINCENAL' | 'MENSUAL' | 'BIMESTRAL' | 'TRIMESTRAL' | 'ANUAL';

  @ApiProperty({ example: 5 })
  @IsInt()
  @Min(1)
  @Max(31)
  dia_corte: number;

  @ApiProperty({ example: '2026-12-10' })
  @IsDateString()
  fecha_proximo_vencimiento: string;

  @ApiProperty({ example: 3500000 })
  @IsNumber()
  @Min(1)
  monto_estimado: number;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  codigo_concepto_mapeo?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  observaciones?: string;

  @ApiPropertyOptional()
  @IsBoolean()
  @IsOptional()
  activo?: boolean;
}

export class UpdatePagoRecurrenteDto {
  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  nombre?: string;

  @ApiPropertyOptional()
  @IsUUID()
  @IsOptional()
  tipo_pasivo_id?: string;

  @ApiPropertyOptional()
  @IsUUID()
  @IsOptional()
  cuenta_gasto_id?: string;

  @ApiPropertyOptional()
  @IsUUID()
  @IsOptional()
  cuenta_pasivo_id?: string;

  @ApiPropertyOptional({ enum: ['QUINCENAL', 'MENSUAL', 'BIMESTRAL', 'TRIMESTRAL', 'ANUAL'] })
  @IsEnum(['QUINCENAL', 'MENSUAL', 'BIMESTRAL', 'TRIMESTRAL', 'ANUAL'])
  @IsOptional()
  periodicidad?: 'QUINCENAL' | 'MENSUAL' | 'BIMESTRAL' | 'TRIMESTRAL' | 'ANUAL';

  @ApiPropertyOptional()
  @IsInt()
  @Min(1)
  @Max(31)
  @IsOptional()
  dia_corte?: number;

  @ApiPropertyOptional()
  @IsDateString()
  @IsOptional()
  fecha_proximo_vencimiento?: string;

  @ApiPropertyOptional()
  @IsNumber()
  @Min(1)
  @IsOptional()
  monto_estimado?: number;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  observaciones?: string;

  @ApiPropertyOptional()
  @IsBoolean()
  @IsOptional()
  activo?: boolean;
}

export class CreateAnticipoProveedorDto {
  @ApiPropertyOptional()
  @IsUUID()
  @IsOptional()
  empresa_id?: string;

  @ApiProperty()
  @IsUUID()
  tercero_id: string;

  @ApiPropertyOptional()
  @IsUUID()
  @IsOptional()
  orden_compra_id?: string;

  @ApiProperty()
  @IsUUID()
  cuenta_banco_id: string;

  @ApiPropertyOptional({ description: 'Cuenta PUC 133005 Anticipos a Proveedores (opcional si existe 133005)' })
  @IsUUID()
  @IsOptional()
  cuenta_anticipo_id?: string;

  @ApiProperty({ example: '2026-12-08' })
  @IsDateString()
  fecha_anticipo: string;

  @ApiProperty({ example: 1500000 })
  @IsNumber()
  @Min(1)
  monto: number;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  referencia_pago?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  observaciones?: string;
}

export class CruzarAnticipoCxpDto {
  @ApiPropertyOptional()
  @IsUUID()
  @IsOptional()
  empresa_id?: string;

  @ApiProperty()
  @IsUUID()
  cuenta_por_pagar_id: string;

  @ApiProperty({ example: 500000 })
  @IsNumber()
  @Min(0.01)
  monto_aplicar: number;

  @ApiProperty({ example: '2026-12-08' })
  @IsDateString()
  fecha_cruce: string;
}

export class ProgramacionPagoLineaDto {
  @ApiProperty({ enum: ['CXP', 'RECURRENTE', 'DECLARACION_TRIBUTARIA', 'OBLIGACION_FINANCIERA', 'NOMINA', 'OTRO'] })
  @IsEnum(['CXP', 'RECURRENTE', 'DECLARACION_TRIBUTARIA', 'OBLIGACION_FINANCIERA', 'NOMINA', 'OTRO'])
  tipo_origen: 'CXP' | 'RECURRENTE' | 'DECLARACION_TRIBUTARIA' | 'OBLIGACION_FINANCIERA' | 'NOMINA' | 'OTRO';

  @ApiPropertyOptional()
  @IsUUID()
  @IsOptional()
  referencia_id?: string;

  @ApiPropertyOptional()
  @IsUUID()
  @IsOptional()
  tercero_id?: string;

  @ApiProperty({ example: 'Pago Factura FAC-1001 Proveedor SAS' })
  @IsString()
  @IsNotEmpty()
  descripcion: string;

  @ApiPropertyOptional()
  @IsDateString()
  @IsOptional()
  fecha_vencimiento?: string;

  @ApiProperty({ example: 1000000 })
  @IsNumber()
  @Min(0.01)
  monto_programado: number;

  @ApiPropertyOptional({ example: 20000, description: 'Descuento financiero por pronto pago (421040)' })
  @IsNumber()
  @Min(0)
  @IsOptional()
  descuento_pronto_pago?: number;

  @ApiPropertyOptional()
  @IsUUID()
  @IsOptional()
  cuenta_gasto_o_pasivo_id?: string;
}

export class CreateProgramacionPagoDto {
  @ApiPropertyOptional()
  @IsUUID()
  @IsOptional()
  empresa_id?: string;

  @ApiProperty({ example: '2026-12-12' })
  @IsDateString()
  fecha_programada: string;

  @ApiProperty()
  @IsUUID()
  cuenta_banco_id: string;

  @ApiPropertyOptional({ example: 'TRANSFERENCIA' })
  @IsString()
  @IsOptional()
  metodo_pago?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  observaciones?: string;

  @ApiPropertyOptional()
  @IsBoolean()
  @IsOptional()
  enviar_a_aprobacion?: boolean;

  @ApiProperty({ type: [ProgramacionPagoLineaDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ProgramacionPagoLineaDto)
  lineas: ProgramacionPagoLineaDto[];
}

export class MotivoAccionProgramacionDto {
  @ApiPropertyOptional()
  @IsUUID()
  @IsOptional()
  empresa_id?: string;

  @ApiProperty({ example: 'Ajuste de flujo bancario / error en cuenta' })
  @IsString()
  @IsNotEmpty()
  motivo: string;
}
