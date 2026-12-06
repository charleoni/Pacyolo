import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';

export class ToggleEstadoEmpresaDto {
  @ApiProperty({ example: true, description: 'Estado activo o suspendido de la empresa tenant' })
  @IsBoolean()
  activo: boolean;
}
