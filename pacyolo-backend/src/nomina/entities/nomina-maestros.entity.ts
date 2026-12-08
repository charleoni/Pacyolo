import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Unique,
  Index,
} from 'typeorm';
import { Empresa } from '../../empresas/entities/empresa.entity.js';
import { Tercero } from '../../terceros/entities/tercero.entity.js';

@Entity({ name: 'nom_parametros_anuales', schema: 'contabilidad' })
@Unique(['empresa_id', 'anio'])
export class NominaParametroAnual {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  empresa_id: string;

  @ManyToOne(() => Empresa, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'empresa_id' })
  empresa: Empresa;

  @Column({ type: 'int' })
  anio: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 1423500 })
  smmlv: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 200000 })
  auxilio_transporte: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 49799 })
  uvt: number;

  @Column({ type: 'boolean', default: true })
  aplica_exoneracion_art_114_1: boolean;

  @Column({ type: 'decimal', precision: 6, scale: 2, default: 220 })
  horas_mensuales_jornada: number; // Ley 2101 de 2021 (configurable: 240/230/220/210)

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 40 })
  porcentaje_limite_no_salarial: number; // Ley 1393 de 2010 (40% del total remuneración)

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 25 })
  tope_ibc_smmlv: number; // Tope máximo IBC Seguridad Social (25 SMMLV)

  @Column({ type: 'int', default: 30 })
  dias_mes_comercial: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 4 })
  porcentaje_salud_empleado: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 4 })
  porcentaje_pension_empleado: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 12 })
  porcentaje_pension_empleador: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 4 })
  porcentaje_caja: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 2 })
  porcentaje_sena: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 3 })
  porcentaje_icbf: number;

  @Column({ type: 'uuid', nullable: true })
  cuenta_sueldos_gasto_id?: string | null; // 510506

  @Column({ type: 'uuid', nullable: true })
  cuenta_gasto_ventas_id?: string | null; // 520506

  @Column({ type: 'uuid', nullable: true })
  cuenta_costo_operacion_id?: string | null; // 720506

  @Column({ type: 'uuid', nullable: true })
  cuenta_aux_transporte_gasto_id?: string | null; // 510527

  @Column({ type: 'uuid', nullable: true })
  cuenta_aportes_gasto_id?: string | null; // 510568 / 510570

  @Column({ type: 'uuid', nullable: true })
  cuenta_provisiones_gasto_id?: string | null; // 510530 / 510536

  @Column({ type: 'uuid', nullable: true })
  cuenta_salarios_por_pagar_id?: string | null; // 250505

  @Column({ type: 'uuid', nullable: true })
  cuenta_aportes_por_pagar_id?: string | null; // 237005 / 238030

  @Column({ type: 'uuid', nullable: true })
  cuenta_retefuente_laboral_id?: string | null; // 236505

  @Column({ type: 'uuid', nullable: true })
  cuenta_provisiones_pasivo_id?: string | null; // 261005

  @Column({ type: 'varchar', length: 2, default: '2' })
  dian_ambiente: string; // '1' Produccion | '2' Habilitacion / Pruebas

  @Column({ type: 'varchar', length: 10, default: 'NE' })
  dian_prefijo_ne: string;

  @Column({ type: 'varchar', length: 10, default: 'NA' })
  dian_prefijo_na: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  dian_software_id?: string | null;

  @Column({ type: 'varchar', length: 30, nullable: true })
  dian_software_pin?: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  dian_testset_id?: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updated_at: Date;
}

export enum TipoContratoLaboral {
  TERMINO_FIJO = 'TERMINO_FIJO',
  TERMINO_INDEFINIDO = 'TERMINO_INDEFINIDO',
  OBRA_LABOR = 'OBRA_LABOR',
  APRENDIZAJE_SENA = 'APRENDIZAJE_SENA',
  PRACTICAS = 'PRACTICAS',
}

export enum NivelRiesgoArl {
  I = 'I',
  II = 'II',
  III = 'III',
  IV = 'IV',
  V = 'V',
}

export enum EstadoContratoLaboral {
  ACTIVO = 'ACTIVO',
  RETIRADO = 'RETIRADO',
}

@Entity({ name: 'nom_contratos', schema: 'contabilidad' })
@Unique(['empresa_id', 'codigo_contrato'])
@Index(['empresa_id', 'estado'])
export class NominaContrato {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  empresa_id: string;

  @ManyToOne(() => Empresa, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'empresa_id' })
  empresa: Empresa;

  @Column({ type: 'uuid' })
  @Index()
  tercero_id: string;

  @ManyToOne(() => Tercero)
  @JoinColumn({ name: 'tercero_id' })
  empleado: Tercero;

  @Column({ type: 'varchar', length: 40 })
  codigo_contrato: string;

  @Column({ type: 'varchar', length: 40, default: TipoContratoLaboral.TERMINO_INDEFINIDO })
  tipo_contrato: string;

  @Column({ type: 'uuid', nullable: true })
  tipo_contrato_config_id?: string | null;

  @Column({ type: 'varchar', length: 120 })
  cargo: string;

  @Column({ type: 'decimal', precision: 16, scale: 2 })
  salario_basico: number;

  @Column({ type: 'boolean', default: false })
  es_salario_integral: boolean;

  @Column({ type: 'boolean', default: true })
  aplica_auxilio_transporte: boolean;

  @Column({ type: 'enum', enum: NivelRiesgoArl, default: NivelRiesgoArl.I })
  nivel_riesgo_arl: NivelRiesgoArl;

  @Column({ type: 'varchar', length: 120, nullable: true })
  eps_nombre?: string | null;

  @Column({ type: 'varchar', length: 120, nullable: true })
  afp_nombre?: string | null;

  @Column({ type: 'varchar', length: 120, nullable: true })
  arl_nombre?: string | null;

  @Column({ type: 'varchar', length: 120, nullable: true })
  caja_compensacion_nombre?: string | null;

  @Column({ type: 'date' })
  fecha_ingreso: Date;

  @Column({ type: 'date', nullable: true })
  fecha_fin_contrato?: Date | null;

  @Column({ type: 'date', nullable: true })
  fecha_retiro?: Date | null;

  @Column({ type: 'uuid', nullable: true })
  centro_costo_id?: string | null;

  @Column({ type: 'varchar', length: 20, default: 'ADMIN' })
  area_contable: string; // ADMIN (5105) | VENTAS (5205) | OPERACION (7205)

  @Column({ type: 'varchar', length: 20, nullable: true })
  etapa_aprendizaje?: string | null; // LECTIVA | PRODUCTIVA (solo aprendizaje)

  @Column({ type: 'int', default: 1 })
  procedimiento_retefuente: number; // 1 = Art. 383 tabla mensual, 2 = % fijo semestral

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  porcentaje_retefuente_proc2: number;

  @Column({ type: 'boolean', default: false })
  dependientes_economicos: boolean;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  deduccion_medicina_prepagada: number;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  deduccion_intereses_vivienda: number;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  aporte_voluntario_afc: number;

  @Column({ type: 'decimal', precision: 8, scale: 2, default: 0 })
  dias_vacaciones_disfrutados: number;

  @Column({ type: 'date', nullable: true })
  ultimo_corte_cesantias?: Date | null;

  @Column({ type: 'date', nullable: true })
  ultimo_corte_prima?: Date | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  banco_pago_nombre?: string | null;

  @Column({ type: 'varchar', length: 30, nullable: true })
  tipo_cuenta_pago?: string | null; // AHORROS | CORRIENTE

  @Column({ type: 'varchar', length: 50, nullable: true })
  numero_cuenta_pago?: string | null;

  @Column({ type: 'varchar', length: 20, nullable: true })
  codigo_banco_ach?: string | null;

  @Column({ type: 'enum', enum: EstadoContratoLaboral, default: EstadoContratoLaboral.ACTIVO })
  estado: EstadoContratoLaboral;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updated_at: Date;
}
