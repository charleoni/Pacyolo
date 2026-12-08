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
  Min,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class UpsertMapeoExogenaDto {
  @ApiProperty()
  @IsUUID()
  empresa_id: string;

  @ApiProperty()
  @IsUUID()
  cuenta_id: string;

  @ApiProperty({ example: '1001' })
  @IsString()
  @IsNotEmpty()
  formato_dian: string;

  @ApiProperty({ example: '5004' })
  @IsString()
  @IsNotEmpty()
  concepto_dian: string;

  @ApiPropertyOptional({ example: 'DEBITO_NETO' })
  @IsOptional()
  @IsString()
  tipo_valor?: string;
}

export class LiquidarIva300Dto {
  @ApiProperty()
  @IsUUID()
  empresa_id: string;

  @ApiProperty({ example: 2026 })
  @IsInt()
  @Min(2020)
  @Max(2100)
  anio: number;

  @ApiProperty({ example: 5, description: 'Bimestre (1-6) o Cuatrimestre (1-3)' })
  @IsInt()
  @Min(1)
  @Max(6)
  periodo: number;

  @ApiProperty({ enum: ['BIMESTRAL', 'CUATRIMESTRAL'] })
  @IsEnum(['BIMESTRAL', 'CUATRIMESTRAL'])
  periodicidad: 'BIMESTRAL' | 'CUATRIMESTRAL';

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  contabilizar_cruce?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  fecha_cierre?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  cuenta_iva_por_pagar_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  cuenta_saldo_favor_id?: string;

  @ApiPropertyOptional({ example: 0, description: 'Saldo a favor período anterior a arrastrar (opcional; si se omite intenta arrastrar del período anterior)' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  saldo_favor_anterior?: number;
}

export class LiquidarRetefuente350Dto {
  @ApiProperty()
  @IsUUID()
  empresa_id: string;

  @ApiProperty({ example: 2026 })
  @IsInt()
  @Min(2020)
  @Max(2100)
  anio: number;

  @ApiProperty({ example: 10 })
  @IsInt()
  @Min(1)
  @Max(12)
  mes: number;

  @ApiPropertyOptional({ example: 0.4, description: 'Tarifa Autorretención Especial Renta (%) Decreto 2201' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(10)
  tarifa_autorretencion_especial?: number;

  @ApiPropertyOptional({ description: 'Solo calcula autorretención teórica si no hay saldo contabilizado en 236575' })
  @IsOptional()
  @IsBoolean()
  incluir_autorretencion_teorica_si_cero?: boolean;
}

export class LiquidarIcaDto {
  @ApiProperty()
  @IsUUID()
  empresa_id: string;

  @ApiProperty({ example: 2026 })
  @IsInt()
  @Min(2020)
  @Max(2100)
  anio: number;

  @ApiProperty({ example: 5 })
  @IsInt()
  @Min(1)
  @Max(12)
  periodo: number;

  @ApiProperty({ example: '11001' })
  @IsString()
  @IsNotEmpty()
  municipio_dane: string;

  @ApiProperty({ example: 9.66, description: 'Tarifa ICA en por mil (ej: 9.66 x 1000)' })
  @IsNumber()
  @Min(0)
  tarifa_por_mil: number;

  @ApiProperty({ enum: ['ICA', 'RETEICA'] })
  @IsEnum(['ICA', 'RETEICA'])
  tipo: 'ICA' | 'RETEICA';
}

export class LiquidarRenta110Dto {
  @ApiProperty()
  @IsUUID()
  empresa_id: string;

  @ApiProperty({ example: 2026 })
  @IsInt()
  @Min(2020)
  @Max(2100)
  anio: number;

  @ApiPropertyOptional({ example: 35 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(50)
  tarifa_renta?: number;

  @ApiPropertyOptional({ example: 0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  gastos_no_deducibles_adicionales?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  contabilizar_provision?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  fecha_provision?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  cuenta_gasto_renta_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  cuenta_pasivo_renta_id?: string;

  @ApiPropertyOptional({ example: 0, description: 'Anticipo de renta pagado en la declaración del año anterior' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  anticipo_renta_anio_anterior?: number;

  @ApiPropertyOptional({ example: 0, description: 'Saldo a favor renta año anterior imputado' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  saldo_favor_renta_anterior?: number;

  @ApiPropertyOptional({ example: 15, description: 'Tasa mínima de tributación depurada parametrizable (%)' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(50)
  ttd_minima_porcentaje?: number;
}

export class PagarDeclaracionDto {
  @ApiProperty()
  @IsUUID()
  empresa_id: string;

  @ApiProperty({ example: '2026-12-15' })
  @IsDateString()
  fecha_pago: string;

  @ApiProperty({ description: 'Cuenta bancaria o caja auxiliar PUC (1110/1105)' })
  @IsUUID()
  cuenta_banco_id: string;

  @ApiPropertyOptional({ description: 'Cuenta de pasivo tributario PUC a cancelar (opcional)' })
  @IsOptional()
  @IsUUID()
  cuenta_pasivo_id?: string;

  @ApiPropertyOptional({ example: 'PSE-DIAN-987654' })
  @IsOptional()
  @IsString()
  referencia_pago?: string;
}

export class AnularDeclaracionDto {
  @ApiProperty()
  @IsUUID()
  empresa_id: string;

  @ApiProperty({ example: 'Corrección antes de presentación DIAN' })
  @IsString()
  @IsNotEmpty()
  motivo: string;
}
