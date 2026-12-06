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

export enum GrupoNiifXbrl {
  GRUPO_1_PLENAS = 'GRUPO_1_PLENAS',
  GRUPO_2_PYMES = 'GRUPO_2_PYMES',
}

@Entity({ name: 'aud_xbrl_mapeo_puc', schema: 'contabilidad' })
@Unique(['empresa_id', 'puc_id', 'grupo_niif'])
@Index(['empresa_id', 'grupo_niif'])
export class XbrlMapeoPuc {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  empresa_id: string;

  @ManyToOne(() => Empresa, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'empresa_id' })
  empresa: Empresa;

  @Column({ type: 'uuid' })
  @Index()
  puc_id: string;

  @ManyToOne(() => PucCuenta, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'puc_id' })
  puc: PucCuenta;

  @Column({ type: 'enum', enum: GrupoNiifXbrl, default: GrupoNiifXbrl.GRUPO_2_PYMES })
  grupo_niif: GrupoNiifXbrl;

  @Column({ type: 'varchar', length: 120 })
  etiqueta_xbrl: string;

  @Column({ type: 'varchar', length: 40 })
  estado_financiero: string; // ESF | ERI | EFE | ECP

  @Column({ type: 'varchar', length: 200, nullable: true })
  descripcion_taxonomia: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updated_at: Date;
}

@Entity({ name: 'aud_certificaciones_enterprise', schema: 'contabilidad' })
@Index(['empresa_id', 'created_at'])
export class CertificacionAuditoria {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  empresa_id: string;

  @ManyToOne(() => Empresa, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'empresa_id' })
  empresa: Empresa;

  @Column({ type: 'varchar', length: 30 })
  consecutivo: string;

  @Column({ type: 'date' })
  fecha_corte: string;

  @Column({ type: 'int', default: 100 })
  puntaje_salud: number;

  @Column({ type: 'varchar', length: 30 })
  dictamen: string; // 'LIMPIO' | 'CON_SALVEDADES' | 'CRITICO'

  @Column({ type: 'varchar', length: 64 })
  hash_certificacion: string;

  @Column({ type: 'jsonb' })
  resumen_pruebas: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  emitido_por: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;
}
