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
import { PucCuenta } from '../../puc/entities/puc.entity.js';
import { Tercero } from '../../terceros/entities/tercero.entity.js';
import { CentroCosto } from '../../parametros/entities/centro-costo.entity.js';
import { TipoComprobante } from './asiento.entity.js';

export enum FrecuenciaAsientoRecurrente {
  QUINCENAL = 'QUINCENAL',
  MENSUAL = 'MENSUAL',
  BIMESTRAL = 'BIMESTRAL',
  TRIMESTRAL = 'TRIMESTRAL',
  SEMESTRAL = 'SEMESTRAL',
  ANUAL = 'ANUAL',
}

@Entity({ name: 'cont_asientos_recurrentes', schema: 'contabilidad' })
@Unique(['empresa_id', 'codigo'])
@Index(['empresa_id', 'activo', 'proxima_fecha'])
export class AsientoRecurrente {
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

  @Column({
    type: 'enum',
    enum: TipoComprobante,
    default: TipoComprobante.DIA,
  })
  tipo_comprobante: TipoComprobante;

  @Column({ type: 'text' })
  glosa_plantilla: string;

  @Column({
    type: 'enum',
    enum: FrecuenciaAsientoRecurrente,
    default: FrecuenciaAsientoRecurrente.MENSUAL,
  })
  frecuencia: FrecuenciaAsientoRecurrente;

  @Column({ type: 'int', default: 1 })
  dia_ejecucion: number;

  @Column({ type: 'date' })
  proxima_fecha: string;

  @Column({ type: 'date', nullable: true })
  ultima_fecha_ejecucion?: string | null;

  @Column({ type: 'date', nullable: true })
  fecha_fin?: string | null;

  @Column({ type: 'int', default: 0 })
  total_ejecuciones: number;

  @Column({ type: 'boolean', default: true })
  activo: boolean;

  @Column({ type: 'boolean', default: false })
  en_uso: boolean;

  @Column({ type: 'varchar', length: 150, nullable: true })
  creado_por?: string | null;

  @OneToMany(() => AsientoRecurrenteLinea, (l) => l.plantilla, { cascade: true })
  lineas: AsientoRecurrenteLinea[];

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updated_at: Date;
}

@Entity({ name: 'cont_asientos_recurrentes_lineas', schema: 'contabilidad' })
@Index(['plantilla_id'])
export class AsientoRecurrenteLinea {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  plantilla_id: string;

  @ManyToOne(() => AsientoRecurrente, (p) => p.lineas, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'plantilla_id' })
  plantilla: AsientoRecurrente;

  @Column({ type: 'uuid' })
  cuenta_id: string;

  @ManyToOne(() => PucCuenta, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'cuenta_id' })
  cuenta: PucCuenta;

  @Column({ type: 'uuid', nullable: true })
  tercero_id?: string | null;

  @ManyToOne(() => Tercero, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'tercero_id' })
  tercero?: Tercero | null;

  @Column({ type: 'uuid', nullable: true })
  centro_costo_id?: string | null;

  @ManyToOne(() => CentroCosto, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'centro_costo_id' })
  centro_costo?: CentroCosto | null;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  debito: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  credito: number;

  @Column({ type: 'varchar', length: 255 })
  glosa_detalle: string;
}
