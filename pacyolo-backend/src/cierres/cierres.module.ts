import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PeriodoContable } from './entities/periodo-contable.entity.js';
import { CierreEjercicio } from './entities/cierre-ejercicio.entity.js';
import { PeriodosService } from './periodos.service.js';
import { PeriodosController } from './periodos.controller.js';
import { AuditoriaModule } from '../auditoria/auditoria.module.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([PeriodoContable, CierreEjercicio]),
    AuditoriaModule,
  ],
  controllers: [PeriodosController],
  providers: [PeriodosService],
  exports: [PeriodosService, TypeOrmModule],
})
export class CierresModule {}
