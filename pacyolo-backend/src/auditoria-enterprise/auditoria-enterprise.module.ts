import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Asiento, AsientoLinea } from '../asientos/entities/asiento.entity.js';
import { CuentaPorCobrar } from '../cxc/entities/cuenta-por-cobrar.entity.js';
import { CuentaPorPagar } from '../cxp/entities/cuenta-por-pagar.entity.js';
import { SaldoBodega } from '../inventarios/entities/saldo-bodega.entity.js';
import { ActivoFijo } from '../activos-fijos/entities/activo-fijo.entity.js';
import { PeriodoContable } from '../cierres/entities/periodo-contable.entity.js';
import { AuditoriaLog } from '../auditoria/entities/auditoria-log.entity.js';
import { AuditoriaModule } from '../auditoria/auditoria.module.js';
import { Empresa } from '../empresas/entities/empresa.entity.js';
import { PucCuenta } from '../puc/entities/puc.entity.js';
import { CierresModule } from '../cierres/cierres.module.js';
import { CertificacionAuditoria, XbrlMapeoPuc } from './entities/xbrl-mapeo.entity.js';
import { AuditoriaSustantivaService } from './auditoria-sustantiva.service.js';
import { XbrlService } from './xbrl.service.js';
import { AuditoriaEnterpriseController } from './auditoria-enterprise.controller.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Asiento,
      AsientoLinea,
      CuentaPorCobrar,
      CuentaPorPagar,
      SaldoBodega,
      ActivoFijo,
      PeriodoContable,
      AuditoriaLog,
      Empresa,
      PucCuenta,
      XbrlMapeoPuc,
      CertificacionAuditoria,
    ]),
    AuditoriaModule,
    CierresModule,
  ],
  controllers: [AuditoriaEnterpriseController],
  providers: [AuditoriaSustantivaService, XbrlService],
  exports: [AuditoriaSustantivaService, XbrlService],
})
export class AuditoriaEnterpriseModule {}
