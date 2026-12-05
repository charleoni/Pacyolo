import { describe, it, expect, vi, beforeEach } from 'vitest';
import { UnauthorizedException, BadRequestException } from '@nestjs/common';
import { AuthService } from './auth.service.js';
import { UsuariosService } from '../usuarios/usuarios.service.js';
import { AuditoriaService } from '../auditoria/auditoria.service.js';
import { MailService } from './mail.service.js';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import { RolUsuario } from '../usuarios/enums/rol-usuario.enum.js';

describe('AuthService', () => {
  let authService: AuthService;
  let mockUsuariosService: any;
  let mockJwtService: any;
  let mockResetTokenRepo: any;
  let mockAuditoriaService: any;
  let mockMailService: any;

  beforeEach(() => {
    mockUsuariosService = {
      findByEmailConPassword: vi.fn(),
      findOne: vi.fn(),
      actualizarPassword: vi.fn().mockResolvedValue(undefined),
    };
    mockJwtService = {
      sign: vi.fn().mockReturnValue('mock_jwt_token_xyz'),
    };
    mockResetTokenRepo = {
      update: vi.fn().mockResolvedValue({ affected: 0 }),
      create: vi.fn((data: any) => ({ id: 'tok-1', ...data })),
      save: vi.fn(async (data: any) => data),
      findOne: vi.fn(),
    };
    mockAuditoriaService = {
      registrarLog: vi.fn().mockResolvedValue(null),
    };
    mockMailService = {
      enviarCodigoRecuperacion: vi.fn().mockResolvedValue(true),
    };

    authService = new AuthService(
      mockUsuariosService as unknown as UsuariosService,
      mockJwtService as unknown as JwtService,
      mockResetTokenRepo,
      mockAuditoriaService as unknown as AuditoriaService,
      mockMailService as unknown as MailService,
    );
  });

  it('debe estar definido', () => {
    expect(authService).toBeDefined();
  });

  describe('login', () => {
    it('debe rechazar con UnauthorizedException si el usuario no existe', async () => {
      mockUsuariosService.findByEmailConPassword.mockResolvedValue(null);

      await expect(
        authService.login({ email: 'inexistente@correo.com', password: '123' }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('debe rechazar con UnauthorizedException si el usuario está inactivo', async () => {
      mockUsuariosService.findByEmailConPassword.mockResolvedValue({
        id: 'usr-1',
        email: 'inactivo@correo.com',
        activo: false,
        password_hash: 'hash',
      });

      await expect(
        authService.login({ email: 'inactivo@correo.com', password: '123' }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('debe rechazar con UnauthorizedException si la contraseña no coincide', async () => {
      const hashReal = await bcrypt.hash('Correcta2026*', 10);
      mockUsuariosService.findByEmailConPassword.mockResolvedValue({
        id: 'usr-1',
        email: 'contador@correo.com',
        activo: true,
        password_hash: hashReal,
        empresas: [],
      });

      await expect(
        authService.login({ email: 'contador@correo.com', password: 'ClaveEquivocada*' }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('debe emitir token JWT y perfil de empresas si las credenciales son válidas', async () => {
      const passwordPlana = 'ContadorSeguro2026*';
      const hashReal = await bcrypt.hash(passwordPlana, 10);

      mockUsuariosService.findByEmailConPassword.mockResolvedValue({
        id: 'usr-1',
        email: 'contador@correo.com',
        nombres: 'Carlos',
        apellidos: 'Alcala',
        activo: true,
        es_super_admin: false,
        password_hash: hashReal,
        empresas: [
          {
            empresa_id: 'emp-1',
            rol: RolUsuario.CONTADOR_LIDER,
            activo: true,
            empresa: {
              id: 'emp-1',
              razon_social: 'Acme SAS',
              nit: '900123456',
              activo: true,
            },
          },
        ],
      });

      const resultado = await authService.login({
        email: 'contador@correo.com',
        password: passwordPlana,
      });

      expect(resultado).toBeDefined();
      expect(resultado.access_token).toBe('mock_jwt_token_xyz');
      expect(resultado.token_type).toBe('Bearer');
      expect(resultado.usuario.email).toBe('contador@correo.com');
      expect(resultado.usuario.empresas).toHaveLength(1);
      expect(resultado.usuario.empresas[0].rol).toBe(RolUsuario.CONTADOR_LIDER);
      expect(mockJwtService.sign).toHaveBeenCalled();
    });
  });

  describe('getPerfil', () => {
    it('debe retornar perfil del usuario formateado', async () => {
      mockUsuariosService.findOne.mockResolvedValue({
        id: 'usr-1',
        email: 'contador@correo.com',
        nombres: 'Carlos',
        apellidos: 'Alcala',
        telefono: '3001234567',
        es_super_admin: false,
        activo: true,
        empresas: [
          {
            empresa_id: 'emp-1',
            rol: RolUsuario.CONTADOR_LIDER,
            activo: true,
            created_at: new Date(),
            empresa: {
              razon_social: 'Acme SAS',
              nit: '900123456',
            },
          },
        ],
      });

      const perfil = await authService.getPerfil('usr-1');
      expect(perfil).toBeDefined();
      expect(perfil.id).toBe('usr-1');
      expect(perfil.email).toBe('contador@correo.com');
      expect(perfil.empresas).toHaveLength(1);
      expect(perfil.empresas[0].razon_social).toBe('Acme SAS');
    });
  });

  describe('recuperación de contraseña', () => {
    it('debe retornar mensaje genérico sin generar token si el correo no existe', async () => {
      mockUsuariosService.findByEmailConPassword.mockResolvedValue(null);

      const res = await authService.solicitarRecuperacion({ email: 'noexiste@correo.com' });

      expect(res.message).toContain('código de recuperación');
      expect(mockResetTokenRepo.save).not.toHaveBeenCalled();
    });

    it('debe generar y guardar token hasheado cuando el usuario activo existe', async () => {
      mockUsuariosService.findByEmailConPassword.mockResolvedValue({
        id: 'usr-1',
        email: 'cgharleoni@gmail.com',
        activo: true,
        empresas: [{ empresa_id: 'emp-1' }],
      });

      const res = await authService.solicitarRecuperacion({ email: 'cgharleoni@gmail.com' });

      expect(res.message).toContain('código de recuperación');
      expect(mockResetTokenRepo.update).toHaveBeenCalled();
      expect(mockResetTokenRepo.save).toHaveBeenCalled();
      expect(mockMailService.enviarCodigoRecuperacion).toHaveBeenCalledWith(
        'cgharleoni@gmail.com',
        expect.any(String),
        undefined,
      );
      expect(mockAuditoriaService.registrarLog).toHaveBeenCalled();
    });

    it('debe rechazar restablecerClave con BadRequestException si el código es inválido o expirado', async () => {
      mockUsuariosService.findByEmailConPassword.mockResolvedValue({
        id: 'usr-1',
        email: 'cgharleoni@gmail.com',
        activo: true,
      });
      mockResetTokenRepo.findOne.mockResolvedValue(null);

      await expect(
        authService.restablecerClave({
          email: 'cgharleoni@gmail.com',
          codigo: 'INVALIDO',
          nueva_password: 'NuevaClave2026*',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('debe actualizar la contraseña y marcar el token como usado si el código es válido', async () => {
      const codigo = 'AB12CD34';
      const tokenHash = crypto.createHash('sha256').update(codigo).digest('hex');

      mockUsuariosService.findByEmailConPassword.mockResolvedValue({
        id: 'usr-1',
        email: 'cgharleoni@gmail.com',
        activo: true,
        empresas: [{ empresa_id: 'emp-1' }],
      });
      mockResetTokenRepo.findOne.mockResolvedValue({
        id: 'tok-1',
        usuario_id: 'usr-1',
        token_hash: tokenHash,
        used_at: null,
      });

      const res = await authService.restablecerClave({
        email: 'cgharleoni@gmail.com',
        codigo,
        nueva_password: 'NuevaClave2026*',
      });

      expect(res.message).toContain('actualizada correctamente');
      expect(mockUsuariosService.actualizarPassword).toHaveBeenCalledWith('usr-1', 'NuevaClave2026*');
      expect(mockResetTokenRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'tok-1', used_at: expect.any(Date) }),
      );
      expect(mockAuditoriaService.registrarLog).toHaveBeenCalled();
    });
  });

  describe('CAPTCHA numérico de 5 dígitos', () => {
    it('debe generar SVG base64 y validar el código de 5 dígitos firmado', () => {
      const { captcha_token, svg_data_url } = authService.generarCaptcha();
      expect(captcha_token).toContain('.');
      expect(svg_data_url).toContain('data:image/svg+xml;base64,');

      const svg = Buffer.from(svg_data_url.replace('data:image/svg+xml;base64,', ''), 'base64').toString('utf-8');
      const digitos = Array.from(svg.matchAll(/<text[^>]*>(\d)<\/text>/g)).map((m) => m[1]).join('');
      expect(digitos).toMatch(/^\d{5}$/);

      expect(() => authService.validarCaptcha(captcha_token, digitos)).not.toThrow();
    });

    it('debe rechazar con BadRequestException si el código de 5 dígitos es incorrecto o expirado', () => {
      const { captcha_token } = authService.generarCaptcha();
      expect(() => authService.validarCaptcha(captcha_token, '00000')).toThrow(BadRequestException);
      expect(() => authService.validarCaptcha('1000.firmafalsa', '12345')).toThrow(BadRequestException);
    });
  });
});
