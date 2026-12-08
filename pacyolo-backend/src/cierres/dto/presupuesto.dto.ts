import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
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

export class PresupuestoLineaDto {
  @ApiProperty()
  @IsUUID()
  cuenta_id: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  centro_costo_id?: string;

  @Type(() => Number) @IsNumber() @Min(0) mes_01: number = 0;
  @Type(() => Number) @IsNumber() @Min(0) mes_02: number = 0;
  @Type(() => Number) @IsNumber() @Min(0) mes_03: number = 0;
  @Type(() => Number) @IsNumber() @Min(0) mes_04: number = 0;
  @Type(() => Number) @IsNumber() @Min(0) mes_05: number = 0;
  @Type(() => Number) @IsNumber() @Min(0) mes_06: number = 0;
  @Type(() => Number) @IsNumber() @Min(0) mes_07: number = 0;
  @Type(() => Number) @IsNumber() @Min(0) mes_08: number = 0;
  @Type(() => Number) @IsNumber() @Min(0) mes_09: number = 0;
  @Type(() => Number) @IsNumber() @Min(0) mes_10: number = 0;
  @Type(() => Number) @IsNumber() @Min(0) mes_11: number = 0;
  @Type(() => Number) @IsNumber() @Min(0) mes_12: number = 0;
}

export class CreatePresupuestoDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  empresa_id?: string;

  @ApiProperty({ example: 'PPTO-2026-ADM' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  codigo: string;

  @ApiProperty({ example: 'Presupuesto Operativo Administración 2026' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(180)
  nombre: string;

  @ApiProperty({ example: 2026 })
  @Type(() => Number)
  @IsInt()
  @Min(2000)
  @Max(2100)
  anio: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  centro_costo_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  observaciones?: string;

  @ApiProperty({ type: [PresupuestoLineaDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PresupuestoLineaDto)
  lineas: PresupuestoLineaDto[];
}

export class UpdatePresupuestoDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(180)
  nombre?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  centro_costo_id?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  observaciones?: string;

  @ApiPropertyOptional({ type: [PresupuestoLineaDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PresupuestoLineaDto)
  lineas?: PresupuestoLineaDto[];
}

export class ClonarPresupuestoDto {
  @ApiProperty({ example: 2027 })
  @Type(() => Number)
  @IsInt()
  @Min(2000)
  @Max(2100)
  nuevo_anio: number;

  @ApiProperty({ example: 'PPTO-2027-ADM' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  nuevo_codigo: string;

  @ApiPropertyOptional({ example: 'Presupuesto 2027 (+6% IPC)' })
  @IsOptional()
  @IsString()
  @MaxLength(180)
  nuevo_nombre?: string;

  @ApiPropertyOptional({ example: 6, description: 'Porcentaje de incremento o reducción (-100 a 500)' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(-100)
  @Max(500)
  porcentaje_variacion?: number;
}
