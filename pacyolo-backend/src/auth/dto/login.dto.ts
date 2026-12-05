import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsNotEmpty, IsOptional, IsString, Matches, MinLength } from 'class-validator';

export class LoginDto {
  @ApiProperty({
    example: 'contador@empresa.com',
    description: 'Correo electrónico corporativo del usuario',
  })
  @IsEmail({}, { message: 'El correo electrónico debe tener un formato válido.' })
  @IsNotEmpty({ message: 'El email es obligatorio.' })
  email: string;

  @ApiProperty({
    example: 'ClaveSegura2026*',
    description: 'Contraseña en texto plano para verificar contra el hash BCrypt',
  })
  @IsString({ message: 'La contraseña debe ser una cadena de texto.' })
  @IsNotEmpty({ message: 'La contraseña es obligatoria.' })
  @MinLength(6, { message: 'La contraseña debe tener al menos 6 caracteres.' })
  password: string;

  @ApiPropertyOptional({ description: 'Token firmado del CAPTCHA' })
  @IsOptional()
  @IsString()
  captcha_token?: string;

  @ApiPropertyOptional({ example: '48291', description: 'Código CAPTCHA de 5 dígitos' })
  @IsOptional()
  @IsString()
  @Matches(/^\d{5}$/, { message: 'El CAPTCHA debe ser de exactamente 5 dígitos numéricos.' })
  captcha_codigo?: string;
}
