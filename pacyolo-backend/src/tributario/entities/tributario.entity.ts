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
import { PucCuenta } from '../../puc/entities/puc.entity.js';

@Entity({ name: 'trib_exogena_mapeos', schema: 'contabilidad' })
@Unique(['empresa_id', 'cuenta_id', 'formato_dian'])
@Index(['empresa_id', 'formato_dian'])
export class ExogenaMapeoPuc {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  empresa_id: string;

  @ManyToOne(() => Empresa, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'empresa_id' })
  empresa: Empresa;

  @Column({ type: 'uuid' })
  @Index()
  cuenta_id: string;

  @ManyToOne(() => PucCuenta, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'cuenta_id' })
  cuenta: PucCuenta;

  @Column({ type: 'varchar', length: 10 })
  formato_dian: string; // '1001', '1003', '1005', '1006', '1007', '1008', '1009', '1010', '1011', '1012', '2276'

  @Column({ type: 'varchar', length: 20 })
  concepto_dian: string; // Ej: '5001', '5004', '5016', '4001', '1315', '2201'

  @Column({ type: 'varchar', length: 40, default: 'DEBITO_NETO' })
  tipo_valor: string; // 'DEBITO_NETO' | 'CREDITO_NETO' | 'SALDO_FINAL'

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updated_at: Date;
}

export enum TipoDeclaracionTributaria {
  FORMULARIO_300_IVA = 'FORMULARIO_300_IVA',
  FORMULARIO_350_RETEFUENTE = 'FORMULARIO_350_RETEFUENTE',
  ICA_TERRITORIAL = 'ICA_TERRITORIAL',
  RETEICA = 'RETEICA',
  PROVISION_RENTA_110 = 'PROVISION_RENTA_110',
  ANTICIPO_RST_2593 = 'ANTICIPO_RST_2593',
}

export enum GrupoActividadRst {
  GRUPO_1_TIENDAS_PELUQUERIAS = 'GRUPO_1_TIENDAS_PELUQUERIAS',
  GRUPO_2_COMERCIO_SERVICIOS = 'GRUPO_2_COMERCIO_SERVICIOS',
  GRUPO_3_PROFESIONALES = 'GRUPO_3_PROFESIONALES',
  GRUPO_4_COMIDAS_TRANSPORTE = 'GRUPO_4_COMIDAS_TRANSPORTE',
}

export enum EstadoDeclaracionTributaria {
  BORRADOR = 'BORRADOR',
  CONTABILIZADA = 'CONTABILIZADA',
  PAGADA = 'PAGADA',
  ANULADA = 'ANULADA',
}

@Entity({ name: 'trib_declaraciones', schema: 'contabilidad' })
@Index(['empresa_id', 'anio', 'tipo'])
export class DeclaracionTributaria {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  empresa_id: string;

  @ManyToOne(() => Empresa, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'empresa_id' })
  empresa: Empresa;

  @Column({ type: 'enum', enum: TipoDeclaracionTributaria })
  tipo: TipoDeclaracionTributaria;

  @Column({ type: 'int' })
  anio: number;

  @Column({ type: 'int' })
  periodo: number; // Mes (1-12), Bimestre (1-6), Cuatrimestre (1-3) o Anual (1)

  @Column({ type: 'varchar', length: 20, nullable: true })
  municipio_dane?: string | null;

  @Column({ type: 'jsonb' })
  datos_liquidacion: Record<string, any>;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  valor_a_pagar: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  saldo_a_favor: number;

  @Column({
    type: 'enum',
    enum: EstadoDeclaracionTributaria,
    default: EstadoDeclaracionTributaria.BORRADOR,
  })
  estado: EstadoDeclaracionTributaria;

  @Column({ type: 'uuid', nullable: true })
  asiento_causacion_id?: string | null;

  @Column({ type: 'uuid', nullable: true })
  asiento_pago_id?: string | null;

  @Column({ type: 'date', nullable: true })
  fecha_pago?: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  referencia_pago?: string | null;

  @Column({ type: 'uuid', nullable: true })
  created_by?: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;
}

@Entity({ name: 'trib_tarifas_rst', schema: 'contabilidad' })
@Unique(['empresa_id', 'codigo'])
@Index(['empresa_id', 'grupo_actividad', 'activo'])
export class TarifaRst {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  empresa_id: string;

  @ManyToOne(() => Empresa, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'empresa_id' })
  empresa: Empresa;

  @Column({ type: 'varchar', length: 40 })
  codigo: string;

  @Column({ type: 'enum', enum: GrupoActividadRst })
  grupo_actividad: GrupoActividadRst;

  @Column({ type: 'varchar', length: 220 })
  descripcion: string;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  uvt_desde: number;

  @Column({ type: 'decimal', precision: 12, scale: 2 })
  uvt_hasta: number;

  @Column({ type: 'decimal', precision: 6, scale: 3 })
  tarifa_consolidada_pct: number;

  @Column({ type: 'boolean', default: true })
  activo: boolean;

  @Column({ type: 'boolean', default: false })
  en_uso: boolean;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updated_at: Date;
}
