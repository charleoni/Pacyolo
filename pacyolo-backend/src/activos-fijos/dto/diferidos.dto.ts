import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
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
} from 'class-validator';
import { TipoDiferido } from '../entities/diferido-amortizable.entity.js';

export class CreateDiferidoDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  empresa_id?: string;

  @ApiProperty({ example: 'DIF-SEG-2026-01' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  codigo: string;

  @ApiProperty({ example: 'Póliza Todo Riesgo Anual 2026' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(180)
  nombre: string;

  @ApiPropertyOptional({ enum: TipoDiferido })
  @IsOptional()
  @IsEnum(TipoDiferido)
  tipo_diferido?: TipoDiferido;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  descripcion?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  tercero_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  centro_costo_id?: string;

  @ApiProperty({ example: '2026-01-01' })
  @IsDateString()
  fecha_inicio_amortizacion: string;

  @ApiProperty({ example: 12000000 })
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  valor_total: number;

  @ApiProperty({ example: 12 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(360)
  plazo_meses: number;

  @ApiProperty({ description: 'Cuenta auxiliar Grupo 17 (1705/1710)' })
  @IsUUID()
  cuenta_diferido_id: string;

  @ApiProperty({ description: 'Cuenta auxiliar de gasto amortización (51xx/52xx)' })
  @IsUUID()
  cuenta_gasto_id: string;

  @ApiPropertyOptional({ description: 'Cuenta contrapartida si se contabiliza el alta ahora (1110/2335)' })
  @IsOptional()
  @IsUUID()
  cuenta_contrapartida_alta_id?: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  contabilizar_alta?: boolean;
}

export class UpdateDiferidoDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(180)
  nombre?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  descripcion?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  centro_costo_id?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  cuenta_gasto_id?: string;
}

export class EjecutarAmortizacionMesDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  empresa_id?: string;

  @ApiProperty({ example: 2026 })
  @Type(() => Number)
  @IsInt()
  @Min(2000)
  @Max(2100)
  anio: number;

  @ApiProperty({ example: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(12)
  mes: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  fecha_contabilizacion?: string;
}

export class ReversarAmortizacionMesDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  empresa_id?: string;

  @ApiProperty({ example: 2026 })
  @Type(() => Number)
  @IsInt()
  @Min(2000)
  @Max(2100)
  anio: number;

  @ApiProperty({ example: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(12)
  mes: number;

  @ApiProperty({ example: 'Corrección de fecha o centro de costos' })
  @IsString()
  @IsNotEmpty()
  motivo: string;
}
