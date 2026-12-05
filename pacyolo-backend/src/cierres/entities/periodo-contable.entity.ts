import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Unique,
  Index,
} from 'typeorm';
import { Empresa } from '../../empresas/entities/empresa.entity.js';

export enum EstadoPeriodo {
  ABIERTO = 'ABIERTO',
  CERRADO_MENSUAL = 'CERRADO_MENSUAL',
  BLOQUEADO_AUDITORIA = 'BLOQUEADO_AUDITORIA',
}

@Entity({ name: 'cont_periodos_contables', schema: 'contabilidad' })
@Unique(['empresa_id', 'anio', 'mes'])
@Index(['empresa_id', 'anio', 'mes'])
export class PeriodoContable {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  empresa_id: string;

  @ManyToOne(() => Empresa, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'empresa_id' })
  empresa: Empresa;

  @Column({ type: 'int' })
  anio: number;

  @Column({ type: 'int' })
  mes: number; // 1 a 12

  @Column({
    type: 'enum',
    enum: EstadoPeriodo,
    default: EstadoPeriodo.ABIERTO,
  })
  estado: EstadoPeriodo;

  @Column({ type: 'uuid', nullable: true })
  cerrado_por?: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  cerrado_at?: Date | null;

  @Column({ type: 'text', nullable: true })
  motivo_cierre_reapertura?: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updated_at: Date;
}
