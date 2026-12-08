import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ActivoFijo } from './entities/activo-fijo.entity.js';
import {
  DepreciacionActivo,
  MovimientoActivoFijo,
} from './entities/depreciacion-movimiento.entity.js';
import {
  DiferidoAmortizable,
  AmortizacionDiferidoMov,
} from './entities/diferido-amortizable.entity.js';
import { PucCuenta } from '../puc/entities/puc.entity.js';
import { CategoriaActivoFijo } from '../parametros/entities/categoria-activo-fijo.entity.js';
import { UbicacionActivoFijo } from '../parametros/entities/ubicacion-activo-fijo.entity.js';
import { ActivosFijosService } from './activos-fijos.service.js';
import { ActivosFijosController } from './activos-fijos.controller.js';
import { DiferidosService } from './diferidos.service.js';
import { DiferidosController } from './diferidos.controller.js';
import { AsientosModule } from '../asientos/asientos.module.js';
import { AuditoriaModule } from '../auditoria/auditoria.module.js';
import { PucModule } from '../puc/puc.module.js';
import { ParametrosModule } from '../parametros/parametros.module.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ActivoFijo,
      DepreciacionActivo,
      MovimientoActivoFijo,
      DiferidoAmortizable,
      AmortizacionDiferidoMov,
      PucCuenta,
      CategoriaActivoFijo,
      UbicacionActivoFijo,
    ]),
    AsientosModule,
    AuditoriaModule,
    PucModule,
    ParametrosModule,
  ],
  controllers: [ActivosFijosController, DiferidosController],
  providers: [ActivosFijosService, DiferidosService],
  exports: [ActivosFijosService, DiferidosService, TypeOrmModule],
})
export class ActivosFijosModule {}
