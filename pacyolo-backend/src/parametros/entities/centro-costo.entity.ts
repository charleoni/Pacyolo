import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  Unique,
} from 'typeorm';

@Entity({ name: 'core_centros_costo', schema: 'core' })
@Unique(['empresa_id', 'codigo'])
export class CentroCosto {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  empresa_id: string | null;

  @Column({ type: 'varchar', length: 30 })
  codigo: string; // Ej: CC-ADM, CC-VTA, CC-OPE, SUC-01

  @Column({ type: 'varchar', length: 120 })
  nombre: string;

  @Column({ type: 'varchar', length: 30, default: 'OPERATIVO' })
  tipo: string; // 'ADMINISTRATIVO' | 'VENTAS' | 'OPERATIVO' | 'PROYECTO' | 'SUCURSAL'

  @Column({ type: 'varchar', length: 150, nullable: true })
  responsable: string | null;

  @Column({ type: 'numeric', precision: 18, scale: 2, default: 0 })
  presupuesto_mensual: number;

  @Column({ type: 'boolean', default: false })
  es_sistema: boolean;

  @Column({ type: 'boolean', default: true })
  activo: boolean;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updated_at: Date;
}
