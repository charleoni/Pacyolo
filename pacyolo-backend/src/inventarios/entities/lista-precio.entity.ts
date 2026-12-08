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
import { Articulo } from './articulo.entity.js';

export type CanalListaPrecio = 'POS' | 'B2B' | 'MAYORISTA' | 'VIP' | 'E_COMMERCE';

@Entity({ name: 'inv_listas_precios', schema: 'core' })
@Unique(['empresa_id', 'codigo'])
@Index(['empresa_id', 'activa'])
export class ListaPrecio {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  empresa_id: string;

  @ManyToOne(() => Empresa, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'empresa_id' })
  empresa?: Empresa;

  @Column({ type: 'varchar', length: 30 })
  codigo: string; // Ej: 'LP-MAYOR', 'LP-VIP', 'LP-POS'

  @Column({ type: 'varchar', length: 120 })
  nombre: string;

  @Column({ type: 'varchar', length: 30, default: 'B2B' })
  canal: CanalListaPrecio;

  @Column({ type: 'text', nullable: true })
  descripcion: string | null;

  @Column({ type: 'numeric', precision: 6, scale: 2, default: 0 })
  porcentaje_ajuste_global: number; // Ej: -10 para 10% descuento automático si no hay ítem específico

  @Column({ type: 'boolean', default: true })
  activa: boolean;

  @Column({ type: 'boolean', default: false })
  predeterminada: boolean;

  @OneToMany(() => ListaPrecioItem, (it) => it.lista_precio, { cascade: true })
  items?: ListaPrecioItem[];

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updated_at: Date;
}

@Entity({ name: 'inv_listas_precios_items', schema: 'core' })
@Unique(['lista_precio_id', 'articulo_id', 'cantidad_minima'])
export class ListaPrecioItem {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  lista_precio_id: string;

  @ManyToOne(() => ListaPrecio, (lp) => lp.items, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'lista_precio_id' })
  lista_precio?: ListaPrecio;

  @Column({ type: 'uuid' })
  @Index()
  articulo_id: string;

  @ManyToOne(() => Articulo, { eager: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'articulo_id' })
  articulo?: Articulo;

  @Column({ type: 'numeric', precision: 12, scale: 4, default: 1 })
  cantidad_minima: number; // Permite precios escalonados por volumen (1+, 12+, 50+)

  @Column({ type: 'numeric', precision: 14, scale: 2 })
  precio_unitario: number;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updated_at: Date;
}
