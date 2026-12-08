import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString, IsUUID } from 'class-validator';

export class AnularCxpDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  empresa_id?: string;

  @ApiProperty({ example: 'Factura registrada por error / cambio de proveedor' })
  @IsString()
  @IsNotEmpty()
  motivo: string;
}
