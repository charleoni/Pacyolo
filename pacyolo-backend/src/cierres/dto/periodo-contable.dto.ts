import { IsEnum, IsInt, IsOptional, IsString, IsUUID, Max, Min } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { EstadoPeriodo } from '../entities/periodo-contable.entity.js';

export class CambiarEstadoPeriodoDto {
  @ApiProperty({ description: 'ID de la empresa tenant' })
  @IsUUID()
  empresa_id: string;

  @ApiProperty({ description: 'Año fiscal (ej: 2026)', example: 2026 })
  @IsInt()
  @Min(2000)
  @Max(2100)
  anio: number;

  @ApiProperty({ description: 'Mes del período (1 a 12)', example: 10 })
  @IsInt()
  @Min(1)
  @Max(12)
  mes: number;

  @ApiProperty({ enum: EstadoPeriodo, description: 'Nuevo estado del período' })
  @IsEnum(EstadoPeriodo)
  estado: EstadoPeriodo;

  @ApiPropertyOptional({ description: 'Motivo de cierre, bloqueo o reapertura auditada' })
  @IsOptional()
  @IsString()
  motivo?: string;
}

export class CerrarMensualDto {
  @ApiProperty({ description: 'ID de la empresa tenant' })
  @IsUUID()
  empresa_id: string;

  @ApiProperty({ description: 'Año fiscal (ej: 2026)', example: 2026 })
  @IsInt()
  @Min(2000)
  @Max(2100)
  anio: number;

  @ApiProperty({ description: 'Mes del período (1 a 12)', example: 10 })
  @IsInt()
  @Min(1)
  @Max(12)
  mes: number;

  @ApiPropertyOptional({ description: 'Observación o motivo del cierre mensual' })
  @IsOptional()
  @IsString()
  motivo?: string;
}

export class EjecutarCierreAnualDto {
  @ApiProperty({ description: 'ID de la empresa tenant' })
  @IsUUID()
  empresa_id: string;

  @ApiProperty({ description: 'Año fiscal a cerrar (ej: 2026)', example: 2026 })
  @IsInt()
  @Min(2000)
  @Max(2100)
  anio: number;

  @ApiPropertyOptional({ description: 'Observaciones del cierre anual NIIF' })
  @IsOptional()
  @IsString()
  observaciones?: string;
}
