import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Tercero } from '../../terceros/entities/tercero.entity.js';
import { PucCuenta } from '../../puc/entities/puc.entity.js';
import { TipoPasivoObligacion } from '../../parametros/entities/tipo-pasivo-obligacion.entity.js';

@Entity({ name: 'tes_pagos_recurrentes', schema: 'contabilidad' })
@Index(['empresa_id', 'activo'])
export class PagoRecurrente {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  empresa_id: string;

  @Column({ type: 'varchar', length: 120 })
  nombre: string; // Ej: Canon Arriendo Bodega Norte

  @Column({ type: 'uuid', nullable: true })
  tipo_pasivo_id: string | null;

  @ManyToOne(() => TipoPasivoObligacion, { eager: true, nullable: true })
  @JoinColumn({ name: 'tipo_pasivo_id' })
  tipo_pasivo: TipoPasivoObligacion | null;

  @Column({ type: 'uuid' })
  tercero_id: string;

  @ManyToOne(() => Tercero, { eager: true })
  @JoinColumn({ name: 'tercero_id' })
  tercero: Tercero;

  @Column({ type: 'uuid', nullable: true })
  cuenta_gasto_id: string | null;

  @ManyToOne(() => PucCuenta, { eager: true, nullable: true })
  @JoinColumn({ name: 'cuenta_gasto_id' })
  cuenta_gasto: PucCuenta | null;

  @Column({ type: 'uuid', nullable: true })
  cuenta_pasivo_id: string | null;

  @ManyToOne(() => PucCuenta, { eager: true, nullable: true })
  @JoinColumn({ name: 'cuenta_pasivo_id' })
  cuenta_pasivo: PucCuenta | null;

  @Column({ type: 'varchar', length: 20, default: 'MENSUAL' })
  periodicidad: 'QUINCENAL' | 'MENSUAL' | 'BIMESTRAL' | 'TRIMESTRAL' | 'ANUAL';

  @Column({ type: 'int', default: 5 })
  dia_corte: number; // Día del mes (1-31)

  @Column({ type: 'date' })
  fecha_proximo_vencimiento: string;

  @Column({ type: 'decimal', precision: 16, scale: 2 })
  monto_estimado: number;

  @Column({ type: 'varchar', length: 50, nullable: true })
  codigo_concepto_mapeo: string | null; // Ej: ARRENDAMIENTOS, SERVICIOS

  @Column({ type: 'varchar', length: 255, nullable: true })
  observaciones: string | null;

  @Column({ type: 'boolean', default: true })
  activo: boolean;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updated_at: Date;
}
