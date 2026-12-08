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
import { Empresa } from '../../empresas/entities/empresa.entity.js';
import { NominaContrato } from './nomina-maestros.entity.js';

@Entity({ name: 'nom_contratos_historial', schema: 'contabilidad' })
@Index(['empresa_id', 'contrato_id'])
export class NominaContratoHistorial {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  empresa_id: string;

  @Column({ type: 'uuid' })
  contrato_id: string;

  @ManyToOne(() => NominaContrato, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'contrato_id' })
  contrato: NominaContrato;

  @Column({ type: 'varchar', length: 40 })
  tipo_evento: string; // ALTA | MODIFICACION | RETIRO

  @Column({ type: 'varchar', length: 40, nullable: true })
  tipo_contrato_anterior?: string | null;

  @Column({ type: 'varchar', length: 40, nullable: true })
  tipo_contrato_nuevo?: string | null;

  @Column({ type: 'varchar', length: 120, nullable: true })
  cargo_anterior?: string | null;

  @Column({ type: 'varchar', length: 120, nullable: true })
  cargo_nuevo?: string | null;

  @Column({ type: 'decimal', precision: 16, scale: 2, nullable: true })
  salario_anterior?: number | null;

  @Column({ type: 'decimal', precision: 16, scale: 2, nullable: true })
  salario_nuevo?: number | null;

  @Column({ type: 'varchar', length: 20, nullable: true })
  area_anterior?: string | null;

  @Column({ type: 'varchar', length: 20, nullable: true })
  area_nueva?: string | null;

  @Column({ type: 'text', nullable: true })
  motivo?: string | null;

  @Column({ type: 'uuid', nullable: true })
  usuario_id?: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;
}

export enum EstadoLibranzaPrestamo {
  ACTIVO = 'ACTIVO',
  PAGADO = 'PAGADO',
  SUSPENDIDO = 'SUSPENDIDO',
}

@Entity({ name: 'nom_libranzas_prestamos', schema: 'contabilidad' })
@Index(['empresa_id', 'contrato_id', 'estado'])
export class NominaLibranzaPrestamo {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  empresa_id: string;

  @ManyToOne(() => Empresa, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'empresa_id' })
  empresa: Empresa;

  @Column({ type: 'uuid' })
  contrato_id: string;

  @ManyToOne(() => NominaContrato, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'contrato_id' })
  contrato: NominaContrato;

  @Column({ type: 'varchar', length: 40, default: 'LIBRANZA' })
  codigo_concepto: string; // LIBRANZA | EMBARGO | OTRAS_DED

  @Column({ type: 'varchar', length: 200 })
  descripcion: string;

  @Column({ type: 'decimal', precision: 16, scale: 2 })
  valor_total: number;

  @Column({ type: 'decimal', precision: 16, scale: 2 })
  valor_cuota: number;

  @Column({ type: 'decimal', precision: 16, scale: 2 })
  saldo_pendiente: number;

  @Column({ type: 'int', default: 1 })
  cuotas_totales: number;

  @Column({ type: 'int', default: 0 })
  cuotas_pagadas: number;

  @Column({ type: 'date' })
  fecha_inicio: Date;

  @Column({
    type: 'enum',
    enum: EstadoLibranzaPrestamo,
    default: EstadoLibranzaPrestamo.ACTIVO,
  })
  estado: EstadoLibranzaPrestamo;

  @Column({ type: 'uuid', nullable: true })
  created_by?: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updated_at: Date;
}
