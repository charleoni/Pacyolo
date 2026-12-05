import { IsNotEmpty, IsString, MinLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CambiarClaveDto {
  @ApiProperty({ description: 'Contraseña actual del usuario autenticado' })
  @IsString()
  @IsNotEmpty({ message: 'La contraseña actual es obligatoria' })
  clave_actual: string;

  @ApiProperty({ description: 'Nueva contraseña (mínimo 8 caracteres)' })
  @IsString()
  @MinLength(8, { message: 'La nueva contraseña debe tener al menos 8 caracteres' })
  nueva_clave: string;
}
