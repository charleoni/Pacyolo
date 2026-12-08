import {
  IsUUID,
  IsString,
  IsOptional,
  IsNumber,
  IsEnum,
  IsDateString,
  IsArray,
  ValidateNested,
  Min,
  IsNotEmpty,
} from 'class-validator';
import { Type } from 'class-transformer';
import { MetodoRecaudo } from '../entities/recaudo-cxc.entity.js';

export class RegistrarRecaudoDto {
  @IsUUID()
  @IsNotEmpty()
  cuenta_por_cobrar_id: string;

  @IsUUID()
  @IsNotEmpty()
  cuenta_banco_id: string; // Cuenta auxiliar donde ingresa el dinero (1105xx Caja, 1110xx Banco)

  @IsNumber()
  @Min(0.01, { message: 'El monto de recaudo debe ser mayor a cero' })
  monto_recaudo: number;

  @IsNumber()
  @IsOptional()
  @Min(0, { message: 'El descuento por pronto pago no puede ser negativo' })
  descuento_pronto_pago?: number;

  @IsString()
  @IsNotEmpty()
  fecha_recaudo: string;

  @IsEnum(MetodoRecaudo)
  @IsOptional()
  metodo_recaudo?: MetodoRecaudo;

  @IsString()
  @IsOptional()
  referencia_transaccion?: string;

  @IsString()
  @IsOptional()
  glosa?: string;
}

export class CreateAnticipoClienteDto {
  @IsUUID()
  @IsNotEmpty()
  tercero_id: string;

  @IsUUID()
  @IsNotEmpty()
  cuenta_banco_id: string;

  @IsUUID()
  @IsOptional()
  cuenta_anticipo_id?: string; // Opcional 280505

  @IsDateString()
  @IsNotEmpty()
  fecha_anticipo: string;

  @IsNumber()
  @Min(1)
  monto: number;

  @IsString()
  @IsOptional()
  referencia_pago?: string;

  @IsString()
  @IsOptional()
  observaciones?: string;
}

export class CruzarAnticipoCxcDto {
  @IsUUID()
  @IsNotEmpty()
  cuenta_por_cobrar_id: string;

  @IsNumber()
  @Min(0.01)
  monto_aplicar: number;

  @IsDateString()
  @IsNotEmpty()
  fecha_cruce: string;
}

export class RecaudoMultipleAplicacionDto {
  @IsUUID()
  @IsNotEmpty()
  cuenta_por_cobrar_id: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0.01)
  monto_recaudo: number;

  @Type(() => Number)
  @IsNumber()
  @IsOptional()
  @Min(0)
  descuento_pronto_pago?: number;
}

export class RegistrarRecaudoMultipleDto {
  @IsUUID()
  @IsNotEmpty()
  tercero_id: string;

  @IsUUID()
  @IsNotEmpty()
  cuenta_banco_id: string;

  @IsString()
  @IsNotEmpty()
  fecha_recaudo: string;

  @IsEnum(MetodoRecaudo)
  @IsOptional()
  metodo_recaudo?: MetodoRecaudo;

  @IsString()
  @IsOptional()
  referencia_transaccion?: string;

  @IsString()
  @IsOptional()
  glosa?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => RecaudoMultipleAplicacionDto)
  aplicaciones: RecaudoMultipleAplicacionDto[];
}
