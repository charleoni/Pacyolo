import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  Unique,
} from 'typeorm';

@Entity({ name: 'param_reglas_aprobacion_compra', schema: 'contabilidad' })
@Unique(['empresa_id', 'codigo'])
export class ReglaAprobacionCompra {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  empresa_id: string | null;

  @Column({ type: 'varchar', length: 40 })
  codigo: string; // Ej: OC_NIVEL_1, OC_NIVEL_2, PAGO_ALTO_MONTO

  @Column({ type: 'varchar', length: 120 })
  nombre: string;

  @Column({ type: 'varchar', length: 30, default: 'COMPRAS_OC' })
  modulo: string; // 'COMPRAS_OC' | 'PROGRAMADOR_PAGOS'

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  monto_desde: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, nullable: true })
  monto_hasta: number | null;

  @Column({ type: 'varchar', length: 40, default: 'ADMIN_EMPRESA' })
  rol_aprobador_requerido: string; // 'CONTADOR_LIDER' | 'ADMIN_EMPRESA' | 'SUPER_ADMIN'

  @Column({ type: 'boolean', default: false })
  requiere_doble_aprobacion: boolean; // Impide auto-aprobación por quien creó la orden/lote

  @Column({ type: 'boolean', default: false })
  es_sistema: boolean;

  @Column({ type: 'boolean', default: true })
  activo: boolean;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updated_at: Date;
}
