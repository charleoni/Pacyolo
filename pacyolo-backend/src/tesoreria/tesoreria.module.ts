import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CajaMenor } from './entities/caja-menor.entity.js';
import { CajaMenorGasto } from './entities/caja-menor-gasto.entity.js';
import { CajaMenorArqueo } from './entities/caja-menor-arqueo.entity.js';
import { CuentaBancaria } from './entities/cuenta-bancaria.entity.js';
import { ExtractoBancario, ExtractoBancarioLinea } from './entities/extracto-bancario.entity.js';
import { ConciliacionBancaria, ConciliacionPartida } from './entities/conciliacion-bancaria.entity.js';
import { PagoRecurrente } from './entities/pago-recurrente.entity.js';
import { ProgramacionPago, ProgramacionPagoDetalle } from './entities/programacion-pago.entity.js';
import { AnticipoProveedor } from './entities/anticipo-proveedor.entity.js';
import { CajaMayor, TurnoCajaMayor, TrasladoFondo } from './entities/caja-mayor.entity.js';
import { PucCuenta } from '../puc/entities/puc.entity.js';
import { Tercero } from '../terceros/entities/tercero.entity.js';
import { AsientoLinea } from '../asientos/entities/asiento.entity.js';
import { CuentaPorPagar } from '../cxp/entities/cuenta-por-pagar.entity.js';
import { PagoCxp } from '../cxp/entities/pago-cxp.entity.js';
import { ReglaAprobacionCompra } from '../parametros/entities/regla-aprobacion-compra.entity.js';
import { AsientosModule } from '../asientos/asientos.module.js';
import { AuditoriaModule } from '../auditoria/auditoria.module.js';
import { CxpModule } from '../cxp/cxp.module.js';
import { TesoreriaService } from './tesoreria.service.js';
import { TesoreriaController } from './tesoreria.controller.js';
import { ProgramadorPagosService } from './programador-pagos.service.js';
import { ProgramadorPagosController } from './programador-pagos.controller.js';
import { CajasMayoresService } from './cajas-mayores.service.js';
import { CajasMayoresController } from './cajas-mayores.controller.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      CajaMenor,
      CajaMenorGasto,
      CajaMenorArqueo,
      CuentaBancaria,
      ExtractoBancario,
      ExtractoBancarioLinea,
      ConciliacionBancaria,
      ConciliacionPartida,
      PagoRecurrente,
      ProgramacionPago,
      ProgramacionPagoDetalle,
      AnticipoProveedor,
      CajaMayor,
      TurnoCajaMayor,
      TrasladoFondo,
      PucCuenta,
      Tercero,
      AsientoLinea,
      CuentaPorPagar,
      PagoCxp,
      ReglaAprobacionCompra,
    ]),
    AsientosModule,
    AuditoriaModule,
    CxpModule,
  ],
  providers: [TesoreriaService, ProgramadorPagosService, CajasMayoresService],
  controllers: [TesoreriaController, ProgramadorPagosController, CajasMayoresController],
  exports: [TesoreriaService, ProgramadorPagosService, CajasMayoresService],
})
export class TesoreriaModule {}
