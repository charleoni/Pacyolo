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
import { Asiento } from '../../asientos/entities/asiento.entity.js';
import { CuentaPorPagar } from './cuenta-por-pagar.entity.js';

@Entity({ name: 'cont_notas_credito_cxp', schema: 'contabilidad' })
@Index(['empresa_id', 'cuenta_por_pagar_id'])
export class NotaCreditoCxp {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  empresa_id: string;

  @ManyToOne(() => Empresa, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'empresa_id' })
  empresa: Empresa;

  @Column({ type: 'uuid' })
  cuenta_por_pagar_id: string;

  @ManyToOne(() => CuentaPorPagar, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'cuenta_por_pagar_id' })
  cuenta_por_pagar: CuentaPorPagar;

  @Column({ type: 'uuid' })
  tercero_id: string;

  @ManyToOne(() => Tercero)
  @JoinColumn({ name: 'tercero_id' })
  tercero: Tercero;

  @Column({ type: 'uuid', nullable: true })
  asiento_id: string | null;

  @ManyToOne(() => Asiento, { nullable: true })
  @JoinColumn({ name: 'asiento_id' })
  asiento: Asiento | null;

  @Column({ type: 'varchar', length: 40 })
  numero_nota: string;

  @Column({ type: 'date' })
  fecha_nota: string;

  @Column({ type: 'varchar', length: 255 })
  motivo: string;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  subtotal_reversado: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  iva_reversado: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  retenciones_reversadas: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  total_nota: number;

  @Column({ type: 'varchar', length: 30, default: 'CXP' })
  origen_sistema: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  origen_documento_id: string | null;

  @Column({ type: 'varchar', length: 20, default: 'APLICADA' })
  estado: 'APLICADA' | 'ANULADA';

  @Column({ type: 'uuid', nullable: true })
  usuario_id: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;
}
