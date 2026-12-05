import { ApiPropertyOptional, OmitType, PartialType } from '@nestjs/swagger';
import { IsBoolean, IsOptional } from 'class-validator';
import { CreateTerceroDto } from './create-tercero.dto.js';

export class UpdateTerceroDto extends PartialType(
  OmitType(CreateTerceroDto, ['empresa_id'] as const),
) {
  @ApiPropertyOptional({ default: true })
  @IsBoolean()
  @IsOptional()
  activo?: boolean;
}
