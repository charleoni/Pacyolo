import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Unique,
  Index,
} from 'typeorm';

@Entity({ name: 'nom_tipos_contrato', schema: 'contabilidad' })
@Unique(['empresa_id', 'codigo'])
@Index(['empresa_id', 'activo'])
export class NominaTipoContratoConfig {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', nullable: true })
  empresa_id: string | null;

  @Column({ type: 'varchar', length: 40 })
  codigo: string;

  @Column({ type: 'varchar', length: 150 })
  nombre: string;

  @Column({ type: 'varchar', length: 10, default: '2' })
  codigo_dian: string | null; // 1: Fijo, 2: Indefinido, 3: Obra/Labor, 4: Aprendizaje, 5: Prácticas

  @Column({ type: 'boolean', default: true })
  aplica_auxilio_transporte: boolean;

  @Column({ type: 'boolean', default: true })
  aplica_prestaciones_sociales: boolean;

  @Column({ type: 'boolean', default: true })
  aplica_vacaciones: boolean;

  @Column({ type: 'boolean', default: true })
  cotiza_salud_empleado: boolean;

  @Column({ type: 'boolean', default: true })
  cotiza_pension_empleado: boolean;

  @Column({ type: 'boolean', default: true })
  cotiza_pension_empleador: boolean;

  @Column({ type: 'boolean', default: true })
  cotiza_parafiscales: boolean;

  @Column({ type: 'boolean', default: true })
  cotiza_arl: boolean;

  @Column({ type: 'decimal', precision: 6, scale: 2, default: 8.5 })
  porcentaje_salud_empleador: number;

  @Column({ type: 'decimal', precision: 6, scale: 2, default: 100 })
  factor_ibc_porcentaje: number;

  @Column({ type: 'decimal', precision: 6, scale: 2, default: 1 })
  salario_minimo_smmlv: number;

  @Column({ type: 'boolean', default: false })
  es_salario_integral_defecto: boolean;

  @Column({ type: 'boolean', default: false })
  requiere_fecha_fin: boolean;

  @Column({ type: 'boolean', default: true })
  activo: boolean;

  @Column({ type: 'boolean', default: false })
  es_sistema: boolean;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updated_at: Date;
}
