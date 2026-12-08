import {
  IsBoolean,
  IsDateString,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Min,
} from 'class-validator';
import { Transform } from 'class-transformer';

export class CreateCajaMayorDto {
  @IsString()
  @IsNotEmpty()
  codigo: string;

  @IsString()
  @IsNotEmpty()
  nombre: string;

  @IsUUID()
  @IsNotEmpty()
  cuenta_puc_id: string;

  @Transform(({ value }) => (!value || value === '' ? undefined : value))
  @IsOptional()
  @IsUUID()
  cajero_responsable_id?: string;

  @Transform(({ value }) => (!value || value === '' ? undefined : value))
  @IsOptional()
  @IsUUID()
  bodega_id?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  base_sugerida?: number;

  @IsOptional()
  @IsBoolean()
  activa?: boolean;
}

export class UpdateCajaMayorDto {
  @IsOptional()
  @IsString()
  nombre?: string;

  @Transform(({ value }) => (!value || value === '' ? undefined : value))
  @IsOptional()
  @IsUUID()
  cajero_responsable_id?: string;

  @Transform(({ value }) => (!value || value === '' ? undefined : value))
  @IsOptional()
  @IsUUID()
  bodega_id?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  base_sugerida?: number;

  @IsOptional()
  @IsBoolean()
  activa?: boolean;
}

export class AbrirTurnoCajaDto {
  @IsUUID()
  @IsNotEmpty()
  caja_mayor_id: string;

  @IsDateString()
  @IsNotEmpty()
  fecha_apertura: string;

  @IsNumber()
  @Min(0)
  base_inicial: number;
}

export class CerrarTurnoCajaDto {
  @IsDateString()
  @IsNotEmpty()
  fecha_cierre: string;

  @IsNumber()
  @Min(0)
  efectivo_contado: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  tarjeta_contada?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  transferencia_contada?: number;

  @IsOptional()
  @IsObject()
  desglose_denominaciones?: Record<string, number>;

  @IsOptional()
  @IsString()
  observaciones_cierre?: string;
}

export class CreateTrasladoFondoDto {
  @IsDateString()
  @IsNotEmpty()
  fecha_traslado: string;

  @IsUUID()
  @IsNotEmpty()
  cuenta_origen_id: string;

  @IsUUID()
  @IsNotEmpty()
  cuenta_destino_id: string;

  @IsNumber()
  @Min(1)
  monto: number;

  @IsOptional()
  @IsString()
  referencia?: string;

  @IsString()
  @IsNotEmpty()
  concepto: string;
}
