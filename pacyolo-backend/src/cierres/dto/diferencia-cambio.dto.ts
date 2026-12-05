import {
  IsArray,
  IsDateString,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class PartidaMonedaExtranjeraDto {
  @ApiProperty({ description: 'ID de la cuenta auxiliar PUC en moneda extranjera (ej. 111010, 130510, 221005)' })
  @IsUUID()
  cuenta_id: string;

  @ApiPropertyOptional({ description: 'ID del tercero si la cuenta exige tercero' })
  @IsOptional()
  @IsUUID()
  tercero_id?: string;

  @ApiProperty({ description: 'Saldo en moneda extranjera al cierre (ej: 5000 USD)', example: 5000 })
  @IsNumber()
  saldo_moneda_extranjera: number;

  @ApiPropertyOptional({ description: 'Descripción o referencia de la partida' })
  @IsOptional()
  @IsString()
  descripcion?: string;
}

export class DiferenciaCambioDto {
  @ApiProperty({ description: 'ID de la empresa tenant' })
  @IsUUID()
  empresa_id: string;

  @ApiProperty({ description: 'Año del ajuste', example: 2026 })
  @IsInt()
  @Min(2000)
  @Max(2100)
  anio: number;

  @ApiProperty({ description: 'Mes del ajuste (1 a 12)', example: 10 })
  @IsInt()
  @Min(1)
  @Max(12)
  mes: number;

  @ApiProperty({ description: 'Fecha contable del comprobante de ajuste (YYYY-MM-DD)', example: '2026-10-31' })
  @IsDateString()
  fecha_ajuste: string;

  @ApiProperty({ description: 'Código de moneda extranjera (ej: USD, EUR)', example: 'USD' })
  @IsString()
  moneda: string;

  @ApiProperty({ description: 'TRM oficial de cierre en COP', example: 4350.5 })
  @IsNumber()
  @Min(0.01)
  trm_cierre: number;

  @ApiProperty({ type: [PartidaMonedaExtranjeraDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PartidaMonedaExtranjeraDto)
  partidas: PartidaMonedaExtranjeraDto[];
}
