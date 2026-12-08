import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  Unique,
} from 'typeorm';
import { Empresa } from '../../empresas/entities/empresa.entity.js';
import { Tercero } from '../../terceros/entities/tercero.entity.js';
import { PucCuenta } from '../../puc/entities/puc.entity.js';
import { Bodega } from '../../parametros/entities/bodega.entity.js';
import { Asiento } from '../../asientos/entities/asiento.entity.js';

@Entity({ name: 'teso_cajas_mayores', schema: 'contabilidad' })
@Unique(['empresa_id', 'codigo'])
export class CajaMayor {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  empresa_id: string;

  @ManyToOne(() => Empresa, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'empresa_id' })
  empresa: Empresa;

  @Column({ type: 'varchar', length: 30 })
  codigo: string; // CMY-01

  @Column({ type: 'varchar', length: 150 })
  nombre: string; // Caja Principal Mostrador

  @Column({ type: 'uuid' })
  @Index()
  cuenta_puc_id: string; // Auxiliar 110505XX

  @ManyToOne(() => PucCuenta)
  @JoinColumn({ name: 'cuenta_puc_id' })
  cuenta_puc: PucCuenta;

  @Column({ type: 'uuid', nullable: true })
  cajero_responsable_id: string | null;

  @ManyToOne(() => Tercero, { nullable: true })
  @JoinColumn({ name: 'cajero_responsable_id' })
  cajero_responsable: Tercero | null;

  @Column({ type: 'uuid', nullable: true })
  bodega_id: string | null;

  @ManyToOne(() => Bodega, { nullable: true })
  @JoinColumn({ name: 'bodega_id' })
  bodega: Bodega | null;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  base_sugerida: number;

  @Column({ type: 'boolean', default: true })
  activa: boolean;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updated_at: Date;
}

@Entity({ name: 'teso_cajas_turnos', schema: 'contabilidad' })
@Index(['empresa_id', 'caja_mayor_id', 'estado'])
export class TurnoCajaMayor {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  empresa_id: string;

  @Column({ type: 'varchar', length: 40 })
  codigo_turno: string; // TUR-0001

  @Column({ type: 'uuid' })
  caja_mayor_id: string;

  @ManyToOne(() => CajaMayor, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'caja_mayor_id' })
  caja_mayor: CajaMayor;

  @Column({ type: 'uuid', nullable: true })
  cajero_id: string | null;

  @Column({ type: 'varchar', length: 150, nullable: true })
  cajero_email: string | null;

  @Column({ type: 'date' })
  fecha_apertura: string;

  @Column({ type: 'date', nullable: true })
  fecha_cierre: string | null;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  base_inicial: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  total_ventas_efectivo: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  total_ventas_transferencia: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  total_ventas_tarjeta: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  total_recaudos_rc: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  total_traslados_salidas: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  efectivo_esperado: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  efectivo_contado: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  tarjeta_contada: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  transferencia_contada: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  diferencia_total: number;

  @Column({ type: 'varchar', length: 20, nullable: true })
  resultado: 'CUADRADO' | 'SOBRANTE' | 'FALTANTE' | null;

  @Column({ type: 'jsonb', nullable: true })
  desglose_denominaciones: Record<string, number> | null;

  @Column({ type: 'uuid', nullable: true })
  asiento_cierre_id: string | null;

  @ManyToOne(() => Asiento, { nullable: true })
  @JoinColumn({ name: 'asiento_cierre_id' })
  asiento_cierre: Asiento | null;

  @Column({ type: 'varchar', length: 20, default: 'ABIERTO' })
  estado: 'ABIERTO' | 'CERRADO';

  @Column({ type: 'text', nullable: true })
  observaciones_cierre: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updated_at: Date;
}

@Entity({ name: 'teso_traslados_fondos', schema: 'contabilidad' })
@Index(['empresa_id', 'fecha_traslado'])
export class TrasladoFondo {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  empresa_id: string;

  @Column({ type: 'varchar', length: 40 })
  codigo_traslado: string; // TRS-0001

  @Column({ type: 'date' })
  fecha_traslado: string;

  @Column({ type: 'uuid' })
  cuenta_origen_id: string;

  @ManyToOne(() => PucCuenta)
  @JoinColumn({ name: 'cuenta_origen_id' })
  cuenta_origen: PucCuenta;

  @Column({ type: 'uuid' })
  cuenta_destino_id: string;

  @ManyToOne(() => PucCuenta)
  @JoinColumn({ name: 'cuenta_destino_id' })
  cuenta_destino: PucCuenta;

  @Column({ type: 'decimal', precision: 16, scale: 2 })
  monto: number;

  @Column({ type: 'varchar', length: 120, nullable: true })
  referencia: string | null;

  @Column({ type: 'varchar', length: 255 })
  concepto: string;

  @Column({ type: 'uuid', nullable: true })
  asiento_id: string | null;

  @ManyToOne(() => Asiento, { nullable: true })
  @JoinColumn({ name: 'asiento_id' })
  asiento: Asiento | null;

  @Column({ type: 'varchar', length: 20, default: 'CONTABILIZADO' })
  estado: 'CONTABILIZADO' | 'ANULADO';

  @Column({ type: 'uuid', nullable: true })
  creado_por_id: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;
}
