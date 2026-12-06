import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { JwtPayload } from './interfaces/jwt-payload.interface.js';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(configService: ConfigService) {
    const isProd = process.env.NODE_ENV === 'production';
    const jwtSecret = configService.get<string>('JWT_SECRET');
    if (isProd && !jwtSecret) {
      throw new Error('JWT_SECRET es obligatorio en entorno de producción.');
    }
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey:
        jwtSecret || 'pacyolo_jwt_secret_dev_2026_super_seguro_firmado_niif',
    });
  }

  async validate(payload: JwtPayload) {
    if (!payload || !payload.sub) {
      throw new UnauthorizedException('Token JWT inválido o sin identidad');
    }
    return payload; // Inyecta el payload como req.user
  }
}
