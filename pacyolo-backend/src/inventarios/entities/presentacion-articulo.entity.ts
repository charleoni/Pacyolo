import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  Unique,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Empresa } from '../../empresas/entities/empresa.entity.js';
import { Articulo } from './articulo.entity.js';

@Entity({ name: 'inv_presentaciones', schema: 'core' })
@Unique(['empresa_id', 'articulo_id', 'nombre'])
@Index(['empresa_id', 'codigo_barras'])
export class PresentacionArticulo {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  empresa_id: string;

  @ManyToOne(() => Empresa, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'empresa_id' })
  empresa?: Empresa;

  @Column({ type: 'uuid' })
  @Index()
  articulo_id: string;

  @ManyToOne(() => Articulo, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'articulo_id' })
  articulo?: Articulo;

  @Column({ type: 'varchar', length: 80 })
  nombre: string; // Ej: 'Caja x12', 'Six-Pack', 'Medio Metro (0.5m)', 'Libra'

  @Column({ type: 'varchar', length: 100, nullable: true })
  codigo_barras: string | null;

  @Column({ type: 'numeric', precision: 12, scale: 4, default: 1 })
  factor_conversion: number; // Unidades base descontadas por cada unidad vendida

  @Column({ type: 'numeric', precision: 14, scale: 2, default: 0 })
  precio_venta: number;

  @Column({ type: 'int', default: 1 })
  orden: number;

  @Column({ type: 'boolean', default: true })
  activo: boolean;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updated_at: Date;
}
