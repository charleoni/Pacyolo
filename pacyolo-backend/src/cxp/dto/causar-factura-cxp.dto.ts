import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Min,
  ValidateNested,
} from 'class-validator';

export class LineaConceptoCxpDto {
  @ApiProperty({ example: 'COMPRA_INVENTARIO' })
  @IsString()
  @IsNotEmpty()
  codigo_concepto: string;

  @ApiProperty({ example: 1000000 })
  @IsNumber()
  @Min(0.01)
  subtotal: number;

  @ApiPropertyOptional({ example: 'Mercancía lote principal' })
  @IsString()
  @IsOptional()
  descripcion?: string;
}

export class CausarFacturaCxpDto {
  @ApiProperty({ description: 'ID de la empresa (Tenant)' })
  @IsUUID()
  @IsNotEmpty()
  empresa_id: string;

  @ApiProperty({ description: 'ID del proveedor (Tercero)' })
  @IsUUID()
  @IsNotEmpty()
  tercero_id: string;

  @ApiProperty({
    example: 'COMPRA_INVENTARIO',
    description: 'Código del concepto operativo en cont_plantillas_mapeo (ej: COMPRA_INVENTARIO, SERVICIOS_ASEO_VIGILANCIA, HONORARIOS_PROFESIONALES)',
  })
  @IsString()
  @IsNotEmpty()
  codigo_concepto: string;

  @ApiProperty({ example: 'FAC-9842', description: 'Número de factura o documento de soporte emitido por el proveedor' })
  @IsString()
  @IsNotEmpty()
  numero_factura_proveedor: string;

  @ApiProperty({ example: '2026-10-17', description: 'Fecha de emisión de la factura (YYYY-MM-DD)' })
  @IsDateString()
  @IsNotEmpty()
  fecha_emision: string;

  @ApiProperty({ example: '2026-11-17', description: 'Fecha límite de pago acordada con el proveedor (YYYY-MM-DD)' })
  @IsDateString()
  @IsNotEmpty()
  fecha_vencimiento: string;

  @ApiProperty({ example: 2500000, description: 'Subtotal antes de IVA y retenciones' })
  @IsNumber()
  @Min(0.01)
  subtotal: number;

  @ApiPropertyOptional({
    type: [String],
    example: ['IVA_19_DESCONTABLE', 'RETE_COMPRAS_2.5', 'RETEICA_BOGOTA_9.66'],
    description: 'Sobrescribir reglas de impuestos aplicables. Si se omite, toma las reglas por defecto de la plantilla.',
  })
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  reglas_impuestos_codigos?: string[];

  @ApiPropertyOptional({ example: 475000, description: 'IVA exacto calculado por línea desde OC o Entrada de Almacén (sobrescribe tarifa plana IVA)' })
  @IsNumber()
  @Min(0)
  @IsOptional()
  iva_explicito?: number;

  @ApiPropertyOptional({ description: 'Si la recepción previa contabilizó Pasivo Puente (220595/233595), reclasifica ese monto al causar la factura definitiva' })
  @IsNumber()
  @Min(0)
  @IsOptional()
  pasivo_puente_reclasificar?: number;

  @ApiPropertyOptional({ description: 'Marca si el documento causado es Documento Soporte DIAN a No Obligado a Facturar (Res. 000167)' })
  @IsBoolean()
  @IsOptional()
  es_documento_soporte?: boolean;

  @ApiPropertyOptional({ description: 'Referencia al catálogo parametrizable TipoPasivoObligacion' })
  @IsUUID()
  @IsOptional()
  tipo_pasivo_id?: string;

  @ApiPropertyOptional({ example: 'DS-0001', description: 'Consecutivo de Documento Soporte DIAN' })
  @IsString()
  @IsOptional()
  numero_documento_soporte?: string;

  @ApiPropertyOptional({
    type: [LineaConceptoCxpDto],
    description: 'Líneas multi-concepto tributario dentro de una misma factura (ej. bienes + servicios/fletes)',
  })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => LineaConceptoCxpDto)
  @IsOptional()
  lineas_concepto?: LineaConceptoCxpDto[];

  @ApiPropertyOptional({ example: 'Compra de mercancía para sucursal principal', description: 'Observación o glosa general' })
  @IsString()
  @IsOptional()
  glosa?: string;
}
