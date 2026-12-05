import {
  IsArray,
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
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { NivelRiesgoArl, TipoContratoLaboral } from '../entities/nomina-maestros.entity.js';
import { FrecuenciaNomina } from '../entities/nomina-liquidacion.entity.js';

export class UpsertParametroNominaDto {
  @ApiProperty()
  @IsUUID()
  empresa_id: string;

  @ApiProperty({ example: 2026 })
  @IsInt()
  @Min(2020)
  @Max(2100)
  anio: number;

  @ApiProperty({ example: 1423500 })
  @IsNumber()
  @Min(1)
  smmlv: number;

  @ApiProperty({ example: 200000 })
  @IsNumber()
  @Min(0)
  auxilio_transporte: number;

  @ApiProperty({ example: 49799 })
  @IsNumber()
  @Min(1)
  uvt: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  aplica_exoneracion_art_114_1?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  cuenta_sueldos_gasto_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  cuenta_aux_transporte_gasto_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  cuenta_aportes_gasto_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  cuenta_provisiones_gasto_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  cuenta_salarios_por_pagar_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  cuenta_aportes_por_pagar_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  cuenta_retefuente_laboral_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  cuenta_provisiones_pasivo_id?: string;
}

export class CreateNominaContratoDto {
  @ApiProperty()
  @IsUUID()
  empresa_id: string;

  @ApiProperty()
  @IsUUID()
  tercero_id: string;

  @ApiProperty({ example: 'CTR-0001' })
  @IsString()
  @IsNotEmpty()
  codigo_contrato: string;

  @ApiProperty({ enum: TipoContratoLaboral })
  @IsEnum(TipoContratoLaboral)
  tipo_contrato: TipoContratoLaboral;

  @ApiProperty({ example: 'Contador General' })
  @IsString()
  @IsNotEmpty()
  cargo: string;

  @ApiProperty({ example: 3500000 })
  @IsNumber()
  @Min(1)
  salario_basico: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  es_salario_integral?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  aplica_auxilio_transporte?: boolean;

  @ApiPropertyOptional({ enum: NivelRiesgoArl })
  @IsOptional()
  @IsEnum(NivelRiesgoArl)
  nivel_riesgo_arl?: NivelRiesgoArl;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  eps_nombre?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  afp_nombre?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  arl_nombre?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  caja_compensacion_nombre?: string;

  @ApiProperty({ example: '2026-01-01' })
  @IsDateString()
  fecha_ingreso: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  centro_costo_id?: string;
}

export class NovedadEmpleadoDto {
  @ApiProperty()
  @IsUUID()
  contrato_id: string;

  @ApiProperty({ example: 30 })
  @IsInt()
  @Min(1)
  @Max(30)
  dias_trabajados: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  horas_extras_diurnas_valor?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  horas_extras_nocturnas_valor?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  recargos_nocturnos_festivos_valor?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  comisiones_bonificaciones?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  otras_deducciones?: number;
}

export class LiquidarNominaDto {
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

  @ApiProperty({ example: 1 })
  @IsInt()
  @Min(1)
  @Max(2)
  numero_periodo: number;

  @ApiProperty({ enum: FrecuenciaNomina })
  @IsEnum(FrecuenciaNomina)
  frecuencia: FrecuenciaNomina;

  @ApiProperty({ example: '2026-10-01' })
  @IsDateString()
  fecha_inicio: string;

  @ApiProperty({ example: '2026-10-30' })
  @IsDateString()
  fecha_fin: string;

  @ApiProperty({ example: '2026-10-30' })
  @IsDateString()
  fecha_pago: string;

  @ApiPropertyOptional({ type: [NovedadEmpleadoDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => NovedadEmpleadoDto)
  novedades?: NovedadEmpleadoDto[];
}

export class PagarNominaDto {
  @ApiProperty()
  @IsUUID()
  empresa_id: string;

  @ApiProperty()
  @IsUUID()
  cuenta_banco_pago_id: string;

  @ApiProperty({ example: '2026-10-30' })
  @IsDateString()
  fecha_egreso: string;
}

export class LiquidarDefinitivaContratoDto {
  @ApiProperty()
  @IsUUID()
  empresa_id: string;

  @ApiProperty({ example: '2026-11-30' })
  @IsDateString()
  fecha_retiro: string;

  @ApiPropertyOptional({ example: 0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  indemnizacion?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  motivo_retiro?: string;
}

export class LiquidarPrimaSemestralDto {
  @ApiProperty()
  @IsUUID()
  empresa_id: string;

  @ApiProperty({ example: 2026 })
  @IsInt()
  @Min(2020)
  @Max(2100)
  anio: number;

  @ApiProperty({ example: 1, description: '1 = Primer semestre (Junio), 2 = Segundo semestre (Diciembre)' })
  @IsInt()
  @Min(1)
  @Max(2)
  semestre: number;

  @ApiProperty({ example: '2026-06-20' })
  @IsDateString()
  fecha_causacion: string;
}
