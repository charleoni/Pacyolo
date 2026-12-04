import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Unique,
  Index,
} from 'typeorm';
import { Empresa } from '../../empresas/entities/empresa.entity.js';

export enum TipoResultadoEjercicio {
  UTILIDAD = 'UTILIDAD',
  PERDIDA = 'PERDIDA',
  EQUILIBRIO = 'EQUILIBRIO',
}

export enum EstadoCierreEjercicio {
  EJECUTADO = 'EJECUTADO',
  REVERSADO = 'REVERSADO',
}

@Entity({ name: 'cont_cierres_ejercicio', schema: 'contabilidad' })
@Unique(['empresa_id', 'anio'])
@Index(['empresa_id', 'anio'])
export class CierreEjercicio {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  empresa_id: string;

  @ManyToOne(() => Empresa, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'empresa_id' })
  empresa: Empresa;

  @Column({ type: 'int' })
  anio: number;

  @Column({ type: 'uuid', nullable: true })
  asiento_cierre_id?: string | null;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  total_ingresos: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  total_gastos_costos: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  resultado_ejercicio: number;

  @Column({
    type: 'enum',
    enum: TipoResultadoEjercicio,
    default: TipoResultadoEjercicio.EQUILIBRIO,
  })
  tipo_resultado: TipoResultadoEjercicio;

  @Column({
    type: 'enum',
    enum: EstadoCierreEjercicio,
    default: EstadoCierreEjercicio.EJECUTADO,
  })
  estado: EstadoCierreEjercicio;

  @Column({ type: 'uuid', nullable: true })
  ejecutado_por?: string | null;

  @Column({ type: 'timestamptz' })
  ejecutado_at: Date;

  @Column({ type: 'text', nullable: true })
  observaciones?: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;
}
