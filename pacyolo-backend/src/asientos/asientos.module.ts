import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Asiento, AsientoLinea } from './entities/asiento.entity.js';
import {
  AsientoRecurrente,
  AsientoRecurrenteLinea,
} from './entities/asiento-recurrente.entity.js';
import { PucCuenta } from '../puc/entities/puc.entity.js';
import { AsientosService } from './asientos.service.js';
import { AsientosController } from './asientos.controller.js';
import { AsientosRecurrentesService } from './asientos-recurrentes.service.js';
import { AsientosRecurrentesController } from './asientos-recurrentes.controller.js';
import { AutoSchedulerService } from './auto-scheduler.service.js';
import { CierresModule } from '../cierres/cierres.module.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Asiento,
      AsientoLinea,
      AsientoRecurrente,
      AsientoRecurrenteLinea,
      PucCuenta,
    ]),
    forwardRef(() => CierresModule),
  ],
  controllers: [AsientosRecurrentesController, AsientosController],
  providers: [AsientosService, AsientosRecurrentesService, AutoSchedulerService],
  exports: [AsientosService, AsientosRecurrentesService, AutoSchedulerService, TypeOrmModule],
})
export class AsientosModule {}
