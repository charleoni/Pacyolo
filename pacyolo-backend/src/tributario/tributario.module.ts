import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ExogenaMapeoPuc, DeclaracionTributaria, TarifaRst } from './entities/tributario.entity.js';
import { AsientoLinea } from '../asientos/entities/asiento.entity.js';
import { PucCuenta } from '../puc/entities/puc.entity.js';
import { Tercero } from '../terceros/entities/tercero.entity.js';
import { NominaDetalle } from '../nomina/entities/nomina-liquidacion.entity.js';
import { NominaParametroAnual } from '../nomina/entities/nomina-maestros.entity.js';
import { Empresa } from '../empresas/entities/empresa.entity.js';
import { DeclaracionesService } from './declaraciones.service.js';
import { ExogenaCertificadosService } from './exogena-certificados.service.js';
import { PreAuditoriaTributariaService } from './pre-auditoria-tributaria.service.js';
import { TributarioController } from './tributario.controller.js';
import { AsientosModule } from '../asientos/asientos.module.js';
import { AuditoriaModule } from '../auditoria/auditoria.module.js';
import { CierresModule } from '../cierres/cierres.module.js';
import { AuthModule } from '../auth/auth.module.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ExogenaMapeoPuc,
      DeclaracionTributaria,
      TarifaRst,
      AsientoLinea,
      PucCuenta,
      Tercero,
      NominaDetalle,
      NominaParametroAnual,
      Empresa,
    ]),
    AsientosModule,
    AuditoriaModule,
    CierresModule,
    AuthModule,
  ],
  controllers: [TributarioController],
  providers: [DeclaracionesService, ExogenaCertificadosService, PreAuditoriaTributariaService],
  exports: [DeclaracionesService, ExogenaCertificadosService, PreAuditoriaTributariaService, TypeOrmModule],
})
export class TributarioModule {}
