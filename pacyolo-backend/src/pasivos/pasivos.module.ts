import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ObligacionFinanciera, ObligacionCuota } from './entities/obligacion-financiera.entity.js';
import { Tercero } from '../terceros/entities/tercero.entity.js';
import { PucCuenta } from '../puc/entities/puc.entity.js';
import { TipoPasivoObligacion } from '../parametros/entities/tipo-pasivo-obligacion.entity.js';
import { AsientosModule } from '../asientos/asientos.module.js';
import { AuditoriaModule } from '../auditoria/auditoria.module.js';
import { PasivosService } from './pasivos.service.js';
import { PasivosController } from './pasivos.controller.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ObligacionFinanciera,
      ObligacionCuota,
      Tercero,
      PucCuenta,
      TipoPasivoObligacion,
    ]),
    AsientosModule,
    AuditoriaModule,
  ],
  controllers: [PasivosController],
  providers: [PasivosService],
  exports: [PasivosService],
})
export class PasivosModule {}
