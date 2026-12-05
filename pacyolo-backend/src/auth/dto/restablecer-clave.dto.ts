import { IsEmail, IsNotEmpty, IsString, MinLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class RestablecerClaveDto {
  @ApiProperty({
    description: 'Correo electrónico registrado del usuario',
    example: 'contador@empresa.com',
  })
  @IsEmail({}, { message: 'Debe proporcionar un correo electrónico válido.' })
  @IsNotEmpty({ message: 'El correo electrónico es obligatorio.' })
  email: string;

  @ApiProperty({
    description: 'Código de recuperación temporal enviado o generado para el usuario',
    example: 'A1B2C3D4',
  })
  @IsString({ message: 'El código debe ser una cadena de texto.' })
  @IsNotEmpty({ message: 'El código de recuperación es obligatorio.' })
  codigo: string;

  @ApiProperty({
    description: 'Nueva contraseña (mínimo 8 caracteres)',
    example: 'NuevaClaveSegura2026*',
  })
  @IsString({ message: 'La nueva contraseña debe ser una cadena de texto.' })
  @MinLength(8, { message: 'La nueva contraseña debe tener al menos 8 caracteres.' })
  nueva_password: string;
}
