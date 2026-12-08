import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDateString,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Min,
} from 'class-validator';

export class CrearNotaCreditoCxpDto {
  @ApiProperty()
  @IsUUID()
  @IsNotEmpty()
  empresa_id: string;

  @ApiProperty()
  @IsUUID()
  @IsNotEmpty()
  cuenta_por_pagar_id: string;

  @ApiProperty({ example: '2026-12-08' })
  @IsDateString()
  @IsNotEmpty()
  fecha_nota: string;

  @ApiProperty({ example: 500000 })
  @IsNumber()
  @Min(0.01)
  subtotal_reversado: number;

  @ApiPropertyOptional({ example: 95000 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  iva_reversado?: number;

  @ApiPropertyOptional({ example: 12500 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  retenciones_reversadas?: number;

  @ApiProperty({ example: 'Devolución parcial de mercancía averiada' })
  @IsString()
  @IsNotEmpty()
  motivo: string;

  @ApiPropertyOptional({ description: 'Cuenta PUC de inventario o gasto a acreditar (opcional)' })
  @IsOptional()
  @IsUUID()
  cuenta_credito_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  numero_nota?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  origen_sistema?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  origen_documento_id?: string;

  @ApiPropertyOptional({ description: 'Asiento contable ya generado por módulo origen (ej. Inventarios)' })
  @IsOptional()
  @IsUUID()
  asiento_id_externo?: string;
}
