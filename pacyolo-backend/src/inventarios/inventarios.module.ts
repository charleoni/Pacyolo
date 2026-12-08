import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Articulo } from './entities/articulo.entity.js';
import { SaldoBodega } from './entities/saldo-bodega.entity.js';
import { KardexMovimiento } from './entities/kardex-movimiento.entity.js';
import { EntradaAlmacen } from './entities/entrada-almacen.entity.js';
import { EntradaAlmacenLinea } from './entities/entrada-almacen-linea.entity.js';
import { NotaAjuste } from './entities/nota-ajuste.entity.js';
import { NotaAjusteLinea } from './entities/nota-ajuste-linea.entity.js';
import { LoteArticulo } from './entities/lote-articulo.entity.js';
import { PresentacionArticulo } from './entities/presentacion-articulo.entity.js';
import { ComboComponente } from './entities/combo-componente.entity.js';
import { ListaPrecio, ListaPrecioItem } from './entities/lista-precio.entity.js';
import { Bodega } from '../parametros/entities/bodega.entity.js';
import { TipoMovimiento } from '../parametros/entities/tipo-movimiento.entity.js';
import { PucCuenta } from '../puc/entities/puc.entity.js';
import { CxpModule } from '../cxp/cxp.module.js';
import { AsientosModule } from '../asientos/asientos.module.js';
import { AuditoriaModule } from '../auditoria/auditoria.module.js';
import { InventariosService } from './inventarios.service.js';
import { InventariosController } from './inventarios.controller.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Articulo,
      SaldoBodega,
      KardexMovimiento,
      EntradaAlmacen,
      EntradaAlmacenLinea,
      NotaAjuste,
      NotaAjusteLinea,
      LoteArticulo,
      PresentacionArticulo,
      ComboComponente,
      ListaPrecio,
      ListaPrecioItem,
      Bodega,
      TipoMovimiento,
      PucCuenta,
    ]),
    CxpModule,
    AsientosModule,
    AuditoriaModule,
  ],
  controllers: [InventariosController],
  providers: [InventariosService],
  exports: [InventariosService, TypeOrmModule],
})
export class InventariosModule {}
