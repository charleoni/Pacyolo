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
import { Bodega } from '../../parametros/entities/bodega.entity.js';

@Entity({ name: 'inv_lotes', schema: 'core' })
@Unique(['empresa_id', 'articulo_id', 'bodega_id', 'numero_lote'])
@Index(['empresa_id', 'fecha_vencimiento'])
@Index(['empresa_id', 'articulo_id', 'bodega_id'])
export class LoteArticulo {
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

  @ManyToOne(() => Articulo, { eager: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'articulo_id' })
  articulo?: Articulo;

  @Column({ type: 'uuid' })
  @Index()
  bodega_id: string;

  @ManyToOne(() => Bodega, { eager: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'bodega_id' })
  bodega?: Bodega;

  @Column({ type: 'varchar', length: 60 })
  numero_lote: string;

  @Column({ type: 'date' })
  fecha_ingreso: string;

  @Column({ type: 'date', nullable: true })
  fecha_vencimiento: string | null;

  @Column({ type: 'numeric', precision: 14, scale: 4, default: 0 })
  cantidad_inicial: number;

  @Column({ type: 'numeric', precision: 14, scale: 4, default: 0 })
  cantidad_disponible: number;

  @Column({ type: 'numeric', precision: 14, scale: 2, default: 0 })
  costo_unitario: number;

  @Column({ type: 'uuid', nullable: true })
  entrada_almacen_id: string | null;

  @Column({ type: 'text', nullable: true })
  observaciones: string | null;

  @Column({ type: 'boolean', default: true })
  activo: boolean;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updated_at: Date;
}
