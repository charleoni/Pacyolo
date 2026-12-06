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

export class CreateActivoFijoDto {
  @ApiProperty()
  @IsUUID()
  empresa_id: string;

  @ApiProperty({ example: 'AF-0001' })
  @IsString()
  @IsNotEmpty()
  codigo_placa: string;

  @ApiProperty({ example: 'Portátil Dell Latitude 5440' })
  @IsString()
  @IsNotEmpty()
  nombre: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  descripcion?: string;

  @ApiPropertyOptional({ description: 'ID de la categoría paramétrica de activo fijo' })
  @IsOptional()
  @IsUUID()
  categoria_id?: string;

  @ApiPropertyOptional({ example: 'EQUIPO_COMPUTO' })
  @IsOptional()
  @IsString()
  categoria?: string;

  @ApiPropertyOptional({ description: 'ID de la ubicación física paramétrica' })
  @IsOptional()
  @IsUUID()
  ubicacion_id?: string;

  @ApiPropertyOptional({ example: 'Oficina Principal — Piso 2' })
  @IsOptional()
  @IsString()
  ubicacion_fisica?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  centro_costo_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  proveedor_id?: string;

  @ApiPropertyOptional({ example: 'FE-9012' })
  @IsOptional()
  @IsString()
  factura_compra_ref?: string;

  @ApiProperty({ example: '2026-10-01' })
  @IsDateString()
  fecha_adquisicion: string;

  @ApiProperty({ example: '2026-10-01' })
  @IsDateString()
  fecha_inicio_depreciacion: string;

  @ApiProperty({ example: 5000000 })
  @IsNumber()
  @Min(1)
  costo_adquisicion: number;

  @ApiProperty({ example: 500000 })
  @IsNumber()
  @Min(0)
  valor_salvamento: number;

  @ApiProperty({ example: 60 })
  @IsInt()
  @Min(1)
  @Max(1200)
  vida_util_meses: number;

  @ApiProperty()
  @IsUUID()
  cuenta_activo_id: string;

  @ApiProperty()
  @IsUUID()
  cuenta_depreciacion_gasto_id: string;

  @ApiProperty()
  @IsUUID()
  cuenta_depreciacion_acumulada_id: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  contabilizar_alta?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  cuenta_contrapartida_alta_id?: string;
}

export class EjecutarDepreciacionMensualDto {
  @ApiProperty()
  @IsUUID()
  empresa_id: string;

  @ApiProperty({ example: 2026 })
  @IsInt()
  @Min(2000)
  @Max(2100)
  anio: number;

  @ApiProperty({ example: 10 })
  @IsInt()
  @Min(1)
  @Max(12)
  mes: number;

  @ApiProperty({ example: '2026-10-31' })
  @IsDateString()
  fecha_comprobante: string;
}

export class RegistrarDeterioroDto {
  @ApiProperty()
  @IsUUID()
  empresa_id: string;

  @ApiProperty({ example: '2026-10-31' })
  @IsDateString()
  fecha_movimiento: string;

  @ApiProperty({ example: 400000 })
  @IsNumber()
  @Min(1)
  valor_deterioro: number;

  @ApiProperty()
  @IsUUID()
  cuenta_gasto_deterioro_id: string;

  @ApiProperty()
  @IsUUID()
  cuenta_deterioro_acumulado_id: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  observaciones?: string;
}

export enum TipoBajaActivo {
  BAJA_OBSOLESCENCIA = 'BAJA_OBSOLESCENCIA',
  ENAJENACION_VENTA = 'ENAJENACION_VENTA',
}

export class RegistrarBajaActivoDto {
  @ApiProperty()
  @IsUUID()
  empresa_id: string;

  @ApiProperty({ enum: TipoBajaActivo })
  @IsEnum(TipoBajaActivo)
  tipo_baja: TipoBajaActivo;

  @ApiProperty({ example: '2026-10-31' })
  @IsDateString()
  fecha_baja: string;

  @ApiPropertyOptional({ example: 2500000 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  valor_venta?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  cuenta_ingreso_venta_o_banco_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  cuenta_perdida_baja_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  cuenta_utilidad_venta_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  tercero_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  observaciones?: string;
}

export class UpdateActivoFijoDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  codigo_placa?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  nombre?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  descripcion?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  categoria_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  categoria?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  ubicacion_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  ubicacion_fisica?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  centro_costo_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  proveedor_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  factura_compra_ref?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  fecha_adquisicion?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  fecha_inicio_depreciacion?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  costo_adquisicion?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  valor_salvamento?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1200)
  vida_util_meses?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  cuenta_activo_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  cuenta_depreciacion_gasto_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  cuenta_depreciacion_acumulada_id?: string;
}

export class AnularActivoDto {
  @ApiProperty()
  @IsUUID()
  empresa_id: string;

  @ApiProperty({ example: 'Error en digitación del alta antes de depreciar' })
  @IsString()
  @IsNotEmpty()
  motivo: string;
}

export class ReversarDepreciacionDto {
  @ApiProperty()
  @IsUUID()
  empresa_id: string;

  @ApiProperty({ example: 2026 })
  @IsInt()
  @Min(2000)
  @Max(2100)
  anio: number;

  @ApiProperty({ example: 10 })
  @IsInt()
  @Min(1)
  @Max(12)
  mes: number;

  @ApiProperty({ example: 'Reversión por activo faltante en el cierre mensual' })
  @IsString()
  @IsNotEmpty()
  motivo: string;
}
