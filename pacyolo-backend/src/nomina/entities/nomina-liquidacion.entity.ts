import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  OneToMany,
  JoinColumn,
  Unique,
  Index,
} from 'typeorm';
import { Empresa } from '../../empresas/entities/empresa.entity.js';
import { NominaContrato } from './nomina-maestros.entity.js';

export enum FrecuenciaNomina {
  MENSUAL = 'MENSUAL',
  QUINCENAL = 'QUINCENAL',
}

export enum EstadoNominaPeriodo {
  BORRADOR = 'BORRADOR',
  CAUSADA = 'CAUSADA',
  PAGADA = 'PAGADA',
  ANULADA = 'ANULADA',
}

@Entity({ name: 'nom_periodos', schema: 'contabilidad' })
@Unique(['empresa_id', 'anio', 'mes', 'numero_periodo'])
@Index(['empresa_id', 'estado'])
export class NominaPeriodo {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  empresa_id: string;

  @ManyToOne(() => Empresa, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'empresa_id' })
  empresa: Empresa;

  @Column({ type: 'int' })
  anio: number;

  @Column({ type: 'int' })
  mes: number;

  @Column({ type: 'int', default: 1 })
  numero_periodo: number; // 1 = Mes completo o Quincena 1; 2 = Quincena 2

  @Column({ type: 'enum', enum: FrecuenciaNomina, default: FrecuenciaNomina.MENSUAL })
  frecuencia: FrecuenciaNomina;

  @Column({ type: 'date' })
  fecha_inicio: Date;

  @Column({ type: 'date' })
  fecha_fin: Date;

  @Column({ type: 'date' })
  fecha_pago: Date;

  @Column({ type: 'enum', enum: EstadoNominaPeriodo, default: EstadoNominaPeriodo.BORRADOR })
  estado: EstadoNominaPeriodo;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  total_devengado: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  total_deducido: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  total_neto_pagar: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  total_aportes_patronales: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  total_provisiones: number;

  @Column({ type: 'uuid', nullable: true })
  asiento_causacion_id?: string | null;

  @Column({ type: 'uuid', nullable: true })
  asiento_pago_id?: string | null;

  @Column({ type: 'text', nullable: true })
  motivo_anulacion?: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  anulado_at?: Date | null;

  @OneToMany(() => NominaDetalle, (d) => d.periodo, { cascade: true })
  detalles: NominaDetalle[];

  @Column({ type: 'uuid', nullable: true })
  created_by?: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updated_at: Date;
}

@Entity({ name: 'nom_detalles', schema: 'contabilidad' })
@Unique(['nomina_periodo_id', 'contrato_id'])
export class NominaDetalle {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  nomina_periodo_id: string;

  @ManyToOne(() => NominaPeriodo, (p) => p.detalles, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'nomina_periodo_id' })
  periodo: NominaPeriodo;

  @Column({ type: 'uuid' })
  @Index()
  contrato_id: string;

  @ManyToOne(() => NominaContrato)
  @JoinColumn({ name: 'contrato_id' })
  contrato: NominaContrato;

  @Column({ type: 'int', default: 30 })
  dias_trabajados: number;

  @Column({ type: 'int', default: 0 })
  dias_incapacidad_eps: number;

  @Column({ type: 'int', default: 0 })
  dias_incapacidad_arl: number;

  @Column({ type: 'int', default: 0 })
  dias_licencia_remunerada: number;

  @Column({ type: 'int', default: 0 })
  dias_licencia_no_remunerada: number;

  @Column({ type: 'int', default: 0 })
  dias_vacaciones: number;

  @Column({ type: 'int', default: 30 })
  dias_cotizados_pila: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  sueldo_basico_periodo: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  auxilio_transporte_periodo: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  valor_incapacidades_licencias: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  valor_vacaciones: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  horas_extras_diurnas_valor: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  horas_extras_nocturnas_valor: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  recargos_nocturnos_festivos_valor: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  comisiones_bonificaciones: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  otros_devengos_no_salariales: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  exceso_40_ley_1393: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  total_devengado: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  ibc_seguridad_social: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  deduccion_salud: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  deduccion_pension: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  deduccion_fsp: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  deduccion_retefuente: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  otras_deducciones: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  total_deducido: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  neto_pagar: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  aporte_salud_patronal: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  aporte_pension_patronal: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  aporte_arl: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  aporte_caja: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  aporte_sena: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  aporte_icbf: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  total_aportes_patronales: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  prov_cesantias: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  prov_intereses_cesantias: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  prov_prima: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  prov_vacaciones: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  total_provisiones: number;

  @Column({ type: 'varchar', length: 128, nullable: true })
  cune?: string | null;

  @Column({ type: 'text', nullable: true })
  xml_dian?: string | null;

  @Column({ type: 'varchar', length: 5, default: '102' })
  tipo_xml_dian: string; // '102' NominaIndividual | '103' NominaIndividualDeAjuste

  @Column({ type: 'int', nullable: true })
  tipo_nota_ajuste?: number | null; // 1 = Reemplazar | 2 = Eliminar

  @Column({ type: 'varchar', length: 128, nullable: true })
  cune_predecesor?: string | null;

  @Column({ type: 'varchar', length: 128, nullable: true })
  dian_track_id?: string | null;

  @Column({ type: 'text', nullable: true })
  dian_application_response?: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  dian_enviado_at?: Date | null;

  @Column({ type: 'varchar', length: 30, default: 'PENDIENTE' })
  estado_dian: string;

  @OneToMany(() => NominaDetalleConcepto, (c) => c.detalle, { cascade: true })
  conceptos?: NominaDetalleConcepto[];
}

@Entity({ name: 'nom_detalles_conceptos', schema: 'contabilidad' })
@Index(['nomina_detalle_id'])
@Index(['codigo_concepto'])
export class NominaDetalleConcepto {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  nomina_detalle_id: string;

  @ManyToOne(() => NominaDetalle, (d) => d.conceptos, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'nomina_detalle_id' })
  detalle: NominaDetalle;

  @Column({ type: 'uuid', nullable: true })
  concepto_id?: string | null;

  @Column({ type: 'varchar', length: 40 })
  codigo_concepto: string;

  @Column({ type: 'varchar', length: 150 })
  nombre_concepto: string;

  @Column({ type: 'varchar', length: 20 })
  naturaleza: string; // 'DEVENGO' | 'DEDUCCION'

  @Column({ type: 'varchar', length: 40, default: 'OTRO' })
  categoria_dian: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  codigo_dian?: string | null;

  @Column({ type: 'decimal', precision: 12, scale: 4, default: 0 })
  cantidad: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  valor_base: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, default: 1 })
  factor_aplicado: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  valor_total: number;

  @Column({ type: 'boolean', default: true })
  es_constitutivo_salario: boolean;

  @Column({ type: 'boolean', default: true })
  afecta_ibc: boolean;

  @Column({ type: 'varchar', length: 20, nullable: true })
  cuenta_puc_codigo?: string | null;
}
