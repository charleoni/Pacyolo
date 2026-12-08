import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsDateString,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
} from 'class-validator';

export class CreateObligacionFinancieraDto {
  @ApiPropertyOptional()
  @IsUUID()
  @IsOptional()
  empresa_id?: string;

  @ApiProperty({ example: 'Crédito Capital de Trabajo Bancolombia' })
  @IsString()
  @IsNotEmpty()
  nombre_credito: string;

  @ApiPropertyOptional({ description: 'Referencia al catálogo parametrizable TipoPasivoObligacion' })
  @IsUUID()
  @IsOptional()
  tipo_pasivo_id?: string;

  @ApiProperty()
  @IsUUID()
  tercero_id: string;

  @ApiPropertyOptional({ description: 'Cuenta pasivo PUC 2105/2120 (opcional si el TipoPasivo tiene cuenta)' })
  @IsUUID()
  @IsOptional()
  cuenta_pasivo_id?: string;

  @ApiPropertyOptional({ description: 'Cuenta gasto intereses PUC 530520 (opcional si el TipoPasivo tiene cuenta)' })
  @IsUUID()
  @IsOptional()
  cuenta_interes_id?: string;

  @ApiProperty({ example: 50000000 })
  @IsNumber()
  @Min(1)
  monto_capital_inicial: number;

  @ApiProperty({ example: 1.4, description: 'Tasa de interés mensual en porcentaje (ej: 1.4 = 1.4% M.V.)' })
  @IsNumber()
  @Min(0)
  @Max(20)
  tasa_interes_mensual: number;

  @ApiProperty({ example: 24 })
  @IsInt()
  @Min(1)
  @Max(360)
  plazo_meses: number;

  @ApiProperty({ example: '2026-12-01' })
  @IsDateString()
  fecha_desembolso: string;

  @ApiPropertyOptional({ description: 'Cuenta bancaria donde ingresó el desembolso si se contabiliza apertura' })
  @IsUUID()
  @IsOptional()
  cuenta_banco_desembolso_id?: string;

  @ApiPropertyOptional()
  @IsBoolean()
  @IsOptional()
  contabilizar_desembolso?: boolean;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  observaciones?: string;
}

export class PagarCuotaObligacionDto {
  @ApiPropertyOptional()
  @IsUUID()
  @IsOptional()
  empresa_id?: string;

  @ApiProperty({ example: '2026-12-15' })
  @IsDateString()
  fecha_pago: string;

  @ApiProperty()
  @IsUUID()
  cuenta_banco_id: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  referencia_pago?: string;
}

export class AnularObligacionDto {
  @ApiPropertyOptional()
  @IsUUID()
  @IsOptional()
  empresa_id?: string;

  @ApiProperty({ example: 'Registro inicial erróneo sin cuotas pagadas' })
  @IsString()
  @IsNotEmpty()
  motivo: string;
}
