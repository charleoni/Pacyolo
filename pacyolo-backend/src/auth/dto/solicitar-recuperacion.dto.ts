import { IsEmail, IsNotEmpty } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class SolicitarRecuperacionDto {
  @ApiProperty({
    description: 'Correo electrónico registrado del usuario',
    example: 'contador@empresa.com',
  })
  @IsEmail({}, { message: 'Debe proporcionar un correo electrónico válido.' })
  @IsNotEmpty({ message: 'El correo electrónico es obligatorio.' })
  email: string;
}
