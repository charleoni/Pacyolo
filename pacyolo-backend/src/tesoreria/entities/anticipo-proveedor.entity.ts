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

@Entity({ name: 'tes_anticipos_proveedores', schema: 'contabilidad' })
@Index(['empresa_id', 'tercero_id'])
export class AnticipoProveedor {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  empresa_id: string;

  @Column({ type: 'varchar', length: 30 })
  numero_anticipo: string; // Ej: ANT-0001

  @Column({ type: 'uuid' })
  tercero_id: string;

  @ManyToOne(() => Tercero, { eager: true })
  @JoinColumn({ name: 'tercero_id' })
  tercero: Tercero;

  @Column({ type: 'uuid', nullable: true })
  orden_compra_id: string | null;

  @Column({ type: 'uuid' })
  cuenta_anticipo_id: string; // 133005 Anticipos a Proveedores

  @ManyToOne(() => PucCuenta, { eager: true })
  @JoinColumn({ name: 'cuenta_anticipo_id' })
  cuenta_anticipo: PucCuenta;

  @Column({ type: 'uuid' })
  cuenta_banco_id: string;

  @ManyToOne(() => PucCuenta, { eager: true })
  @JoinColumn({ name: 'cuenta_banco_id' })
  cuenta_banco: PucCuenta;

  @Column({ type: 'uuid', nullable: true })
  asiento_egreso_id: string | null;

  @Column({ type: 'date' })
  fecha_anticipo: string;

  @Column({ type: 'decimal', precision: 16, scale: 2 })
  monto_original: number;

  @Column({ type: 'decimal', precision: 16, scale: 2 })
  saldo_disponible: number;

  @Column({ type: 'varchar', length: 50, nullable: true })
  referencia_pago: string | null;

  @Column({ type: 'varchar', length: 200, nullable: true })
  observaciones: string | null;

  @Column({ type: 'varchar', length: 20, default: 'DISPONIBLE' })
  estado: 'DISPONIBLE' | 'APLICADO_PARCIAL' | 'APLICADO_TOTAL' | 'ANULADO';

  @Column({ type: 'uuid', nullable: true })
  creado_por_id: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updated_at: Date;
}
