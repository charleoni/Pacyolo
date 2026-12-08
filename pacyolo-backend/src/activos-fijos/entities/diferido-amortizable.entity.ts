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
import { PucCuenta } from '../../puc/entities/puc.entity.js';
import { CentroCosto } from '../../parametros/entities/centro-costo.entity.js';

export enum TipoDiferido {
  GASTO_PAGADO_POR_ANTICIPADO = 'GASTO_PAGADO_POR_ANTICIPADO', // 1705 Seguros, arriendos, mantenimiento anticipado
  CARGO_DIFERIDO = 'CARGO_DIFERIDO', // 1710 Organización, remodelaciones, estudios, software
  INTANGIBLE_AMORTIZABLE = 'INTANGIBLE_AMORTIZABLE', // 16 Licencias, franquicias, marcas
}

export enum EstadoDiferido {
  ACTIVO = 'ACTIVO',
  TOTALMENTE_AMORTIZADO = 'TOTALMENTE_AMORTIZADO',
  ANULADO = 'ANULADO',
}

@Entity({ name: 'act_diferidos_amortizables', schema: 'contabilidad' })
@Unique(['empresa_id', 'codigo'])
@Index(['empresa_id', 'estado'])
export class DiferidoAmortizable {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  empresa_id: string;

  @ManyToOne(() => Empresa, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'empresa_id' })
  empresa: Empresa;

  @Column({ type: 'varchar', length: 40 })
  codigo: string;

  @Column({ type: 'varchar', length: 180 })
  nombre: string;

  @Column({
    type: 'enum',
    enum: TipoDiferido,
    default: TipoDiferido.GASTO_PAGADO_POR_ANTICIPADO,
  })
  tipo_diferido: TipoDiferido;

  @Column({ type: 'text', nullable: true })
  descripcion?: string | null;

  @Column({ type: 'uuid', nullable: true })
  tercero_id?: string | null;

  @ManyToOne(() => Tercero, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'tercero_id' })
  tercero?: Tercero | null;

  @Column({ type: 'uuid', nullable: true })
  centro_costo_id?: string | null;

  @ManyToOne(() => CentroCosto, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'centro_costo_id' })
  centro_costo?: CentroCosto | null;

  @Column({ type: 'date' })
  fecha_inicio_amortizacion: string;

  @Column({ type: 'decimal', precision: 16, scale: 2 })
  valor_total: number;

  @Column({ type: 'int' })
  plazo_meses: number;

  @Column({ type: 'int', default: 0 })
  cuotas_amortizadas: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  amortizacion_acumulada: number;

  @Column({ type: 'decimal', precision: 16, scale: 2 })
  saldo_por_amortizar: number;

  @Column({ type: 'uuid' })
  cuenta_diferido_id: string; // 1705 / 1710

  @ManyToOne(() => PucCuenta, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'cuenta_diferido_id' })
  cuenta_diferido: PucCuenta;

  @Column({ type: 'uuid' })
  cuenta_gasto_id: string; // 51xx / 52xx / 61xx

  @ManyToOne(() => PucCuenta, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'cuenta_gasto_id' })
  cuenta_gasto: PucCuenta;

  @Column({ type: 'uuid', nullable: true })
  cuenta_contrapartida_alta_id?: string | null;

  @Column({ type: 'uuid', nullable: true })
  asiento_alta_id?: string | null;

  @Column({
    type: 'enum',
    enum: EstadoDiferido,
    default: EstadoDiferido.ACTIVO,
  })
  estado: EstadoDiferido;

  @Column({ type: 'boolean', default: false })
  en_uso: boolean;

  @Column({ type: 'varchar', length: 150, nullable: true })
  creado_por?: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updated_at: Date;
}

@Entity({ name: 'act_diferidos_amortizaciones', schema: 'contabilidad' })
@Index(['empresa_id', 'anio', 'mes'])
export class AmortizacionDiferidoMov {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  empresa_id: string;

  @Column({ type: 'uuid' })
  @Index()
  diferido_id: string;

  @ManyToOne(() => DiferidoAmortizable, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'diferido_id' })
  diferido: DiferidoAmortizable;

  @Column({ type: 'int' })
  anio: number;

  @Column({ type: 'int' })
  mes: number;

  @Column({ type: 'date' })
  fecha_contabilizacion: string;

  @Column({ type: 'int' })
  cuota_numero: number;

  @Column({ type: 'decimal', precision: 16, scale: 2 })
  valor_amortizado: number;

  @Column({ type: 'decimal', precision: 16, scale: 2 })
  saldo_anterior: number;

  @Column({ type: 'decimal', precision: 16, scale: 2 })
  saldo_nuevo: number;

  @Column({ type: 'uuid', nullable: true })
  asiento_id?: string | null;

  @Column({ type: 'boolean', default: false })
  anulada: boolean;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;
}
