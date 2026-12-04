import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PeriodoContable } from './entities/periodo-contable.entity.js';
import { CierreEjercicio } from './entities/cierre-ejercicio.entity.js';
import { Asiento } from '../asientos/entities/asiento.entity.js';
import { BorradorIntegracion } from '../integracion/entities/borrador-integracion.entity.js';
import { PucCuenta } from '../puc/entities/puc.entity.js';
import { PeriodosService } from './periodos.service.js';
import { PeriodosController } from './periodos.controller.js';
import { CierreAnualService } from './cierre-anual.service.js';
import { CierreAnualController } from './cierre-anual.controller.js';
import { AuditoriaModule } from '../auditoria/auditoria.module.js';
import { AsientosModule } from '../asientos/asientos.module.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      PeriodoContable,
      CierreEjercicio,
      Asiento,
      BorradorIntegracion,
      PucCuenta,
    ]),
    AuditoriaModule,
    forwardRef(() => AsientosModule),
  ],
  controllers: [PeriodosController, CierreAnualController],
  providers: [PeriodosService, CierreAnualService],
  exports: [PeriodosService, CierreAnualService, TypeOrmModule],
})
export class CierresModule {}
