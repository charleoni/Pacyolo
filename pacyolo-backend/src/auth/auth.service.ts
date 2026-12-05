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

  /**
   * Autenticar usuario con email y contraseña, generando token JWT
   */
  async login(dto: LoginDto) {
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
