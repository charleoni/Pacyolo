import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ActivoFijo } from './entities/activo-fijo.entity.js';
import {
  DepreciacionActivo,
  MovimientoActivoFijo,
} from './entities/depreciacion-movimiento.entity.js';
import { PucCuenta } from '../puc/entities/puc.entity.js';
import { ActivosFijosService } from './activos-fijos.service.js';
import { ActivosFijosController } from './activos-fijos.controller.js';
import { AsientosModule } from '../asientos/asientos.module.js';
import { AuditoriaModule } from '../auditoria/auditoria.module.js';
import { PucModule } from '../puc/puc.module.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ActivoFijo,
      DepreciacionActivo,
      MovimientoActivoFijo,
      PucCuenta,
    ]),
    AsientosModule,
    AuditoriaModule,
    PucModule,
  ],
  controllers: [ActivosFijosController],
  providers: [ActivosFijosService],
  exports: [ActivosFijosService, TypeOrmModule],
})
export class ActivosFijosModule {}
