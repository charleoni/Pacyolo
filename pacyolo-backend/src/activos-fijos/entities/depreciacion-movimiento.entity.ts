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
import { ActivoFijo } from './activo-fijo.entity.js';

@Entity({ name: 'act_depreciaciones', schema: 'contabilidad' })
@Unique(['empresa_id', 'activo_fijo_id', 'anio', 'mes'])
@Index(['empresa_id', 'anio', 'mes'])
export class DepreciacionActivo {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  empresa_id: string;

  @ManyToOne(() => Empresa, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'empresa_id' })
  empresa: Empresa;

  @Column({ type: 'uuid' })
  @Index()
  activo_fijo_id: string;

  @ManyToOne(() => ActivoFijo, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'activo_fijo_id' })
  activo_fijo: ActivoFijo;

  @Column({ type: 'int' })
  anio: number;

  @Column({ type: 'int' })
  mes: number;

  @Column({ type: 'decimal', precision: 16, scale: 2 })
  valor_depreciado: number;

  @Column({ type: 'decimal', precision: 16, scale: 2 })
  depreciacion_acumulada_resultante: number;

  @Column({ type: 'decimal', precision: 16, scale: 2 })
  valor_libros_resultante: number;

  @Column({ type: 'uuid', nullable: true })
  asiento_id?: string | null;

  @Column({ type: 'uuid', nullable: true })
  created_by?: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;
}

export enum TipoMovimientoActivo {
  DETERIORO = 'DETERIORO',
  BAJA_OBSOLESCENCIA = 'BAJA_OBSOLESCENCIA',
  ENAJENACION_VENTA = 'ENAJENACION_VENTA',
}

@Entity({ name: 'act_movimientos', schema: 'contabilidad' })
@Index(['empresa_id', 'activo_fijo_id'])
export class MovimientoActivoFijo {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  empresa_id: string;

  @ManyToOne(() => Empresa, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'empresa_id' })
  empresa: Empresa;

  @Column({ type: 'uuid' })
  @Index()
  activo_fijo_id: string;

  @ManyToOne(() => ActivoFijo, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'activo_fijo_id' })
  activo_fijo: ActivoFijo;

  @Column({ type: 'enum', enum: TipoMovimientoActivo })
  tipo_movimiento: TipoMovimientoActivo;

  @Column({ type: 'date' })
  fecha_movimiento: Date;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  valor_movimiento: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  utilidad_o_perdida: number;

  @Column({ type: 'uuid', nullable: true })
  tercero_id?: string | null;

  @Column({ type: 'uuid', nullable: true })
  asiento_id?: string | null;

  @Column({ type: 'text', nullable: true })
  observaciones?: string | null;

  @Column({ type: 'uuid', nullable: true })
  created_by?: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;
}
