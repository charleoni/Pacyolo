import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
} from 'class-validator';
import { ClaseCuenta, NaturalezaCuenta } from '../entities/puc.entity.js';

export class UpdatePucCuentaDto {
  @ApiPropertyOptional({ example: '11100503', description: 'Código contable (solo editable si no tiene movimientos ni subcuentas)' })
  @IsString()
  @IsOptional()
  @MaxLength(20)
  codigo?: string;

  @ApiPropertyOptional({ example: 'Banco Davivienda Cta Ahorros Empresarial' })
  @IsString()
  @IsOptional()
  @MaxLength(200)
  nombre?: string;

  @ApiPropertyOptional({ example: 8 })
  @IsInt()
  @Min(1)
  @IsOptional()
  nivel?: number;

  @ApiPropertyOptional({ enum: ClaseCuenta })
  @IsEnum(ClaseCuenta)
  @IsOptional()
  clase?: ClaseCuenta;

  @ApiPropertyOptional({ enum: NaturalezaCuenta })
  @IsEnum(NaturalezaCuenta)
  @IsOptional()
  naturaleza?: NaturalezaCuenta;

  @ApiPropertyOptional()
  @IsBoolean()
  @IsOptional()
  permite_movimiento?: boolean;

  @ApiPropertyOptional()
  @IsBoolean()
  @IsOptional()
  exige_tercero?: boolean;

  @ApiPropertyOptional()
  @IsBoolean()
  @IsOptional()
  exige_centro_costo?: boolean;

  @ApiPropertyOptional()
  @IsBoolean()
  @IsOptional()
  es_cuenta_banco?: boolean;

  @ApiPropertyOptional()
  @IsBoolean()
  @IsOptional()
  activo?: boolean;

  @ApiPropertyOptional({ description: 'ID de cuenta padre (null para raíz)' })
  @IsUUID()
  @IsOptional()
  parent_id?: string | null;
}
