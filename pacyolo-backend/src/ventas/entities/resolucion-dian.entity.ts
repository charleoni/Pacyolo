import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Empresa } from '../../empresas/entities/empresa.entity.js';

export type TipoDocResolucionDian = 'FACTURA_VENTA' | 'TIQUETE_POS' | 'NOTA_CREDITO' | 'DOCUMENTO_SOPORTE';
export type AmbienteDianVenta = 'SIN_AUTORIZACION' | 'PRUEBAS_HABILITACION' | 'PRODUCCION';

@Entity({ name: 'ventas_resoluciones_dian', schema: 'contabilidad' })
@Index(['empresa_id', 'tipo_documento', 'activa'])
export class ResolucionDian {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  empresa_id: string;

  @ManyToOne(() => Empresa, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'empresa_id' })
  empresa?: Empresa;

  @Column({ type: 'varchar', length: 30, default: 'FACTURA_VENTA' })
  tipo_documento: TipoDocResolucionDian;

  @Column({ type: 'varchar', length: 15 })
  prefijo: string;

  @Column({ type: 'varchar', length: 60, default: 'SIN-AUTORIZACION-LOCAL' })
  numero_resolucion: string;

  @Column({ type: 'date' })
  fecha_resolucion: string;

  @Column({ type: 'date' })
  fecha_vigencia_desde: string;

  @Column({ type: 'date' })
  fecha_vigencia_hasta: string;

  @Column({ type: 'int', default: 1 })
  rango_desde: number;

  @Column({ type: 'int', default: 999999 })
  rango_hasta: number;

  @Column({ type: 'int', default: 0 })
  consecutivo_actual: number;

  @Column({ type: 'varchar', length: 150, nullable: true })
  clave_tecnica: string | null;

  @Column({ type: 'varchar', length: 120, nullable: true })
  software_id: string | null;

  @Column({ type: 'varchar', length: 20, nullable: true })
  software_pin: string | null;

  @Column({ type: 'varchar', length: 30, default: 'SIN_AUTORIZACION' })
  ambiente: AmbienteDianVenta;

  @Column({ type: 'boolean', default: true })
  activa: boolean;

  @Column({ type: 'boolean', default: false })
  predeterminada: boolean;

  @Column({ type: 'text', nullable: true })
  observaciones: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updated_at: Date;
}
