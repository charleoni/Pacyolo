import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  Unique,
} from 'typeorm';

@Entity({ name: 'param_tipos_pasivo_obligacion', schema: 'contabilidad' })
@Unique(['empresa_id', 'codigo'])
export class TipoPasivoObligacion {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  empresa_id: string | null;

  @Column({ type: 'varchar', length: 40 })
  codigo: string; // Ej: PROV_NAC, DOC_SOPORTE, CREDITO_BANCARIO, ARRENDAMIENTO, ANTICIPO_PROV

  @Column({ type: 'varchar', length: 120 })
  nombre: string;

  @Column({ type: 'varchar', length: 30, default: 'CXP' })
  naturaleza_modulo: string; // 'CXP' | 'RECURRENTE' | 'FINANCIERO' | 'ANTICIPO'

  @Column({ type: 'varchar', length: 20, nullable: true })
  cuenta_pasivo_codigo: string | null; // Ej: 220505, 210510, 233525, 133005

  @Column({ type: 'varchar', length: 20, nullable: true })
  cuenta_gasto_o_interes_codigo: string | null; // Ej: 512010, 530520

  @Column({ type: 'varchar', length: 20, nullable: true })
  cuenta_puente_codigo: string | null; // Ej: 220595

  @Column({ type: 'varchar', length: 15, default: 'CAU' })
  prefijo_documento: string;

  @Column({ type: 'boolean', default: false })
  requiere_documento_soporte: boolean;

  @Column({ type: 'boolean', default: false })
  es_sistema: boolean;

  @Column({ type: 'boolean', default: true })
  activo: boolean;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updated_at: Date;
}
