import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ImpuestoRegla } from './entities/impuesto-regla.entity.js';
import { Empresa } from '../empresas/entities/empresa.entity.js';
import { PucCuenta } from '../puc/entities/puc.entity.js';
import { Tercero } from '../terceros/entities/tercero.entity.js';
import { NominaParametroAnual } from '../nomina/entities/nomina-maestros.entity.js';
import { ImpuestosService } from './impuestos.service.js';
import { ImpuestosController } from './impuestos.controller.js';

@Module({
  imports: [TypeOrmModule.forFeature([ImpuestoRegla, Empresa, PucCuenta, Tercero, NominaParametroAnual])],
  controllers: [ImpuestosController],
  providers: [ImpuestosService],
  exports: [ImpuestosService, TypeOrmModule],
})
export class ImpuestosModule {}
