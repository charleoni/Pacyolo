import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  NominaParametroAnual,
  NominaContrato,
} from './entities/nomina-maestros.entity.js';
import {
  NominaPeriodo,
  NominaDetalle,
  NominaDetalleConcepto,
} from './entities/nomina-liquidacion.entity.js';
import {
  NominaContratoHistorial,
  NominaLibranzaPrestamo,
} from './entities/nomina-novedades-contratos.entity.js';
import { Tercero } from '../terceros/entities/tercero.entity.js';
import { NominaConcepto } from '../parametros/entities/nomina-concepto.entity.js';
import { NominaTipoContratoConfig } from '../parametros/entities/nomina-tipo-contrato-config.entity.js';
import { PucCuenta } from '../puc/entities/puc.entity.js';
import { Empresa } from '../empresas/entities/empresa.entity.js';
import { NominaService } from './nomina.service.js';
import { NominaController } from './nomina.controller.js';
import { AsientosModule } from '../asientos/asientos.module.js';
import { AuditoriaModule } from '../auditoria/auditoria.module.js';
import { CierresModule } from '../cierres/cierres.module.js';
import { AuthModule } from '../auth/auth.module.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      NominaParametroAnual,
      NominaContrato,
      NominaPeriodo,
      NominaDetalle,
      NominaDetalleConcepto,
      NominaContratoHistorial,
      NominaLibranzaPrestamo,
      Tercero,
      NominaConcepto,
      NominaTipoContratoConfig,
      PucCuenta,
      Empresa,
    ]),
    AsientosModule,
    AuditoriaModule,
    CierresModule,
    AuthModule,
  ],
  controllers: [NominaController],
  providers: [NominaService],
  exports: [NominaService, TypeOrmModule],
})
export class NominaModule {}
