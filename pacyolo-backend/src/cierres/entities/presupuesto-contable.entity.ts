import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  OneToMany,
  JoinColumn,
  Unique,
  Index,
} from 'typeorm';
import { Empresa } from '../../empresas/entities/empresa.entity.js';
import { CentroCosto } from '../../parametros/entities/centro-costo.entity.js';
import { PucCuenta } from '../../puc/entities/puc.entity.js';

export enum EstadoPresupuesto {
  BORRADOR = 'BORRADOR',
  APROBADO = 'APROBADO',
  CERRADO = 'CERRADO',
}

@Entity({ name: 'cont_presupuestos_contables', schema: 'contabilidad' })
@Unique(['empresa_id', 'codigo'])
@Index(['empresa_id', 'anio'])
export class PresupuestoContable {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  empresa_id: string;

  @ManyToOne(() => Empresa, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'empresa_id' })
  empresa: Empresa;

  @Column({ type: 'varchar', length: 40 })
  codigo: string;

  @Column({ type: 'varchar', length: 180 })
  nombre: string;

  @Column({ type: 'int' })
  anio: number;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  centro_costo_id?: string | null;

  @ManyToOne(() => CentroCosto, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'centro_costo_id' })
  centro_costo?: CentroCosto | null;

  @Column({
    type: 'enum',
    enum: EstadoPresupuesto,
    default: EstadoPresupuesto.BORRADOR,
  })
  estado: EstadoPresupuesto;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  total_anual: number;

  @Column({ type: 'text', nullable: true })
  observaciones?: string | null;

  @Column({ type: 'boolean', default: false })
  en_uso: boolean;

  @Column({ type: 'varchar', length: 150, nullable: true })
  creado_por?: string | null;

  @Column({ type: 'varchar', length: 150, nullable: true })
  aprobado_por?: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  fecha_aprobacion?: Date | null;

  @OneToMany(() => PresupuestoContableLinea, (l) => l.presupuesto, { cascade: true })
  lineas: PresupuestoContableLinea[];

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updated_at: Date;
}

@Entity({ name: 'cont_presupuestos_lineas', schema: 'contabilidad' })
@Index(['presupuesto_id'])
export class PresupuestoContableLinea {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  presupuesto_id: string;

  @ManyToOne(() => PresupuestoContable, (p) => p.lineas, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'presupuesto_id' })
  presupuesto: PresupuestoContable;

  @Column({ type: 'uuid' })
  cuenta_id: string;

  @ManyToOne(() => PucCuenta, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'cuenta_id' })
  cuenta: PucCuenta;

  @Column({ type: 'varchar', length: 20 })
  puc_codigo: string;

  @Column({ type: 'varchar', length: 200 })
  puc_nombre: string;

  @Column({ type: 'uuid', nullable: true })
  centro_costo_id?: string | null;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 }) mes_01: number;
  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 }) mes_02: number;
  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 }) mes_03: number;
  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 }) mes_04: number;
  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 }) mes_05: number;
  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 }) mes_06: number;
  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 }) mes_07: number;
  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 }) mes_08: number;
  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 }) mes_09: number;
  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 }) mes_10: number;
  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 }) mes_11: number;
  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 }) mes_12: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  total_anual: number;
}
