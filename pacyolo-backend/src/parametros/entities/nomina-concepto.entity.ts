import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Unique,
  Index,
} from 'typeorm';

@Entity({ name: 'nom_conceptos', schema: 'contabilidad' })
@Unique(['empresa_id', 'codigo'])
@Index(['empresa_id', 'naturaleza', 'activo'])
export class NominaConcepto {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', nullable: true })
  empresa_id: string | null;

  @Column({ type: 'varchar', length: 40 })
  codigo: string;

  @Column({ type: 'varchar', length: 150 })
  nombre: string;

  @Column({ type: 'varchar', length: 20, default: 'DEVENGO' })
  naturaleza: string; // 'DEVENGO' | 'DEDUCCION'

  @Column({ type: 'varchar', length: 40, default: 'OTRO' })
  categoria_dian: string; // SALARIO, AUXILIO_TRANSPORTE, HORA_EXTRA, RECARGO, COMISION, BONIFICACION, INCAPACIDAD, LICENCIA, VACACIONES, SEGURIDAD_SOCIAL, RETENCION, OTRA_DEDUCCION

  @Column({ type: 'varchar', length: 50, nullable: true })
  codigo_dian: string | null;

  @Column({ type: 'varchar', length: 30, default: 'VALOR_FIJO' })
  modo_calculo: string; // VALOR_FIJO | HORAS_FACTOR | PORCENTAJE_SALARIO | PORCENTAJE_IBC | FORMULA_SISTEMA

  @Column({ type: 'decimal', precision: 10, scale: 4, default: 1 })
  factor_porcentaje: number;

  @Column({ type: 'boolean', default: true })
  es_constitutivo_salario: boolean;

  @Column({ type: 'boolean', default: true })
  afecta_ibc: boolean;

  @Column({ type: 'boolean', default: true })
  afecta_retefuente: boolean;

  @Column({ type: 'boolean', default: true })
  afecta_prestaciones: boolean;

  @Column({ type: 'varchar', length: 20, nullable: true })
  cuenta_puc_codigo: string | null;

  @Column({ type: 'boolean', default: true })
  activo: boolean;

  @Column({ type: 'boolean', default: false })
  es_sistema: boolean;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updated_at: Date;
}
