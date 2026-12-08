import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthService } from './auth.service.js';
import { AuthController } from './auth.controller.js';
import { JwtStrategy } from './jwt.strategy.js';
import { MailService } from './mail.service.js';
import { UsuariosModule } from '../usuarios/usuarios.module.js';
import { AuditoriaModule } from '../auditoria/auditoria.module.js';
import { PasswordResetToken } from './entities/password-reset-token.entity.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([PasswordResetToken]),
    UsuariosModule,
    AuditoriaModule,
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        const jwtSecret = configService.get<string>('JWT_SECRET');
        if (process.env.NODE_ENV === 'production' && !jwtSecret) {
          throw new Error('JWT_SECRET es obligatorio en entorno de producción.');
        }
        return {
          secret:
            jwtSecret || 'pacyolo_jwt_secret_dev_2026_super_seguro_firmado_niif',
          signOptions: {
            expiresIn: (configService.get<string>('JWT_EXPIRATION', '8h')) as any,
          },
        };
      },
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, JwtStrategy, MailService],
  exports: [AuthService, MailService, JwtModule, PassportModule],
})
export class AuthModule {}
