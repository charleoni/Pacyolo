import { IsNotEmpty, IsOptional, IsString, IsBoolean, IsUUID, MaxLength, IsNumber, Min } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateTipoIdentificacionDto {
  @ApiPropertyOptional({ description: 'ID de la empresa tenant (null = global)' })
  @IsOptional()
  @IsUUID()
  empresa_id?: string;

  @ApiProperty({ example: 'NIT' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  codigo: string;

  @ApiProperty({ example: 'Número de Identificación Tributaria' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  nombre: string;

  @ApiPropertyOptional({ example: '31' })
  @IsOptional()
  @IsString()
  @MaxLength(10)
  codigo_dian?: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  aplica_digito_verificacion?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  activo?: boolean;
}

export class CreateTipoPersonaDto {
  @ApiPropertyOptional({ description: 'ID de la empresa tenant (null = global)' })
  @IsOptional()
  @IsUUID()
  empresa_id?: string;

  @ApiProperty({ example: 'JURIDICA' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  codigo: string;

  @ApiProperty({ example: 'Persona Jurídica' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  nombre: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  exige_razon_social?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  activo?: boolean;
}

export class CreateRegimenFiscalDto {
  @ApiPropertyOptional({ description: 'ID de la empresa tenant (null = global)' })
  @IsOptional()
  @IsUUID()
  empresa_id?: string;

  @ApiProperty({ example: 'RESPONSABLE_IVA' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  codigo: string;

  @ApiProperty({ example: 'Responsable de IVA (Común)' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  nombre: string;

  @ApiPropertyOptional({ example: 'O-13' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  codigo_responsabilidad_dian?: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  aplica_iva?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  activo?: boolean;
}

export class CreateClasificacionTerceroDto {
  @ApiPropertyOptional({ description: 'ID de la empresa tenant (null = global)' })
  @IsOptional()
  @IsUUID()
  empresa_id?: string;

  @ApiProperty({ example: 'CLIENTE' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  codigo: string;

  @ApiProperty({ example: 'Cliente Comercial' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  nombre: string;

  @ApiPropertyOptional({ example: '#10b981' })
  @IsOptional()
  @IsString()
  @MaxLength(7)
  color_badge?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  activo?: boolean;
}

export class CreateTipoComprobanteConfigDto {
  @ApiPropertyOptional({ description: 'ID de la empresa tenant (null = global)' })
  @IsOptional()
  @IsUUID()
  empresa_id?: string;

  @ApiProperty({ example: 'DIA' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(10)
  codigo: string;

  @ApiProperty({ example: 'Comprobante de Diario' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  nombre: string;

  @ApiPropertyOptional({ example: 'DIA-' })
  @IsOptional()
  @IsString()
  @MaxLength(10)
  prefijo?: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @IsNumber()
  @Min(1)
  consecutivo_inicial?: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  activo?: boolean;
}

export class CreateMetodoPagoDto {
  @ApiPropertyOptional({ description: 'ID de la empresa tenant (null = global)' })
  @IsOptional()
  @IsUUID()
  empresa_id?: string;

  @ApiProperty({ example: 'TRANSFERENCIA' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(30)
  codigo: string;

  @ApiProperty({ example: 'Transferencia Bancaria' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  nombre: string;

  @ApiPropertyOptional({ example: '47' })
  @IsOptional()
  @IsString()
  @MaxLength(10)
  codigo_dian?: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  exige_referencia?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  activo?: boolean;
}

export class CreateUnidadMedidaDto {
  @ApiPropertyOptional({ description: 'ID de la empresa tenant (null = global)' })
  @IsOptional()
  @IsUUID()
  empresa_id?: string;

  @ApiProperty({ example: 'UND' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(15)
  codigo: string;

  @ApiProperty({ example: 'Unidad' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  nombre: string;

  @ApiPropertyOptional({ example: '94' })
  @IsOptional()
  @IsString()
  @MaxLength(10)
  codigo_dian?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  activo?: boolean;
}

export class CreateCategoriaArticuloDto {
  @ApiPropertyOptional({ description: 'ID de la empresa tenant (null = global)' })
  @IsOptional()
  @IsUUID()
  empresa_id?: string;

  @ApiProperty({ example: 'MERCANCIA' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(30)
  codigo: string;

  @ApiProperty({ example: 'Mercancía para la Venta' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  nombre: string;

  @ApiPropertyOptional({ example: '143505' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  cuenta_inventario?: string;

  @ApiPropertyOptional({ example: '613505' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  cuenta_costo_venta?: string;

  @ApiPropertyOptional({ example: '513505' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  cuenta_gasto?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  activo?: boolean;
}

export class CreateBodegaDto {
  @ApiPropertyOptional({ description: 'ID de la empresa tenant (null = global)' })
  @IsOptional()
  @IsUUID()
  empresa_id?: string;

  @ApiProperty({ example: 'BOD-01' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(30)
  codigo: string;

  @ApiProperty({ example: 'Bodega Principal Central' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  nombre: string;

  @ApiPropertyOptional({ example: 'Carlos Pérez' })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  responsable?: string;

  @ApiPropertyOptional({ example: 'Zona Industrial Calle 10 # 45-20' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  direccion?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  activo?: boolean;
}

export class CreateTipoMovimientoDto {
  @ApiPropertyOptional({ description: 'ID de la empresa tenant (null = global)' })
  @IsOptional()
  @IsUUID()
  empresa_id?: string;

  @ApiProperty({ example: 'ENT_COMPRA' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(30)
  codigo: string;

  @ApiProperty({ example: 'Entrada por Compra / Recepción' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  nombre: string;

  @ApiPropertyOptional({ example: 'ENTRADA' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  naturaleza?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  afecta_costo_promedio?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  activo?: boolean;
}

export class CreateCategoriaActivoDto {
  @ApiPropertyOptional({ description: 'ID de la empresa tenant (null = global)' })
  @IsOptional()
  @IsUUID()
  empresa_id?: string;

  @ApiProperty({ example: 'EQUIPO_MEDICO' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  codigo: string;

  @ApiProperty({ example: 'Equipos Médicos y Científicos' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  nombre: string;

  @ApiPropertyOptional({ example: 60, description: 'Vida útil sugerida NIIF en meses' })
  @IsOptional()
  @IsNumber()
  @Min(1)
  vida_util_sugerida_meses?: number | null;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  activo?: boolean;
}

export class CreateUbicacionActivoDto {
  @ApiPropertyOptional({ description: 'ID de la empresa tenant (null = global)' })
  @IsOptional()
  @IsUUID()
  empresa_id?: string;

  @ApiProperty({ example: 'PISO-3-TI' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  codigo: string;

  @ApiProperty({ example: 'Oficina Principal — Piso 3 Tecnología' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  nombre: string;

  @ApiPropertyOptional({ example: 'Coordinador TI' })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  responsable?: string;

  @ApiPropertyOptional({ example: 'Cra 15 # 93-40 Piso 3' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  direccion?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  activo?: boolean;
}

export class CreateConceptoNominaDto {
  @ApiPropertyOptional({ description: 'ID de la empresa tenant (null = global)' })
  @IsOptional()
  @IsUUID()
  empresa_id?: string;

  @ApiProperty({ example: 'BONO_PROD' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  codigo: string;

  @ApiProperty({ example: 'Bonificación por Productividad' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  nombre: string;

  @ApiProperty({ example: 'DEVENGO', description: 'DEVENGO | DEDUCCION' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  naturaleza: string;

  @ApiPropertyOptional({ example: 'BONIFICACION' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  categoria_dian?: string;

  @ApiPropertyOptional({ example: 'Bonificaciones' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  codigo_dian?: string | null;

  @ApiPropertyOptional({ example: 'VALOR_FIJO', description: 'VALOR_FIJO | HORAS_FACTOR | PORCENTAJE_SALARIO | PORCENTAJE_IBC | FORMULA_SISTEMA' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  modo_calculo?: string;

  @ApiPropertyOptional({ example: 1.25 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  factor_porcentaje?: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  es_constitutivo_salario?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  afecta_ibc?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  afecta_retefuente?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  afecta_prestaciones?: boolean;

  @ApiPropertyOptional({ example: '510506' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  cuenta_puc_codigo?: string | null;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  activo?: boolean;
}

export class CreateTipoContratoNominaDto {
  @ApiPropertyOptional({ description: 'ID de la empresa tenant (null = global)' })
  @IsOptional()
  @IsUUID()
  empresa_id?: string;

  @ApiProperty({ example: 'TIEMPO_PARCIAL' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  codigo: string;

  @ApiProperty({ example: 'Contrato a Tiempo Parcial / Por Días' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  nombre: string;

  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  @IsString()
  @MaxLength(10)
  codigo_dian?: string | null;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  aplica_auxilio_transporte?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  aplica_prestaciones_sociales?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  aplica_vacaciones?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  cotiza_salud_empleado?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  cotiza_pension_empleado?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  cotiza_pension_empleador?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  cotiza_parafiscales?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  cotiza_arl?: boolean;

  @ApiPropertyOptional({ example: 8.5 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  porcentaje_salud_empleador?: number;

  @ApiPropertyOptional({ example: 100 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  factor_ibc_porcentaje?: number;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  salario_minimo_smmlv?: number;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  es_salario_integral_defecto?: boolean;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  requiere_fecha_fin?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  activo?: boolean;
}

export class UpdateEstadoParametroDto {
  @ApiProperty({ example: true })
  @IsBoolean()
  activo: boolean;
}

export class UpdateParametroDto {
  @ApiPropertyOptional()
  @IsOptional()
  empresa_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  en_uso?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  conteo_usos?: number;

  @ApiPropertyOptional({ example: 'NIT' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  codigo?: string;

  @ApiPropertyOptional({ example: 'Número de Identificación Tributaria' })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  nombre?: string;

  @ApiPropertyOptional({ example: '31' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  codigo_dian?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  aplica_digito_verificacion?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  exige_razon_social?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(20)
  codigo_responsabilidad_dian?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  aplica_iva?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(20)
  color_badge?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(10)
  prefijo?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  exige_referencia?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(20)
  cuenta_inventario?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(20)
  cuenta_costo_venta?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(20)
  cuenta_gasto?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(150)
  responsable?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  direccion?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(20)
  naturaleza?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  afecta_costo_promedio?: boolean;

  @ApiPropertyOptional({ example: 60 })
  @IsOptional()
  @IsNumber()
  @Min(1)
  vida_util_sugerida_meses?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(40)
  categoria_dian?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(30)
  modo_calculo?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  factor_porcentaje?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  es_constitutivo_salario?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  afecta_ibc?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  afecta_retefuente?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  afecta_prestaciones?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(20)
  cuenta_puc_codigo?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  aplica_auxilio_transporte?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  aplica_prestaciones_sociales?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  aplica_vacaciones?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  cotiza_salud_empleado?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  cotiza_pension_empleado?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  cotiza_pension_empleador?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  cotiza_parafiscales?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  cotiza_arl?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  porcentaje_salud_empleador?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  factor_ibc_porcentaje?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  salario_minimo_smmlv?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  es_salario_integral_defecto?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  requiere_fecha_fin?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(30)
  naturaleza_modulo?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(20)
  cuenta_pasivo_codigo?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(20)
  cuenta_gasto_o_interes_codigo?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(20)
  cuenta_puente_codigo?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(15)
  prefijo_documento?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  requiere_documento_soporte?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(30)
  modulo?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  monto_desde?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  monto_hasta?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(40)
  rol_aprobador_requerido?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  requiere_doble_aprobacion?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(30)
  tipo?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  presupuesto_mensual?: number;
}

export class CreateTipoPasivoObligacionDto {
  @ApiPropertyOptional({ description: 'ID de la empresa tenant (null = global)' })
  @IsOptional()
  @IsUUID()
  empresa_id?: string;

  @ApiProperty({ example: 'SERVICIOS_EXT' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  codigo: string;

  @ApiProperty({ example: 'Servicios Especializados por Pagar' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  nombre: string;

  @ApiPropertyOptional({ example: 'CXP' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  naturaleza_modulo?: string;

  @ApiPropertyOptional({ example: '233525' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  cuenta_pasivo_codigo?: string;

  @ApiPropertyOptional({ example: '513505' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  cuenta_gasto_o_interes_codigo?: string;

  @ApiPropertyOptional({ example: '220595' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  cuenta_puente_codigo?: string;

  @ApiPropertyOptional({ example: 'CAU' })
  @IsOptional()
  @IsString()
  @MaxLength(15)
  prefijo_documento?: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  requiere_documento_soporte?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  activo?: boolean;
}

export class CreateReglaAprobacionCompraDto {
  @ApiPropertyOptional({ description: 'ID de la empresa tenant (null = global)' })
  @IsOptional()
  @IsUUID()
  empresa_id?: string;

  @ApiProperty({ example: 'OC_NIVEL_GERENCIA' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  codigo: string;

  @ApiProperty({ example: 'Aprobación Compras > $5M' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  nombre: string;

  @ApiPropertyOptional({ example: 'COMPRAS_OC' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  modulo?: string;

  @ApiProperty({ example: 0 })
  @IsNumber()
  @Min(0)
  monto_desde: number;

  @ApiPropertyOptional({ example: 5000000 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  monto_hasta?: number | null;

  @ApiProperty({ example: 'ADMIN_EMPRESA' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  rol_aprobador_requerido: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  requiere_doble_aprobacion?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  activo?: boolean;
}

export class CreateCentroCostoDto {
  @ApiPropertyOptional({ description: 'ID de la empresa tenant (null = global)' })
  @IsOptional()
  @IsUUID()
  empresa_id?: string;

  @ApiProperty({ example: 'CC-SUC01' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(30)
  codigo: string;

  @ApiProperty({ example: 'Sucursal Principal / Mostrador' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  nombre: string;

  @ApiPropertyOptional({ example: 'OPERATIVO' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  tipo?: string;

  @ApiPropertyOptional({ example: 'Ana Gómez' })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  responsable?: string;

  @ApiPropertyOptional({ example: 5000000 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  presupuesto_mensual?: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  activo?: boolean;
}
