import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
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
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { TipoComprobante } from '../entities/asiento.entity.js';
import { FrecuenciaAsientoRecurrente } from '../entities/asiento-recurrente.entity.js';

export class RecurrenteLineaDto {
  @ApiProperty()
  @IsUUID()
  cuenta_id: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  tercero_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  centro_costo_id?: string;

  @ApiProperty({ example: 1500000 })
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  debito: number;

  @ApiProperty({ example: 0 })
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  credito: number;

  @ApiProperty({ example: 'Arrendamiento mensual oficina principal' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  glosa_detalle: string;
}

export class CreateAsientoRecurrenteDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  empresa_id?: string;

  @ApiProperty({ example: 'REC-ARR-01' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  codigo: string;

  @ApiProperty({ example: 'Causación Mensual Arriendo Sede' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(180)
  nombre: string;

  @ApiPropertyOptional({ enum: TipoComprobante, default: TipoComprobante.DIA })
  @IsOptional()
  @IsEnum(TipoComprobante)
  tipo_comprobante?: TipoComprobante;

  @ApiProperty({ example: 'Causación mensual contrato arrendamiento' })
  @IsString()
  @IsNotEmpty()
  glosa_plantilla: string;

  @ApiPropertyOptional({ enum: FrecuenciaAsientoRecurrente, default: FrecuenciaAsientoRecurrente.MENSUAL })
  @IsOptional()
  @IsEnum(FrecuenciaAsientoRecurrente)
  frecuencia?: FrecuenciaAsientoRecurrente;

  @ApiPropertyOptional({ example: 5 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(31)
  dia_ejecucion?: number;

  @ApiProperty({ example: '2026-12-05' })
  @IsDateString()
  proxima_fecha: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  fecha_fin?: string;

  @ApiProperty({ type: [RecurrenteLineaDto] })
  @IsArray()
  @ArrayMinSize(2)
  @ValidateNested({ each: true })
  @Type(() => RecurrenteLineaDto)
  lineas: RecurrenteLineaDto[];
}

export class UpdateAsientoRecurrenteDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(180)
  nombre?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  glosa_plantilla?: string;

  @ApiPropertyOptional({ enum: FrecuenciaAsientoRecurrente })
  @IsOptional()
  @IsEnum(FrecuenciaAsientoRecurrente)
  frecuencia?: FrecuenciaAsientoRecurrente;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(31)
  dia_ejecucion?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  proxima_fecha?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  fecha_fin?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  activo?: boolean;

  @ApiPropertyOptional({ type: [RecurrenteLineaDto] })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(2)
  @ValidateNested({ each: true })
  @Type(() => RecurrenteLineaDto)
  lineas?: RecurrenteLineaDto[];
}

export class EjecutarRecurrenteDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  empresa_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  fecha_contable?: string;
}
