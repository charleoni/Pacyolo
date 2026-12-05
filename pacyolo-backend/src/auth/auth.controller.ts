import {
  Controller,
  Post,
  Get,
  Body,
  UseGuards,
  Request,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { AuthGuard } from '@nestjs/passport';
import { AuthService } from './auth.service.js';
import { LoginDto } from './dto/login.dto.js';
import { SolicitarRecuperacionDto } from './dto/solicitar-recuperacion.dto.js';
import { RestablecerClaveDto } from './dto/restablecer-clave.dto.js';
import { CambiarClaveDto } from './dto/cambiar-clave.dto.js';

@ApiTags('Autenticación & Sesión (JWT)')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Get('captcha')
  @ApiOperation({ summary: 'Generar CAPTCHA numérico de 5 dígitos para el login' })
  obtenerCaptcha() {
    return this.authService.generarCaptcha();
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Iniciar sesión con correo y contraseña',
    description: 'Valida credenciales con BCrypt y retorna un token JWT que incluye el contexto multi-tenant de las empresas y roles asignados al usuario.',
  })
  @ApiResponse({
    status: 200,
    description: 'Autenticación exitosa. Retorna access_token y perfil de empresas.',
  })
  @ApiResponse({
    status: 401,
    description: 'Credenciales inválidas o cuenta de usuario inactiva.',
  })
  async login(@Body() dto: LoginDto) {
    return await this.authService.login(dto);
  }

  @Get('perfil')
  @UseGuards(AuthGuard('jwt'))
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Obtener perfil y empresas del usuario autenticado',
    description: 'Requiere header Bearer Token. Retorna los datos personales del usuario y la lista de empresas donde tiene membresía activa.',
  })
  @ApiResponse({ status: 200, description: 'Perfil obtenido exitosamente' })
  @ApiResponse({ status: 401, description: 'Token no proporcionado o expirado' })
  async getPerfil(@Request() req: any) {
    return await this.authService.getPerfil(req.user.sub);
  }

  @Post('solicitar-recuperacion')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Solicitar código temporal de recuperación de contraseña',
    description: 'Genera un código de un solo uso válido por 15 minutos y lo registra en auditoría.',
  })
  @ApiResponse({ status: 200, description: 'Solicitud procesada.' })
  async solicitarRecuperacion(@Body() dto: SolicitarRecuperacionDto) {
    return await this.authService.solicitarRecuperacion(dto);
  }

  @Post('restablecer-clave')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Restablecer contraseña usando el código de recuperación',
    description: 'Valida el código temporal y actualiza la contraseña con hash BCrypt.',
  })
  @ApiResponse({ status: 200, description: 'Contraseña restablecida exitosamente.' })
  @ApiResponse({ status: 400, description: 'Código inválido o expirado.' })
  async restablecerClave(@Body() dto: RestablecerClaveDto) {
    return await this.authService.restablecerClave(dto);
  }

  @Post('cambiar-clave')
  @UseGuards(AuthGuard('jwt'))
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Cambiar contraseña del usuario autenticado',
    description: 'Valida la contraseña actual y actualiza la contraseña con hash BCrypt.',
  })
  @ApiResponse({ status: 200, description: 'Contraseña actualizada exitosamente.' })
  @ApiResponse({ status: 400, description: 'Contraseña actual incorrecta.' })
  async cambiarClave(@Request() req: any, @Body() dto: CambiarClaveDto) {
    return await this.authService.cambiarClave(req.user.sub, dto);
  }
}
