import { IsEnum, IsOptional, IsString, IsUUID, Matches, MaxLength } from 'class-validator';
import { GrupoNiifXbrl } from '../entities/xbrl-mapeo.entity.js';

export class EjecutarAuditoriaDto {
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'fecha_corte debe tener formato YYYY-MM-DD' })
  fecha_corte?: string;
}

export class ExportarXbrlDto {
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'fecha_inicio debe tener formato YYYY-MM-DD' })
  fecha_inicio: string;

  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'fecha_corte debe tener formato YYYY-MM-DD' })
  fecha_corte: string;

  @IsOptional()
  @IsEnum(GrupoNiifXbrl)
  grupo_niif?: GrupoNiifXbrl;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  codigo_ciiu?: string;
}

export class UpsertXbrlMapeoDto {
  @IsUUID()
  puc_id: string;

  @IsEnum(GrupoNiifXbrl)
  grupo_niif: GrupoNiifXbrl;

  @IsString()
  @MaxLength(120)
  etiqueta_xbrl: string;

  @IsString()
  @MaxLength(40)
  estado_financiero: string; // 'ESF' | 'ERI' | 'EFE' | 'ECP'

  @IsOptional()
  @IsString()
  @MaxLength(200)
  descripcion_taxonomia?: string;
}
