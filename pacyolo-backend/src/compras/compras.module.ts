import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OrdenCompra } from './entities/orden-compra.entity.js';
import { OrdenCompraLinea } from './entities/orden-compra-linea.entity.js';
import { Tercero } from '../terceros/entities/tercero.entity.js';
import { Articulo } from '../inventarios/entities/articulo.entity.js';
import { SaldoBodega } from '../inventarios/entities/saldo-bodega.entity.js';
import { KardexMovimiento } from '../inventarios/entities/kardex-movimiento.entity.js';
import { Bodega } from '../parametros/entities/bodega.entity.js';
import { PucCuenta } from '../puc/entities/puc.entity.js';
import { ReglaAprobacionCompra } from '../parametros/entities/regla-aprobacion-compra.entity.js';
import { CxpModule } from '../cxp/cxp.module.js';
import { AsientosModule } from '../asientos/asientos.module.js';
import { AuditoriaModule } from '../auditoria/auditoria.module.js';
import { ComprasService } from './compras.service.js';
import { ComprasController } from './compras.controller.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      OrdenCompra,
      OrdenCompraLinea,
      Tercero,
      Articulo,
      SaldoBodega,
      KardexMovimiento,
      Bodega,
      PucCuenta,
      ReglaAprobacionCompra,
    ]),
    CxpModule,
    AsientosModule,
    AuditoriaModule,
  ],
  controllers: [ComprasController],
  providers: [ComprasService],
  exports: [ComprasService, TypeOrmModule],
})
export class ComprasModule {}
