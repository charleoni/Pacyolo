import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  Unique,
  ManyToOne,
  OneToMany,
  JoinColumn,
} from 'typeorm';
import { Empresa } from '../../empresas/entities/empresa.entity.js';
import { Tercero } from '../../terceros/entities/tercero.entity.js';
import { Bodega } from '../../parametros/entities/bodega.entity.js';
import { Articulo } from '../../inventarios/entities/articulo.entity.js';

export type TipoDocumentoB2B = 'COTIZACION' | 'PEDIDO' | 'REMISION';
export type EstadoDocumentoB2B = 'BORRADOR' | 'APROBADO' | 'CONVERTIDO' | 'ENTREGADA' | 'FACTURADO' | 'ANULADO';

@Entity({ name: 'ventas_documentos_b2b', schema: 'contabilidad' })
@Unique(['empresa_id', 'consecutivo'])
@Index(['empresa_id', 'tipo_documento', 'estado'])
export class DocumentoComercialB2B {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  empresa_id: string;

  @ManyToOne(() => Empresa, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'empresa_id' })
  empresa?: Empresa;

  @Column({ type: 'varchar', length: 20 })
  tipo_documento: TipoDocumentoB2B;

  @Column({ type: 'varchar', length: 40 })
  consecutivo: string; // COT-0001, PED-0001, REM-0001

  @Column({ type: 'uuid' })
  @Index()
  cliente_id: string;

  @ManyToOne(() => Tercero)
  @JoinColumn({ name: 'cliente_id' })
  cliente?: Tercero;

  @Column({ type: 'uuid', nullable: true })
  bodega_id: string | null;

  @ManyToOne(() => Bodega, { nullable: true })
  @JoinColumn({ name: 'bodega_id' })
  bodega?: Bodega | null;

  @Column({ type: 'uuid', nullable: true })
  documento_origen_id: string | null;

  @Column({ type: 'uuid', nullable: true })
  lista_precio_id: string | null;

  @Column({ type: 'uuid', nullable: true })
  factura_venta_id: string | null;

  @Column({ type: 'uuid', nullable: true })
  asiento_costo_id: string | null; // Para REMISION que despacha stock físicamente antes de facturar

  @Column({ type: 'date' })
  fecha_emision: string;

  @Column({ type: 'date' })
  fecha_vencimiento: string;

  @Column({ type: 'varchar', length: 20, default: 'CONTADO' })
  condicion_pago: string;

  @Column({ type: 'numeric', precision: 14, scale: 2, default: 0 })
  subtotal: number;

  @Column({ type: 'numeric', precision: 14, scale: 2, default: 0 })
  total_descuentos: number;

  @Column({ type: 'numeric', precision: 14, scale: 2, default: 0 })
  total_iva: number;

  @Column({ type: 'numeric', precision: 14, scale: 2, default: 0 })
  total_inc: number;

  @Column({ type: 'numeric', precision: 14, scale: 2, default: 0 })
  total: number;

  @Column({ type: 'numeric', precision: 14, scale: 2, default: 0 })
  costo_total_despachado: number;

  @Column({ type: 'varchar', length: 25, default: 'APROBADO' })
  estado: EstadoDocumentoB2B;

  @Column({ type: 'text', nullable: true })
  observaciones: string | null;

  @Column({ type: 'uuid', nullable: true })
  usuario_id: string | null;

  @Column({ type: 'varchar', length: 150, nullable: true })
  creado_por: string | null;

  @OneToMany(() => DocumentoComercialB2BLinea, (l) => l.documento, { cascade: true, eager: true })
  lineas: DocumentoComercialB2BLinea[];

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updated_at: Date;
}

@Entity({ name: 'ventas_documentos_b2b_lineas', schema: 'contabilidad' })
export class DocumentoComercialB2BLinea {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  documento_id: string;

  @ManyToOne(() => DocumentoComercialB2B, (d) => d.lineas, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'documento_id' })
  documento?: DocumentoComercialB2B;

  @Column({ type: 'uuid' })
  @Index()
  articulo_id: string;

  @ManyToOne(() => Articulo, { eager: true })
  @JoinColumn({ name: 'articulo_id' })
  articulo?: Articulo;

  @Column({ type: 'uuid', nullable: true })
  bodega_id: string | null;

  @Column({ type: 'uuid', nullable: true })
  presentacion_id: string | null;

  @Column({ type: 'varchar', length: 80, nullable: true })
  presentacion_nombre: string | null;

  @Column({ type: 'numeric', precision: 12, scale: 4 })
  cantidad: number;

  @Column({ type: 'numeric', precision: 14, scale: 2 })
  precio_unitario: number;

  @Column({ type: 'numeric', precision: 5, scale: 2, default: 0 })
  porcentaje_descuento: number;

  @Column({ type: 'numeric', precision: 5, scale: 2, default: 0 })
  tarifa_iva: number;

  @Column({ type: 'numeric', precision: 5, scale: 2, default: 0 })
  tarifa_inc: number;

  @Column({ type: 'numeric', precision: 14, scale: 2, default: 0 })
  subtotal: number;

  @Column({ type: 'numeric', precision: 14, scale: 2, default: 0 })
  total: number;

  @Column({ type: 'numeric', precision: 14, scale: 2, default: 0 })
  costo_unitario: number;

  @Column({ type: 'numeric', precision: 14, scale: 2, default: 0 })
  costo_total: number;

  @Column({ type: 'varchar', length: 200, nullable: true })
  nota_linea: string | null;
}
