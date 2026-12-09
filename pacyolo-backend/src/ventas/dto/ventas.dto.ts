import {
  IsUUID,
  IsString,
  IsOptional,
  IsNumber,
  IsBoolean,
  IsInt,
  IsEnum,
  IsArray,
  ValidateNested,
  Min,
  IsNotEmpty,
} from 'class-validator';
import { Type } from 'class-transformer';
import { TipoFacturaVenta, CondicionPagoVenta } from '../entities/factura-venta.entity.js';
import { MotivoNotaCredito, TipoReembolsoNotaCredito } from '../entities/nota-credito-venta.entity.js';
import { ConceptoNotaDebitoVenta } from '../entities/nota-debito-venta.entity.js';

export class PagoMixtoDto {
  @IsString()
  @IsNotEmpty()
  medio: string; // EFECTIVO, BANCOS, CREDITO

  @IsNumber()
  @Min(0.01)
  monto: number;

  @IsUUID()
  @IsOptional()
  cuenta_id?: string;
}

export class CreateFacturaVentaLineaDto {
  @IsUUID()
  @IsNotEmpty()
  articulo_id: string;

  @IsUUID()
  @IsOptional()
  bodega_id?: string;

  @IsNumber()
  @Min(0.0001, { message: 'La cantidad debe ser mayor a cero' })
  cantidad: number;

  @IsNumber()
  @Min(0, { message: 'El precio unitario no puede ser negativo' })
  precio_unitario: number;

  @IsNumber()
  @IsOptional()
  @Min(0)
  porcentaje_descuento?: number;

  @IsNumber()
  @IsOptional()
  @Min(0)
  tarifa_iva?: number;

  @IsNumber()
  @IsOptional()
  @Min(0)
  tarifa_inc?: number;

  @IsUUID()
  @IsOptional()
  presentacion_id?: string;

  @IsString()
  @IsOptional()
  nota_linea?: string;
}

export class CreateFacturaVentaDto {
  @IsUUID()
  @IsNotEmpty()
  cliente_id: string;

  @IsEnum(TipoFacturaVenta)
  @IsOptional()
  tipo_documento?: TipoFacturaVenta;

  @IsString()
  @IsNotEmpty()
  fecha_emision: string;

  @IsString()
  @IsNotEmpty()
  fecha_vencimiento: string;

  @IsEnum(CondicionPagoVenta)
  @IsOptional()
  condicion_pago?: CondicionPagoVenta;

  @IsString()
  @IsOptional()
  medio_pago?: string;

  @IsNumber()
  @IsOptional()
  @Min(0)
  propina?: number;

  @IsNumber()
  @IsOptional()
  @Min(0)
  retefuente?: number;

  @IsNumber()
  @IsOptional()
  @Min(0)
  reteica?: number;

  @IsNumber()
  @IsOptional()
  @Min(0)
  reteiva?: number;

  @IsString()
  @IsOptional()
  observaciones?: string;

  @IsUUID()
  @IsOptional()
  cuenta_recaudo_id?: string;

  @IsUUID()
  @IsOptional()
  caja_mayor_id?: string;

  @IsUUID()
  @IsOptional()
  turno_caja_id?: string;

  @IsNumber()
  @IsOptional()
  @Min(0)
  monto_recibido?: number;

  @IsUUID()
  @IsOptional()
  cuenta_espera_id?: string;

  @IsUUID()
  @IsOptional()
  resolucion_dian_id?: string;

  @IsUUID()
  @IsOptional()
  lista_precio_id?: string;

  @IsUUID()
  @IsOptional()
  documento_b2b_origen_id?: string;

  @IsBoolean()
  @IsOptional()
  reutilizar_salida_remision?: boolean;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateFacturaVentaLineaDto)
  lineas: CreateFacturaVentaLineaDto[];

  @IsArray()
  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => PagoMixtoDto)
  pagos_mixtos?: PagoMixtoDto[];
}

export class CreateNotaCreditoLineaDto {
  @IsUUID()
  @IsNotEmpty()
  articulo_id: string;

  @IsUUID()
  @IsOptional()
  bodega_id?: string;

  @IsNumber()
  @Min(0.0001, { message: 'La cantidad a devolver debe ser mayor a cero' })
  cantidad: number;

  @IsNumber()
  @Min(0)
  precio_unitario: number;

  @IsNumber()
  @IsOptional()
  @Min(0)
  tarifa_iva?: number;

  @IsNumber()
  @IsOptional()
  @Min(0)
  tarifa_inc?: number;

  @IsUUID()
  @IsOptional()
  presentacion_id?: string;

  @IsString()
  @IsOptional()
  nota_linea?: string;
}

export class CreateNotaCreditoDto {
  @IsUUID()
  @IsNotEmpty()
  factura_id: string;

  @IsString()
  @IsNotEmpty()
  fecha_emision: string;

  @IsEnum(MotivoNotaCredito)
  motivo_dian: MotivoNotaCredito;

  @IsEnum(TipoReembolsoNotaCredito)
  tipo_reembolso: TipoReembolsoNotaCredito;

  @IsUUID()
  @IsOptional()
  cuenta_reembolso_id?: string;

  @IsString()
  @IsOptional()
  observaciones?: string;

  @IsUUID()
  @IsOptional()
  cuenta_recaudo_id?: string;

  @IsUUID()
  @IsOptional()
  caja_mayor_id?: string;

  @IsUUID()
  @IsOptional()
  turno_caja_id?: string;

  @IsNumber()
  @IsOptional()
  @Min(0)
  monto_recibido?: number;

  @IsUUID()
  @IsOptional()
  cuenta_espera_id?: string;

  @IsUUID()
  @IsOptional()
  resolucion_dian_id?: string;

  @IsUUID()
  @IsOptional()
  lista_precio_id?: string;

  @IsUUID()
  @IsOptional()
  documento_b2b_origen_id?: string;

  @IsBoolean()
  @IsOptional()
  reutilizar_salida_remision?: boolean;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateNotaCreditoLineaDto)
  lineas: CreateNotaCreditoLineaDto[];
}

export class UpsertPosCuentaEsperaDto {
  @IsUUID()
  @IsOptional()
  id?: string;

  @IsString()
  @IsNotEmpty()
  etiqueta: string;

  @IsString()
  @IsOptional()
  canal?: string;

  @IsUUID()
  @IsOptional()
  cliente_id?: string;

  @IsUUID()
  @IsOptional()
  bodega_id?: string;

  @IsUUID()
  @IsOptional()
  caja_mayor_id?: string;

  @Type(() => Number)
  @IsNumber()
  @IsOptional()
  @Min(0)
  propina?: number;

  @IsArray()
  lineas: any[];

  @IsString()
  @IsOptional()
  observaciones?: string;

  @Type(() => Number)
  @IsNumber()
  @IsOptional()
  @Min(0)
  total_estimado?: number;
}

export class CreateResolucionDianDto {
  @IsEnum(['FACTURA_VENTA', 'TIQUETE_POS', 'NOTA_CREDITO', 'DOCUMENTO_SOPORTE'])
  @IsOptional()
  tipo_documento?: 'FACTURA_VENTA' | 'TIQUETE_POS' | 'NOTA_CREDITO' | 'DOCUMENTO_SOPORTE';

  @IsString()
  @IsNotEmpty()
  prefijo: string;

  @IsString()
  @IsOptional()
  numero_resolucion?: string;

  @IsString()
  @IsNotEmpty()
  fecha_resolucion: string;

  @IsString()
  @IsNotEmpty()
  fecha_vigencia_desde: string;

  @IsString()
  @IsNotEmpty()
  fecha_vigencia_hasta: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  rango_desde: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  rango_hasta: number;

  @Type(() => Number)
  @IsInt()
  @IsOptional()
  @Min(0)
  consecutivo_actual?: number;

  @IsString()
  @IsOptional()
  clave_tecnica?: string;

  @IsString()
  @IsOptional()
  software_id?: string;

  @IsString()
  @IsOptional()
  software_pin?: string;

  @IsEnum(['SIN_AUTORIZACION', 'PRUEBAS_HABILITACION', 'PRODUCCION'])
  @IsOptional()
  ambiente?: 'SIN_AUTORIZACION' | 'PRUEBAS_HABILITACION' | 'PRODUCCION';

  @IsBoolean()
  @IsOptional()
  activa?: boolean;

  @IsBoolean()
  @IsOptional()
  predeterminada?: boolean;

  @IsString()
  @IsOptional()
  observaciones?: string;
}

export class CreateDocumentoB2BDto {
  @IsEnum(['COTIZACION', 'PEDIDO', 'REMISION'])
  tipo_documento: 'COTIZACION' | 'PEDIDO' | 'REMISION';

  @IsUUID()
  @IsNotEmpty()
  cliente_id: string;

  @IsUUID()
  @IsOptional()
  bodega_id?: string;

  @IsUUID()
  @IsOptional()
  documento_origen_id?: string;

  @IsUUID()
  @IsOptional()
  lista_precio_id?: string;

  @IsString()
  @IsNotEmpty()
  fecha_emision: string;

  @IsString()
  @IsNotEmpty()
  fecha_vencimiento: string;

  @IsString()
  @IsOptional()
  condicion_pago?: string;

  @IsString()
  @IsOptional()
  observaciones?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateFacturaVentaLineaDto)
  lineas: CreateFacturaVentaLineaDto[];
}

export class ConvertirDocumentoB2BDto {
  @IsEnum(['PEDIDO', 'REMISION', 'FACTURA_VENTA'])
  destino: 'PEDIDO' | 'REMISION' | 'FACTURA_VENTA';

  @IsString()
  @IsOptional()
  fecha_emision?: string;

  @IsString()
  @IsOptional()
  fecha_vencimiento?: string;

  @IsEnum(CondicionPagoVenta)
  @IsOptional()
  condicion_pago?: CondicionPagoVenta;

  @IsString()
  @IsOptional()
  medio_pago?: string;

  @IsUUID()
  @IsOptional()
  resolucion_dian_id?: string;

  @IsUUID()
  @IsOptional()
  cuenta_recaudo_id?: string;
}

export class CreateNotaDebitoDto {
  @IsUUID()
  @IsOptional()
  factura_id?: string;

  @IsUUID()
  cliente_id: string;

  @IsString()
  fecha_emision: string;

  @IsEnum(ConceptoNotaDebitoVenta)
  concepto: ConceptoNotaDebitoVenta;

  @IsString()
  @IsNotEmpty()
  observaciones: string;

  @Type(() => Number)
  @IsNumber()
  @Min(1)
  subtotal: number;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @IsOptional()
  porcentaje_iva?: number;

  @IsUUID()
  cuenta_ingreso_id: string;

  @IsUUID()
  @IsOptional()
  cuenta_iva_id?: string;
}
