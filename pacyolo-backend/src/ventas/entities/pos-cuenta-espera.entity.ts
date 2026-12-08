import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Empresa } from '../../empresas/entities/empresa.entity.js';
import { Tercero } from '../../terceros/entities/tercero.entity.js';

@Entity({ name: 'pos_cuentas_espera', schema: 'contabilidad' })
@Index(['empresa_id', 'estado'])
export class PosCuentaEspera {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  empresa_id: string;

  @ManyToOne(() => Empresa, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'empresa_id' })
  empresa?: Empresa;

  @Column({ type: 'varchar', length: 80 })
  etiqueta: string; // Ej: 'Mesa 4', 'Cliente Panaderia', 'Pedido Ferreteria', 'Silla 2'

  @Column({ type: 'varchar', length: 40, default: 'MOSTRADOR' })
  canal: string; // MOSTRADOR, MESA, DOMICILIO, RESERVA_SERVICIO

  @Column({ type: 'uuid', nullable: true })
  cliente_id: string | null;

  @ManyToOne(() => Tercero, { nullable: true, eager: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'cliente_id' })
  cliente?: Tercero | null;

  @Column({ type: 'uuid', nullable: true })
  bodega_id: string | null;

  @Column({ type: 'uuid', nullable: true })
  caja_mayor_id: string | null;

  @Column({ type: 'numeric', precision: 14, scale: 2, default: 0 })
  propina: number;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  lineas: any[];

  @Column({ type: 'text', nullable: true })
  observaciones: string | null;

  @Column({ type: 'numeric', precision: 14, scale: 2, default: 0 })
  total_estimado: number;

  @Column({ type: 'varchar', length: 20, default: 'ABIERTA' })
  estado: 'ABIERTA' | 'COBRADA' | 'CANCELADA';

  @Column({ type: 'uuid', nullable: true })
  usuario_id: string | null;

  @Column({ type: 'varchar', length: 150, nullable: true })
  creado_por: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updated_at: Date;
}
