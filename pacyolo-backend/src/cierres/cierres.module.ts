import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PeriodoContable } from './entities/periodo-contable.entity.js';
import { CierreEjercicio } from './entities/cierre-ejercicio.entity.js';
import {
  PresupuestoContable,
  PresupuestoContableLinea,
} from './entities/presupuesto-contable.entity.js';
import { CentroCosto } from '../parametros/entities/centro-costo.entity.js';
import { Asiento, AsientoLinea } from '../asientos/entities/asiento.entity.js';
import { BorradorIntegracion } from '../integracion/entities/borrador-integracion.entity.js';
import { PucCuenta } from '../puc/entities/puc.entity.js';
import { ActivoFijo } from '../activos-fijos/entities/activo-fijo.entity.js';
import { DepreciacionActivo } from '../activos-fijos/entities/depreciacion-movimiento.entity.js';
import { CuentaBancaria } from '../tesoreria/entities/cuenta-bancaria.entity.js';
import { ConciliacionBancaria } from '../tesoreria/entities/conciliacion-bancaria.entity.js';
import { PeriodosService } from './periodos.service.js';
import { PeriodosController } from './periodos.controller.js';
import { CierreAnualService } from './cierre-anual.service.js';
import { CierreAnualController } from './cierre-anual.controller.js';
import { DiferenciaCambioService } from './diferencia-cambio.service.js';
import { DiferenciaCambioController } from './diferencia-cambio.controller.js';
import { ConsultasJerarquicasService } from './consultas-jerarquicas.service.js';
import { ConsultasJerarquicasController } from './consultas-jerarquicas.controller.js';
import { LibrosOficialesService } from './libros-oficiales.service.js';
import { LibrosOficialesController } from './libros-oficiales.controller.js';
import { EstadosFinancierosService } from './estados-financieros.service.js';
import { EstadosFinancierosController } from './estados-financieros.controller.js';
import { PresupuestosService } from './presupuestos.service.js';
import { PresupuestosController } from './presupuestos.controller.js';
import { AuditoriaModule } from '../auditoria/auditoria.module.js';
import { AsientosModule } from '../asientos/asientos.module.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      PeriodoContable,
      CierreEjercicio,
      PresupuestoContable,
      PresupuestoContableLinea,
      CentroCosto,
      Asiento,
      AsientoLinea,
      BorradorIntegracion,
      PucCuenta,
      ActivoFijo,
      DepreciacionActivo,
      CuentaBancaria,
      ConciliacionBancaria,
    ]),
    AuditoriaModule,
    forwardRef(() => AsientosModule),
  ],
  controllers: [
    PeriodosController,
    CierreAnualController,
    DiferenciaCambioController,
    ConsultasJerarquicasController,
    LibrosOficialesController,
    EstadosFinancierosController,
    PresupuestosController,
  ],
  providers: [
    PeriodosService,
    CierreAnualService,
    DiferenciaCambioService,
    ConsultasJerarquicasService,
    LibrosOficialesService,
    EstadosFinancierosService,
    PresupuestosService,
  ],
  exports: [
    PeriodosService,
    CierreAnualService,
    DiferenciaCambioService,
    ConsultasJerarquicasService,
    LibrosOficialesService,
    EstadosFinancierosService,
    PresupuestosService,
    TypeOrmModule,
  ],
})
export class CierresModule {}
