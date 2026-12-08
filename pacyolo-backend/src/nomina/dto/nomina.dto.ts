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
import { NivelRiesgoArl } from '../entities/nomina-maestros.entity.js';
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

  @ApiPropertyOptional({ example: 220 })
  @IsOptional()
  @IsNumber()
  @Min(160)
  @Max(260)
  horas_mensuales_jornada?: number;

  @ApiPropertyOptional({ example: 40 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  porcentaje_limite_no_salarial?: number;

  @ApiPropertyOptional({ example: 25 })
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  tope_ibc_smmlv?: number;

  @ApiPropertyOptional({ example: 30 })
  @IsOptional()
  @IsInt()
  @Min(28)
  @Max(31)
  dias_mes_comercial?: number;

  @ApiPropertyOptional({ example: 4 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  porcentaje_salud_empleado?: number;

  @ApiPropertyOptional({ example: 4 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  porcentaje_pension_empleado?: number;

  @ApiPropertyOptional({ example: 12 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  porcentaje_pension_empleador?: number;

  @ApiPropertyOptional({ example: 4 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  porcentaje_caja?: number;

  @ApiPropertyOptional({ example: 2 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  porcentaje_sena?: number;

  @ApiPropertyOptional({ example: 3 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  porcentaje_icbf?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  cuenta_sueldos_gasto_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  cuenta_gasto_ventas_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  cuenta_costo_operacion_id?: string;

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

  @ApiPropertyOptional({ example: '2', description: '1 = Producción, 2 = Pruebas/Habilitación' })
  @IsOptional()
  @IsString()
  dian_ambiente?: string;

  @ApiPropertyOptional({ example: 'NE' })
  @IsOptional()
  @IsString()
  dian_prefijo_ne?: string;

  @ApiPropertyOptional({ example: 'NA' })
  @IsOptional()
  @IsString()
  dian_prefijo_na?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  dian_software_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  dian_software_pin?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  dian_testset_id?: string;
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

  @ApiProperty({ example: 'TERMINO_INDEFINIDO' })
  @IsString()
  @IsNotEmpty()
  tipo_contrato: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  tipo_contrato_config_id?: string;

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

  @ApiPropertyOptional({ example: '2026-12-31' })
  @IsOptional()
  @IsDateString()
  fecha_fin_contrato?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  centro_costo_id?: string;

  @ApiPropertyOptional({ example: 'ADMIN', description: 'ADMIN | VENTAS | OPERACION' })
  @IsOptional()
  @IsString()
  area_contable?: string;

  @ApiPropertyOptional({ example: 'PRODUCTIVA', description: 'LECTIVA | PRODUCTIVA' })
  @IsOptional()
  @IsString()
  etapa_aprendizaje?: string;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(2)
  procedimiento_retefuente?: number;

  @ApiPropertyOptional({ example: 0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(50)
  porcentaje_retefuente_proc2?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  dependientes_economicos?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  deduccion_medicina_prepagada?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  deduccion_intereses_vivienda?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  aporte_voluntario_afc?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  dias_vacaciones_disfrutados?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  ultimo_corte_cesantias?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  ultimo_corte_prima?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  banco_pago_nombre?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  tipo_cuenta_pago?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  numero_cuenta_pago?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  codigo_banco_ach?: string;
}

export class UpdateNominaContratoDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  tipo_contrato?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  tipo_contrato_config_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  cargo?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  salario_basico?: number;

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

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  fecha_fin_contrato?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  centro_costo_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  area_contable?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  etapa_aprendizaje?: string;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(2)
  procedimiento_retefuente?: number;

  @ApiPropertyOptional({ example: 0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(50)
  porcentaje_retefuente_proc2?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  dependientes_economicos?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  deduccion_medicina_prepagada?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  deduccion_intereses_vivienda?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  aporte_voluntario_afc?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  dias_vacaciones_disfrutados?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  ultimo_corte_cesantias?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  ultimo_corte_prima?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  motivo_cambio?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  banco_pago_nombre?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  tipo_cuenta_pago?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  numero_cuenta_pago?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  codigo_banco_ach?: string;
}

export class NovedadConceptoInputDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  concepto_id?: string;

  @ApiProperty({ example: 'HED' })
  @IsString()
  @IsNotEmpty()
  codigo_concepto: string;

  @ApiPropertyOptional({ example: 4, description: 'Cantidad (ej. horas cuando el concepto es HORAS_FACTOR)' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  cantidad?: number;

  @ApiPropertyOptional({ example: 150000, description: 'Valor directo cuando el concepto es VALOR_FIJO' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  valor?: number;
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

  @ApiPropertyOptional({ type: [NovedadConceptoInputDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => NovedadConceptoInputDto)
  novedades_conceptos?: NovedadConceptoInputDto[];

  @ApiPropertyOptional({ example: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(30)
  dias_incapacidad_eps?: number;

  @ApiPropertyOptional({ example: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(30)
  dias_incapacidad_arl?: number;

  @ApiPropertyOptional({ example: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(30)
  dias_licencia_remunerada?: number;

  @ApiPropertyOptional({ example: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(30)
  dias_licencia_no_remunerada?: number;

  @ApiPropertyOptional({ example: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(30)
  dias_vacaciones_disfrutados?: number;

  @ApiPropertyOptional({ example: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(30)
  dias_vacaciones_compensados?: number;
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

  @ApiPropertyOptional({ example: 'RENUNCIA_VOLUNTARIA' })
  @IsOptional()
  @IsString()
  causal_retiro?: string;

  @ApiPropertyOptional({ example: 0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  promedio_variable?: number;

  @ApiPropertyOptional({ example: 0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(30)
  dias_salario_pendiente?: number;

  @ApiPropertyOptional({ example: 0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  otras_deducciones?: number;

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

export class CreateLibranzaPrestamoDto {
  @ApiProperty()
  @IsUUID()
  empresa_id: string;

  @ApiProperty()
  @IsUUID()
  contrato_id: string;

  @ApiPropertyOptional({ example: 'LIBRANZA' })
  @IsOptional()
  @IsString()
  codigo_concepto?: string;

  @ApiProperty({ example: 'Préstamo calamidad doméstica / Libranza Banco' })
  @IsString()
  @IsNotEmpty()
  descripcion: string;

  @ApiProperty({ example: 1200000 })
  @IsNumber()
  @Min(1)
  valor_total: number;

  @ApiProperty({ example: 200000 })
  @IsNumber()
  @Min(1)
  valor_cuota: number;

  @ApiProperty({ example: 6 })
  @IsInt()
  @Min(1)
  cuotas_totales: number;

  @ApiProperty({ example: '2026-12-01' })
  @IsDateString()
  fecha_inicio: string;
}

export class ContratoMasivoFilaDto {
  @ApiProperty({ example: '10203040' })
  @IsString()
  @IsNotEmpty()
  numero_identificacion: string;

  @ApiProperty({ example: 'CTR-1001' })
  @IsString()
  @IsNotEmpty()
  codigo_contrato: string;

  @ApiProperty({ example: 'TERMINO_INDEFINIDO' })
  @IsString()
  @IsNotEmpty()
  tipo_contrato: string;

  @ApiProperty({ example: 'Analista' })
  @IsString()
  @IsNotEmpty()
  cargo: string;

  @ApiProperty({ example: 2500000 })
  @IsNumber()
  @Min(1)
  salario_basico: number;

  @ApiProperty({ example: '2026-01-15' })
  @IsDateString()
  fecha_ingreso: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  fecha_fin_contrato?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  area_contable?: string;

  @ApiPropertyOptional({ enum: NivelRiesgoArl })
  @IsOptional()
  @IsEnum(NivelRiesgoArl)
  nivel_riesgo_arl?: NivelRiesgoArl;
}

export class ImportarContratosMasivoDto {
  @ApiProperty()
  @IsUUID()
  empresa_id: string;

  @ApiProperty({ type: [ContratoMasivoFilaDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ContratoMasivoFilaDto)
  contratos: ContratoMasivoFilaDto[];
}

export class CambiarEstadoLibranzaDto {
  @ApiProperty({ example: 'SUSPENDIDO' })
  @IsString()
  @IsNotEmpty()
  estado: string;
}

export class NovedadMasivaFilaDto {
  @ApiPropertyOptional({ example: '10203040' })
  @IsOptional()
  @IsString()
  numero_identificacion?: string;

  @ApiPropertyOptional({ example: 'CTR-0001' })
  @IsOptional()
  @IsString()
  codigo_contrato?: string;

  @ApiProperty({ example: 30 })
  @IsInt()
  @Min(0)
  @Max(30)
  dias_trabajados: number;

  @ApiPropertyOptional({ example: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(30)
  dias_incapacidad_eps?: number;

  @ApiPropertyOptional({ example: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(30)
  dias_incapacidad_arl?: number;

  @ApiPropertyOptional({ example: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(30)
  dias_licencia_remunerada?: number;

  @ApiPropertyOptional({ example: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(30)
  dias_licencia_no_remunerada?: number;

  @ApiPropertyOptional({ example: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(30)
  dias_vacaciones_disfrutados?: number;

  @ApiPropertyOptional({ example: 0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  horas_hed?: number;

  @ApiPropertyOptional({ example: 0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  horas_hen?: number;

  @ApiPropertyOptional({ example: 0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  horas_rn?: number;

  @ApiPropertyOptional({ example: 0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  comisiones?: number;

  @ApiPropertyOptional({ example: 0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  bono_no_salarial?: number;

  @ApiPropertyOptional({ example: 0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  otras_deducciones?: number;
}

export class ImportarNovedadesMasivoDto {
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

  @ApiProperty({ type: [NovedadMasivaFilaDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => NovedadMasivaFilaDto)
  filas: NovedadMasivaFilaDto[];
}

export class AnularNominaPeriodoDto {
  @ApiProperty()
  @IsUUID()
  empresa_id: string;

  @ApiProperty({ example: 'Error en captura de novedades del período' })
  @IsString()
  @IsNotEmpty()
  motivo: string;
}

export class NotaAjusteDianDto {
  @ApiProperty()
  @IsUUID()
  empresa_id: string;

  @ApiProperty({ example: 1, description: '1 = Reemplazar, 2 = Eliminar' })
  @IsInt()
  @Min(1)
  @Max(2)
  tipo_nota: number;

  @ApiPropertyOptional({ example: 'Corrección de comisiones reportadas en período' })
  @IsOptional()
  @IsString()
  motivo?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  devengado_nuevo?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  deducido_nuevo?: number;
}

export class TransmitirNominaDianDto {
  @ApiProperty()
  @IsUUID()
  empresa_id: string;

  @ApiPropertyOptional({ example: 'SIMULADO', description: 'SIMULADO | DIAN_REAL' })
  @IsOptional()
  @IsString()
  modo_transmision?: string;

  @ApiPropertyOptional({ description: 'Certificado PEM clave privada para firma real RSA-SHA256 XMLDSig (opcional)' })
  @IsOptional()
  @IsString()
  private_key_pem?: string;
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

export class EnviarDesprendiblesMasivoDto {
  @ApiProperty()
  @IsUUID()
  empresa_id: string;

  @ApiPropertyOptional({ type: [String], description: 'Opcional: IDs específicos de NominaDetalle a enviar; si se omite envía a todo el período.' })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  detalle_ids?: string[];
}
