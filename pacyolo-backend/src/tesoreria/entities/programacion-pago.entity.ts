import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  OneToMany,
  JoinColumn,
  Index,
} from 'typeorm';
import { Tercero } from '../../terceros/entities/tercero.entity.js';
import { PucCuenta } from '../../puc/entities/puc.entity.js';

export type EstadoProgramacionPago =
  | 'BORRADOR'
  | 'PENDIENTE_APROBACION'
  | 'APROBADA'
  | 'EJECUTADA'
  | 'RECHAZADA'
  | 'ANULADA';

@Entity({ name: 'tes_programaciones_pago', schema: 'contabilidad' })
@Index(['empresa_id', 'estado'])
export class ProgramacionPago {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  empresa_id: string;

  @Column({ type: 'varchar', length: 30 })
  codigo_programacion: string; // Ej: PP-0001

  @Column({ type: 'date' })
  fecha_programada: string;

  @Column({ type: 'uuid' })
  cuenta_banco_id: string;

  @ManyToOne(() => PucCuenta, { eager: true })
  @JoinColumn({ name: 'cuenta_banco_id' })
  cuenta_banco: PucCuenta;

  @Column({ type: 'varchar', length: 30, default: 'TRANSFERENCIA' })
  metodo_pago: string;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  total_bruto: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  total_descuento_pronto_pago: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  total_neto: number;

  @Column({ type: 'varchar', length: 30, default: 'BORRADOR' })
  estado: EstadoProgramacionPago;

  @Column({ type: 'varchar', length: 255, nullable: true })
  observaciones: string | null;

  @Column({ type: 'uuid', nullable: true })
  creado_por_id: string | null;

  @Column({ type: 'uuid', nullable: true })
  aprobado_por_id: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  aprobado_at: Date | null;

  @Column({ type: 'uuid', nullable: true })
  regla_aprobacion_id: string | null;

  @Column({ type: 'uuid', nullable: true })
  ejecutado_por_id: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  ejecutado_at: Date | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  motivo_rechazo_o_anulacion: string | null;

  @OneToMany(() => ProgramacionPagoDetalle, (d) => d.programacion, {
    cascade: true,
    eager: true,
  })
  detalles: ProgramacionPagoDetalle[];

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updated_at: Date;
}

@Entity({ name: 'tes_programaciones_pago_detalle', schema: 'contabilidad' })
@Index(['programacion_id'])
export class ProgramacionPagoDetalle {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  programacion_id: string;

  @ManyToOne(() => ProgramacionPago, (p) => p.detalles, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'programacion_id' })
  programacion: ProgramacionPago;

  @Column({ type: 'varchar', length: 40 })
  tipo_origen: 'CXP' | 'RECURRENTE' | 'DECLARACION_TRIBUTARIA' | 'OBLIGACION_FINANCIERA' | 'NOMINA' | 'OTRO';

  @Column({ type: 'uuid', nullable: true })
  referencia_id: string | null; // ID de CuentaPorPagar, PagoRecurrente, DeclaracionTributaria u ObligacionCuota

  @Column({ type: 'uuid', nullable: true })
  tercero_id: string | null;

  @ManyToOne(() => Tercero, { eager: true, nullable: true })
  @JoinColumn({ name: 'tercero_id' })
  tercero: Tercero | null;

  @Column({ type: 'varchar', length: 200 })
  descripcion: string;

  @Column({ type: 'date', nullable: true })
  fecha_vencimiento: string | null;

  @Column({ type: 'decimal', precision: 16, scale: 2 })
  monto_programado: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  descuento_pronto_pago: number;

  @Column({ type: 'decimal', precision: 16, scale: 2 })
  monto_neto_girar: number;

  @Column({ type: 'uuid', nullable: true })
  cuenta_gasto_o_pasivo_id: string | null; // Requerido si tipo_origen es RECURRENTE u OTRO sin factura previa

  @Column({ type: 'uuid', nullable: true })
  asiento_egr_id: string | null;

  @Column({ type: 'uuid', nullable: true })
  pago_cxp_id: string | null;

  @Column({ type: 'varchar', length: 20, default: 'PENDIENTE' })
  estado: 'PENDIENTE' | 'EJECUTADO' | 'ANULADO';
}
