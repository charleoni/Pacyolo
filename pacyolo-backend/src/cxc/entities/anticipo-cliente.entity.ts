import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Empresa } from '../../empresas/entities/empresa.entity.js';
import { Tercero } from '../../terceros/entities/tercero.entity.js';
import { PucCuenta } from '../../puc/entities/puc.entity.js';
import { Asiento } from '../../asientos/entities/asiento.entity.js';

@Entity({ name: 'cont_anticipos_clientes', schema: 'contabilidad' })
@Index(['empresa_id', 'tercero_id'])
export class AnticipoCliente {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  empresa_id: string;

  @ManyToOne(() => Empresa, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'empresa_id' })
  empresa: Empresa;

  @Column({ type: 'varchar', length: 40 })
  numero_anticipo: string; // ANC-0001

  @Column({ type: 'uuid' })
  tercero_id: string;

  @ManyToOne(() => Tercero)
  @JoinColumn({ name: 'tercero_id' })
  tercero: Tercero;

  @Column({ type: 'uuid' })
  cuenta_banco_id: string;

  @ManyToOne(() => PucCuenta)
  @JoinColumn({ name: 'cuenta_banco_id' })
  cuenta_banco: PucCuenta;

  @Column({ type: 'uuid' })
  cuenta_anticipo_id: string; // PUC 280505

  @ManyToOne(() => PucCuenta)
  @JoinColumn({ name: 'cuenta_anticipo_id' })
  cuenta_anticipo: PucCuenta;

  @Column({ type: 'uuid', nullable: true })
  asiento_ingreso_id: string | null;

  @ManyToOne(() => Asiento, { nullable: true })
  @JoinColumn({ name: 'asiento_ingreso_id' })
  asiento_ingreso: Asiento | null;

  @Column({ type: 'date' })
  fecha_anticipo: string;

  @Column({ type: 'decimal', precision: 16, scale: 2 })
  monto_original: number;

  @Column({ type: 'decimal', precision: 16, scale: 2 })
  saldo_disponible: number;

  @Column({ type: 'varchar', length: 120, nullable: true })
  referencia_pago: string | null;

  @Column({ type: 'text', nullable: true })
  observaciones: string | null;

  @Column({ type: 'varchar', length: 30, default: 'DISPONIBLE' })
  estado: 'DISPONIBLE' | 'APLICADO_PARCIAL' | 'APLICADO_TOTAL' | 'ANULADO';

  @Column({ type: 'uuid', nullable: true })
  creado_por_id: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;
}
