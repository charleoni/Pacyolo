import {
  Injectable,
  UnauthorizedException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, IsNull, MoreThan } from 'typeorm';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import { UsuariosService } from '../usuarios/usuarios.service.js';
import { AuditoriaService } from '../auditoria/auditoria.service.js';
import { MailService } from './mail.service.js';
import { PasswordResetToken } from './entities/password-reset-token.entity.js';
import { LoginDto } from './dto/login.dto.js';
import { SolicitarRecuperacionDto } from './dto/solicitar-recuperacion.dto.js';
import { RestablecerClaveDto } from './dto/restablecer-clave.dto.js';
import { CambiarClaveDto } from './dto/cambiar-clave.dto.js';
import { JwtPayload, JwtPayloadEmpresa } from './interfaces/jwt-payload.interface.js';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly usuariosService: UsuariosService,
    private readonly jwtService: JwtService,
    @InjectRepository(PasswordResetToken)
    private readonly resetTokenRepo: Repository<PasswordResetToken>,
    private readonly auditoriaService: AuditoriaService,
    private readonly mailService: MailService,
  ) {}

  private getCaptchaSecret(): string {
    if (process.env.NODE_ENV === 'production' && !process.env.JWT_SECRET) {
      throw new Error('JWT_SECRET es obligatorio para firmar CAPTCHA en producción.');
    }
    return (
      process.env.JWT_SECRET ||
      'pacyolo_captcha_secret_dev_2026_hmac_sha256'
    );
  }

  /**
   * Genera un CAPTCHA numérico de 5 dígitos en SVG + token firmado HMAC-SHA256 (válido 5 min)
   */
  generarCaptcha(): { captcha_token: string; svg_data_url: string } {
    const codigo = String(crypto.randomInt(10000, 100000));
    const exp = Date.now() + 5 * 60 * 1000;
    const firma = crypto
      .createHmac('sha256', this.getCaptchaSecret())
      .update(`${codigo}:${exp}`)
      .digest('hex');

    const digitosSvg = codigo
      .split('')
      .map((d, i) => {
        const x = 20 + i * 26 + crypto.randomInt(-2, 3);
        const y = 31 + crypto.randomInt(-4, 5);
        const rot = crypto.randomInt(-14, 15);
        const color = i % 2 === 0 ? '#a5b4fc' : '#6ee7b7';
        return `<text x="${x}" y="${y}" fill="${color}" font-family="monospace" font-size="24" font-weight="bold" transform="rotate(${rot} ${x} ${y})">${d}</text>`;
      })
      .join('');

    const lineasRuido = [0, 1, 2]
      .map(() => {
        const y1 = crypto.randomInt(6, 42);
        const y2 = crypto.randomInt(6, 42);
        return `<line x1="4" y1="${y1}" x2="156" y2="${y2}" stroke="#475569" stroke-width="1.2" opacity="0.65"/>`;
      })
      .join('');

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="46" viewBox="0 0 160 46"><rect width="160" height="46" rx="10" fill="#0f172a" stroke="#334155" stroke-width="1"/>${lineasRuido}${digitosSvg}</svg>`;
    const svgDataUrl = `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;

    return {
      captcha_token: `${exp}.${firma}`,
      svg_data_url: svgDataUrl,
    };
  }

  /**
   * Valida el CAPTCHA de 5 dígitos contra el token HMAC firmado
   */
  validarCaptcha(token?: string, codigo?: string): void {
    if (!token || !codigo || !/^\d{5}$/.test(codigo.trim())) {
      throw new BadRequestException('Código CAPTCHA de 5 dígitos requerido o con formato inválido.');
    }

    const partes = token.split('.');
    if (partes.length !== 2) {
      throw new BadRequestException('Token CAPTCHA inválido.');
    }

    const [expStr, firmaRecibida] = partes;
    const exp = Number(expStr);
    if (!Number.isFinite(exp) || Date.now() > exp) {
      throw new BadRequestException('El CAPTCHA ha expirado. Solicita un nuevo código.');
    }

    const firmaEsperada = crypto
      .createHmac('sha256', this.getCaptchaSecret())
      .update(`${codigo.trim()}:${expStr}`)
      .digest('hex');

    const bufA = Buffer.from(firmaRecibida);
    const bufB = Buffer.from(firmaEsperada);
    if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) {
      throw new BadRequestException('Código CAPTCHA incorrecto. Intenta nuevamente.');
    }
  }

  /**
   * Autenticar usuario con email, contraseña y CAPTCHA, generando token JWT
   */
  async login(dto: LoginDto) {
    if (dto.captcha_token || dto.captcha_codigo || process.env.NODE_ENV !== 'test') {
      this.validarCaptcha(dto.captcha_token, dto.captcha_codigo);
    }

    const usuario = await this.usuariosService.findByEmailConPassword(dto.email);
    if (!usuario) {
      throw new UnauthorizedException('Credenciales inválidas. Verifique correo o contraseña.');
    }

    if (!usuario.activo) {
      throw new UnauthorizedException('La cuenta de usuario se encuentra inactiva.');
    }

    const passwordValida = await bcrypt.compare(dto.password, usuario.password_hash);
    if (!passwordValida) {
      throw new UnauthorizedException('Credenciales inválidas. Verifique correo o contraseña.');
    }

    // Filtrar empresas activas del usuario para armar el contexto multi-tenant
    const empresasActivas: JwtPayloadEmpresa[] = (usuario.empresas || [])
      .filter((ue) => ue.activo && ue.empresa && ue.empresa.activo)
      .map((ue) => ({
        empresa_id: ue.empresa_id,
        razon_social: ue.empresa.razon_social,
        nit: ue.empresa.nit,
        rol: ue.rol,
        perfil_operativo: ue.empresa.perfil_operativo || 'EMPRESA_FULL',
      }));

    const payload: JwtPayload = {
      sub: usuario.id,
      email: usuario.email,
      nombres: usuario.nombres,
      apellidos: usuario.apellidos,
      es_super_admin: usuario.es_super_admin,
      empresas: empresasActivas,
    };

    const access_token = this.jwtService.sign(payload);

    return {
      access_token,
      token_type: 'Bearer',
      usuario: {
        id: usuario.id,
        email: usuario.email,
        nombres: usuario.nombres,
        apellidos: usuario.apellidos,
        es_super_admin: usuario.es_super_admin,
        empresas: empresasActivas,
      },
    };
  }

  /**
   * Obtener perfil del usuario autenticado
   */
  async getPerfil(usuarioId: string) {
    const usuario = await this.usuariosService.findOne(usuarioId);
    return {
      id: usuario.id,
      email: usuario.email,
      nombres: usuario.nombres,
      apellidos: usuario.apellidos,
      telefono: usuario.telefono,
      es_super_admin: usuario.es_super_admin,
      activo: usuario.activo,
      empresas: (usuario.empresas || []).map((ue) => ({
        empresa_id: ue.empresa_id,
        razon_social: ue.empresa?.razon_social,
        nit: ue.empresa?.nit,
        rol: ue.rol,
        activo: ue.activo,
        created_at: ue.created_at,
      })),
    };
  }

  private hashCodigo(codigo: string): string {
    return crypto.createHash('sha256').update(codigo.trim().toUpperCase()).digest('hex');
  }

  /**
   * Solicitar código temporal de recuperación de contraseña (vigencia: 15 minutos)
   */
  async solicitarRecuperacion(dto: SolicitarRecuperacionDto): Promise<{ message: string }> {
    const emailNorm = dto.email.trim().toLowerCase();
    const respuestaGenerica = {
      message:
        'Si el correo se encuentra registrado y activo, se ha generado un código de recuperación válido por 15 minutos.',
    };

    const usuario = await this.usuariosService.findByEmailConPassword(emailNorm);
    if (!usuario || !usuario.activo) {
      if (process.env.NODE_ENV !== 'production') {
        this.logger.warn(
          `[RECUPERACIÓN DE CLAVE - DEV] No se encontró usuario activo para el correo: ${emailNorm}`,
        );
      }
      return respuestaGenerica;
    }

    // Invalidar códigos previos no utilizados para este usuario
    await this.resetTokenRepo.update(
      { usuario_id: usuario.id, used_at: IsNull() },
      { used_at: new Date() },
    );

    const codigo = crypto.randomBytes(4).toString('hex').toUpperCase();
    const tokenHash = this.hashCodigo(codigo);
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

    const registro = this.resetTokenRepo.create({
      usuario_id: usuario.id,
      token_hash: tokenHash,
      expires_at: expiresAt,
      used_at: null,
    });
    await this.resetTokenRepo.save(registro);

    if (process.env.NODE_ENV !== 'production') {
      console.log('\n============================================================');
      console.log('🔐 RECUPERACIÓN DE CLAVE PACYOLO (MODO CONSOLA / DEV)');
      console.log(`   Usuario: ${usuario.email}`);
      console.log(`   Código : ${codigo}  (válido por 15 minutos)`);
      console.log('============================================================\n');
      this.logger.warn(
        `[RECUPERACIÓN DE CLAVE - DEV] Usuario: ${usuario.email} | Código temporal (15 min): ${codigo}`,
      );
    }

    await this.mailService.enviarCodigoRecuperacion(usuario.email, codigo, usuario.nombres);

    const empresaIdPrincipal = usuario.empresas?.[0]?.empresa_id ?? null;
    await this.auditoriaService.registrarLog({
      empresa_id: empresaIdPrincipal,
      usuario_id: usuario.id,
      usuario_email: usuario.email,
      metodo_http: 'POST',
      ruta: '/api/v1/auth/solicitar-recuperacion',
      accion: 'SOLICITUD_RECUPERACION_CLAVE',
      modulo: 'AUTH',
      entidad_id: registro.id,
      datos_nuevos: { email: usuario.email, expires_at: expiresAt.toISOString() },
    });

    return respuestaGenerica;
  }

  /**
   * Validar código temporal y restablecer la contraseña del usuario
   */
  async restablecerClave(dto: RestablecerClaveDto): Promise<{ message: string }> {
    const emailNorm = dto.email.trim().toLowerCase();
    const usuario = await this.usuariosService.findByEmailConPassword(emailNorm);

    if (!usuario || !usuario.activo) {
      throw new BadRequestException('Código de recuperación inválido o expirado.');
    }

    const tokenHash = this.hashCodigo(dto.codigo);
    const tokenValido = await this.resetTokenRepo.findOne({
      where: {
        usuario_id: usuario.id,
        token_hash: tokenHash,
        used_at: IsNull(),
        expires_at: MoreThan(new Date()),
      },
      order: { created_at: 'DESC' },
    });

    if (!tokenValido) {
      throw new BadRequestException('Código de recuperación inválido o expirado.');
    }

    await this.usuariosService.actualizarPassword(usuario.id, dto.nueva_password);

    tokenValido.used_at = new Date();
    await this.resetTokenRepo.save(tokenValido);

    const empresaIdPrincipal = usuario.empresas?.[0]?.empresa_id ?? null;
    await this.auditoriaService.registrarLog({
      empresa_id: empresaIdPrincipal,
      usuario_id: usuario.id,
      usuario_email: usuario.email,
      metodo_http: 'POST',
      ruta: '/api/v1/auth/restablecer-clave',
      accion: 'RESTABLECER_CLAVE',
      modulo: 'AUTH',
      entidad_id: usuario.id,
      datos_nuevos: { email: usuario.email, token_id: tokenValido.id },
    });

    return {
      message: 'Contraseña actualizada correctamente. Ya puede iniciar sesión con su nueva clave.',
    };
  }

  /**
   * Cambiar contraseña del usuario autenticado verificando su clave actual
   */
  async cambiarClave(userId: string, dto: CambiarClaveDto): Promise<{ message: string }> {
    const perfil = await this.getPerfil(userId);
    const usuario = await this.usuariosService.findByEmailConPassword(perfil.email);
    if (!usuario || !usuario.activo) {
      throw new UnauthorizedException('Usuario no autorizado o inactivo.');
    }

    const valida = await bcrypt.compare(dto.clave_actual, usuario.password_hash);
    if (!valida) {
      throw new BadRequestException('La contraseña actual es incorrecta.');
    }

    await this.usuariosService.actualizarPassword(usuario.id, dto.nueva_clave);

    const empresaIdPrincipal = usuario.empresas?.[0]?.empresa_id ?? null;
    await this.auditoriaService.registrarLog({
      empresa_id: empresaIdPrincipal,
      usuario_id: usuario.id,
      usuario_email: usuario.email,
      metodo_http: 'POST',
      ruta: '/api/v1/auth/cambiar-clave',
      accion: 'CAMBIAR_CLAVE',
      modulo: 'AUTH',
      entidad_id: usuario.id,
      datos_nuevos: { email: usuario.email },
    });

    return { message: 'Contraseña actualizada correctamente.' };
  }
}
