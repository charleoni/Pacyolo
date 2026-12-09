import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { EmpresasModule } from './empresas/empresas.module.js';
import { TercerosModule } from './terceros/terceros.module.js';
import { PucModule } from './puc/puc.module.js';
import { AsientosModule } from './asientos/asientos.module.js';
import { ImpuestosModule } from './impuestos/impuestos.module.js';
import { MapeoModule } from './mapeo/mapeo.module.js';
import { CxpModule } from './cxp/cxp.module.js';
import { IntegracionModule } from './integracion/integracion.module.js';
import { WebhooksModule } from './webhooks/webhooks.module.js';
import { UsuariosModule } from './usuarios/usuarios.module.js';
import { AuthModule } from './auth/auth.module.js';
import { AuditoriaModule } from './auditoria/auditoria.module.js';
import { ParametrosModule } from './parametros/parametros.module.js';
import { InventariosModule } from './inventarios/inventarios.module.js';
import { ComprasModule } from './compras/compras.module.js';
import { VentasModule } from './ventas/ventas.module.js';
import { CxcModule } from './cxc/cxc.module.js';
import { TesoreriaModule } from './tesoreria/tesoreria.module.js';
import { CierresModule } from './cierres/cierres.module.js';
import { ActivosFijosModule } from './activos-fijos/activos-fijos.module.js';
import { NominaModule } from './nomina/nomina.module.js';
import { TributarioModule } from './tributario/tributario.module.js';
import { AuditoriaEnterpriseModule } from './auditoria-enterprise/auditoria-enterprise.module.js';
import { PasivosModule } from './pasivos/pasivos.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        type: 'postgres',
        host: configService.get<string>('DB_HOST', '100.120.112.79'),
        port: configService.get<number>('DB_PORT', 5432),
        username: configService.get<string>('DB_USERNAME', 'propiedad_horizontal_dev'),
        password: configService.get<string>('DB_PASSWORD'),
        database: configService.get<string>('DB_NAME', 'pacyolo_dev'),
        autoLoadEntities: true,
        synchronize:
          configService.get<string>('DB_SYNCHRONIZE') !== undefined
            ? configService.get<string>('DB_SYNCHRONIZE') === 'true'
            : configService.get<string>('NODE_ENV') !== 'production',
        ssl: configService.get<string>('DB_SSL') === 'true' ? { rejectUnauthorized: false } : false,
      }),
    }),
    EmpresasModule,
    TercerosModule,
    PucModule,
    AsientosModule,
    ImpuestosModule,
    MapeoModule,
    CxpModule,
    IntegracionModule,
    WebhooksModule,
    UsuariosModule,
    AuthModule,
    AuditoriaModule,
    ParametrosModule,
    InventariosModule,
    ComprasModule,
    VentasModule,
    CxcModule,
    TesoreriaModule,
    CierresModule,
    ActivosFijosModule,
    NominaModule,
    TributarioModule,
    AuditoriaEnterpriseModule,
    PasivosModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
