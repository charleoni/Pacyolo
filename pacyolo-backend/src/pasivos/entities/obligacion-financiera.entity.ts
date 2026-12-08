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
import { TipoPasivoObligacion } from '../../parametros/entities/tipo-pasivo-obligacion.entity.js';

@Entity({ name: 'fin_obligaciones_financieras', schema: 'contabilidad' })
@Index(['empresa_id', 'estado'])
export class ObligacionFinanciera {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  empresa_id: string;

  @Column({ type: 'varchar', length: 30 })
  numero_obligacion: string; // Ej: OBL-0001

  @Column({ type: 'varchar', length: 140 })
  nombre_credito: string;

  @Column({ type: 'uuid', nullable: true })
  tipo_pasivo_id: string | null;

  @ManyToOne(() => TipoPasivoObligacion, { eager: true, nullable: true })
  @JoinColumn({ name: 'tipo_pasivo_id' })
  tipo_pasivo: TipoPasivoObligacion | null;

  @Column({ type: 'uuid' })
  tercero_id: string; // Banco / Entidad financiera

  @ManyToOne(() => Tercero, { eager: true })
  @JoinColumn({ name: 'tercero_id' })
  tercero: Tercero;

  @Column({ type: 'uuid' })
  cuenta_pasivo_id: string; // 2105 / 2120

  @ManyToOne(() => PucCuenta, { eager: true })
  @JoinColumn({ name: 'cuenta_pasivo_id' })
  cuenta_pasivo: PucCuenta;

  @Column({ type: 'uuid' })
  cuenta_interes_id: string; // 530520 Intereses

  @ManyToOne(() => PucCuenta, { eager: true })
  @JoinColumn({ name: 'cuenta_interes_id' })
  cuenta_interes: PucCuenta;

  @Column({ type: 'decimal', precision: 16, scale: 2 })
  monto_capital_inicial: number;

  @Column({ type: 'decimal', precision: 16, scale: 2 })
  saldo_capital: number;

  @Column({ type: 'decimal', precision: 7, scale: 4, default: 0 })
  tasa_interes_mensual: number; // % mensual (ej: 1.5 para 1.5% M.V.)

  @Column({ type: 'int' })
  plazo_meses: number;

  @Column({ type: 'date' })
  fecha_desembolso: string;

  @Column({ type: 'uuid', nullable: true })
  cuenta_banco_desembolso_id: string | null;

  @Column({ type: 'uuid', nullable: true })
  asiento_desembolso_id: string | null;

  @Column({ type: 'varchar', length: 20, default: 'ACTIVA' })
  estado: 'ACTIVA' | 'PAGADA' | 'ANULADA';

  @Column({ type: 'varchar', length: 255, nullable: true })
  observaciones: string | null;

  @OneToMany(() => ObligacionCuota, (c) => c.obligacion, { cascade: true, eager: true })
  cuotas: ObligacionCuota[];

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updated_at: Date;
}

@Entity({ name: 'fin_obligaciones_cuotas', schema: 'contabilidad' })
@Index(['obligacion_id', 'numero_cuota'])
export class ObligacionCuota {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  obligacion_id: string;

  @ManyToOne(() => ObligacionFinanciera, (o) => o.cuotas, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'obligacion_id' })
  obligacion: ObligacionFinanciera;

  @Column({ type: 'int' })
  numero_cuota: number;

  @Column({ type: 'date' })
  fecha_vencimiento: string;

  @Column({ type: 'decimal', precision: 16, scale: 2 })
  valor_capital: number;

  @Column({ type: 'decimal', precision: 16, scale: 2 })
  valor_interes: number;

  @Column({ type: 'decimal', precision: 16, scale: 2 })
  valor_cuota: number;

  @Column({ type: 'decimal', precision: 16, scale: 2 })
  saldo_capital_resultante: number;

  @Column({ type: 'uuid', nullable: true })
  asiento_pago_id: string | null;

  @Column({ type: 'date', nullable: true })
  fecha_pago: string | null;

  @Column({ type: 'varchar', length: 20, default: 'PENDIENTE' })
  estado: 'PENDIENTE' | 'PAGADA' | 'ANULADA';
}
