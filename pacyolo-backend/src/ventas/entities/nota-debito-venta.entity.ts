import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  Unique,
} from 'typeorm';
import { Empresa } from '../../empresas/entities/empresa.entity.js';
import { FacturaVenta } from './factura-venta.entity.js';
import { Tercero } from '../../terceros/entities/tercero.entity.js';
import { Asiento } from '../../asientos/entities/asiento.entity.js';
import { PucCuenta } from '../../puc/entities/puc.entity.js';

export enum ConceptoNotaDebitoVenta {
  INTERES_MORA = 'INTERES_MORA',
  GASTOS_COBRANZA_ADICIONALES = 'GASTOS_COBRANZA_ADICIONALES',
  MAYOR_VALOR_FACTURADO = 'MAYOR_VALOR_FACTURADO',
  OTRO = 'OTRO',
}

export enum EstadoNotaDebitoVenta {
  EMITIDA = 'EMITIDA',
  ANULADA = 'ANULADA',
}

@Entity({ name: 'ventas_notas_debito', schema: 'contabilidad' })
@Unique(['empresa_id', 'consecutivo'])
@Index(['empresa_id', 'cliente_id'])
export class NotaDebitoVenta {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  empresa_id: string;

  @ManyToOne(() => Empresa, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'empresa_id' })
  empresa: Empresa;

  @Column({ type: 'varchar', length: 40 })
  consecutivo: string; // ND-0001

  @Column({ type: 'uuid', nullable: true })
  factura_id?: string | null;

  @ManyToOne(() => FacturaVenta, { nullable: true })
  @JoinColumn({ name: 'factura_id' })
  factura?: FacturaVenta | null;

  @Column({ type: 'uuid' })
  cliente_id: string;

  @ManyToOne(() => Tercero)
  @JoinColumn({ name: 'cliente_id' })
  cliente: Tercero;

  @Column({ type: 'date' })
  fecha_emision: string;

  @Column({
    type: 'enum',
    enum: ConceptoNotaDebitoVenta,
    default: ConceptoNotaDebitoVenta.MAYOR_VALOR_FACTURADO,
  })
  concepto: ConceptoNotaDebitoVenta;

  @Column({ type: 'text' })
  observaciones: string;

  @Column({ type: 'decimal', precision: 16, scale: 2 })
  subtotal: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  porcentaje_iva: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  total_iva: number;

  @Column({ type: 'decimal', precision: 16, scale: 2 })
  total_nd: number;

  @Column({ type: 'varchar', length: 128, nullable: true })
  cude?: string | null;

  @Column({ type: 'uuid' })
  cuenta_ingreso_id: string;

  @ManyToOne(() => PucCuenta)
  @JoinColumn({ name: 'cuenta_ingreso_id' })
  cuenta_ingreso: PucCuenta;

  @Column({ type: 'uuid', nullable: true })
  cuenta_iva_id?: string | null;

  @Column({ type: 'uuid', nullable: true })
  asiento_id?: string | null;

  @ManyToOne(() => Asiento, { nullable: true })
  @JoinColumn({ name: 'asiento_id' })
  asiento?: Asiento | null;

  @Column({ type: 'uuid', nullable: true })
  cxc_id?: string | null;

  @Column({
    type: 'enum',
    enum: EstadoNotaDebitoVenta,
    default: EstadoNotaDebitoVenta.EMITIDA,
  })
  estado: EstadoNotaDebitoVenta;

  @Column({ type: 'varchar', length: 150, nullable: true })
  creado_por?: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updated_at: Date;
}
