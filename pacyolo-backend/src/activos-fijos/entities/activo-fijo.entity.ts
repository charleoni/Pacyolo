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
import { CategoriaActivoFijo } from '../../parametros/entities/categoria-activo-fijo.entity.js';
import { UbicacionActivoFijo } from '../../parametros/entities/ubicacion-activo-fijo.entity.js';

export enum EstadoActivoFijo {
  ACTIVO = 'ACTIVO',
  TOTALMENTE_DEPRECIADO = 'TOTALMENTE_DEPRECIADO',
  DADO_DE_BAJA = 'DADO_DE_BAJA',
  VENDIDO = 'VENDIDO',
  ANULADO = 'ANULADO',
}

@Entity({ name: 'act_activos_fijos', schema: 'contabilidad' })
@Unique(['empresa_id', 'codigo_placa'])
@Index(['empresa_id', 'estado'])
export class ActivoFijo {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  empresa_id: string;

  @ManyToOne(() => Empresa, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'empresa_id' })
  empresa: Empresa;

  @Column({ type: 'varchar', length: 50 })
  codigo_placa: string;

  @Column({ type: 'varchar', length: 180 })
  nombre: string;

  @Column({ type: 'text', nullable: true })
  descripcion?: string | null;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  categoria_id?: string | null;

  @ManyToOne(() => CategoriaActivoFijo, { nullable: true })
  @JoinColumn({ name: 'categoria_id' })
  categoria_ref?: CategoriaActivoFijo | null;

  @Column({ type: 'varchar', length: 80 })
  categoria: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  ubicacion_id?: string | null;

  @ManyToOne(() => UbicacionActivoFijo, { nullable: true })
  @JoinColumn({ name: 'ubicacion_id' })
  ubicacion_ref?: UbicacionActivoFijo | null;

  @Column({ type: 'varchar', length: 150, nullable: true })
  ubicacion_fisica?: string | null;

  @Column({ type: 'uuid', nullable: true })
  centro_costo_id?: string | null;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  proveedor_id?: string | null;

  @ManyToOne(() => Tercero, { nullable: true })
  @JoinColumn({ name: 'proveedor_id' })
  proveedor?: Tercero | null;

  @Column({ type: 'varchar', length: 80, nullable: true })
  factura_compra_ref?: string | null;

  @Column({ type: 'date' })
  fecha_adquisicion: Date;

  @Column({ type: 'date' })
  fecha_inicio_depreciacion: Date;

  @Column({ type: 'decimal', precision: 16, scale: 2 })
  costo_adquisicion: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  valor_salvamento: number;

  @Column({ type: 'int' })
  vida_util_meses: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  depreciacion_acumulada: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  deterioro_acumulado: number;

  @Column({ type: 'decimal', precision: 16, scale: 2 })
  valor_en_libros: number;

  @Column({
    type: 'enum',
    enum: EstadoActivoFijo,
    default: EstadoActivoFijo.ACTIVO,
  })
  estado: EstadoActivoFijo;

  @Column({ type: 'uuid' })
  @Index()
  cuenta_activo_id: string; // 15XX

  @ManyToOne(() => PucCuenta)
  @JoinColumn({ name: 'cuenta_activo_id' })
  cuenta_activo: PucCuenta;

  @Column({ type: 'uuid' })
  @Index()
  cuenta_depreciacion_gasto_id: string; // 5160 / 5260

  @ManyToOne(() => PucCuenta)
  @JoinColumn({ name: 'cuenta_depreciacion_gasto_id' })
  cuenta_depreciacion_gasto: PucCuenta;

  @Column({ type: 'uuid' })
  @Index()
  cuenta_depreciacion_acumulada_id: string; // 1592

  @ManyToOne(() => PucCuenta)
  @JoinColumn({ name: 'cuenta_depreciacion_acumulada_id' })
  cuenta_depreciacion_acumulada: PucCuenta;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  cuenta_deterioro_acumulado_id?: string | null; // 1599

  @ManyToOne(() => PucCuenta, { nullable: true })
  @JoinColumn({ name: 'cuenta_deterioro_acumulado_id' })
  cuenta_deterioro_acumulado?: PucCuenta | null;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  asiento_alta_id?: string | null;

  @Column({ type: 'uuid', nullable: true })
  created_by?: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updated_at: Date;
}
