import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';

export class ToggleEstadoPucDto {
  @ApiProperty({ example: true, description: 'Activar o desactivar la cuenta contable' })
  @IsBoolean()
  activo: boolean;
}
