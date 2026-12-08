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

@Entity({ name: 'inv_combos_componentes', schema: 'core' })
@Unique(['empresa_id', 'combo_articulo_id', 'componente_articulo_id'])
export class ComboComponente {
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
  combo_articulo_id: string;

  @ManyToOne(() => Articulo, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'combo_articulo_id' })
  combo_articulo?: Articulo;

  @Column({ type: 'uuid' })
  @Index()
  componente_articulo_id: string;

  @ManyToOne(() => Articulo, { eager: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'componente_articulo_id' })
  componente_articulo?: Articulo;

  @Column({ type: 'numeric', precision: 12, scale: 4, default: 1 })
  cantidad: number;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updated_at: Date;
}
