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

@Entity({ name: 'act_categorias_activos', schema: 'core' })
@Unique(['empresa_id', 'codigo'])
export class CategoriaActivoFijo {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  empresa_id: string | null;

  @ManyToOne(() => Empresa, { nullable: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'empresa_id' })
  empresa?: Empresa | null;

  @Column({ type: 'varchar', length: 50 })
  codigo: string; // 'EQUIPO_COMPUTO', 'EQUIPO_OFICINA', etc.

  @Column({ type: 'varchar', length: 120 })
  nombre: string;

  @Column({ type: 'int', nullable: true })
  vida_util_sugerida_meses: number | null;

  @Column({ type: 'boolean', default: true })
  activo: boolean;

  @Column({ type: 'boolean', default: false })
  es_sistema: boolean;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updated_at: Date;
}
