import { ApiProperty } from '@nestjs/swagger';
import { IsInt, IsNotEmpty, IsNumber, IsUUID, Max, Min } from 'class-validator';

export class UpdateUvtDto {
  @ApiProperty({ description: 'ID de la empresa (Tenant)' })
  @IsUUID()
  @IsNotEmpty()
  empresa_id: string;

  @ApiProperty({ example: 2026, description: 'Año fiscal de vigencia de la UVT' })
  @IsInt()
  @Min(2020)
  @Max(2100)
  anio: number;

  @ApiProperty({ example: 52374, description: 'Valor oficial en COP de la UVT para el año' })
  @IsNumber()
  @Min(1)
  uvt: number;
}
