import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ExogenaMapeoPuc, DeclaracionTributaria } from './entities/tributario.entity.js';
import { AsientoLinea } from '../asientos/entities/asiento.entity.js';
import { PucCuenta } from '../puc/entities/puc.entity.js';
import { Tercero } from '../terceros/entities/tercero.entity.js';
import { NominaDetalle } from '../nomina/entities/nomina-liquidacion.entity.js';
import { Empresa } from '../empresas/entities/empresa.entity.js';
import { DeclaracionesService } from './declaraciones.service.js';
import { ExogenaCertificadosService } from './exogena-certificados.service.js';
import { TributarioController } from './tributario.controller.js';
import { AsientosModule } from '../asientos/asientos.module.js';
import { AuditoriaModule } from '../auditoria/auditoria.module.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ExogenaMapeoPuc,
      DeclaracionTributaria,
      AsientoLinea,
      PucCuenta,
      Tercero,
      NominaDetalle,
      Empresa,
    ]),
    AsientosModule,
    AuditoriaModule,
  ],
  controllers: [TributarioController],
  providers: [DeclaracionesService, ExogenaCertificadosService],
  exports: [DeclaracionesService, ExogenaCertificadosService, TypeOrmModule],
})
export class TributarioModule {}
