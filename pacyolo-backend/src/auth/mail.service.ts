import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  constructor(private readonly configService: ConfigService) {}

  private crearTransporter(): nodemailer.Transporter | null {
    const host = this.configService.get<string>('SMTP_HOST');
    const port = Number(this.configService.get<string>('SMTP_PORT', '587'));
    const user = this.configService.get<string>('SMTP_USER');
    const pass = this.configService.get<string>('SMTP_PASS');

    if (!host || !user || !pass) {
      return null;
    }

    const secureEnv = this.configService.get<string>('SMTP_SECURE');
    const secure = secureEnv !== undefined ? secureEnv === 'true' : port === 465;

    return nodemailer.createTransport({
      host,
      port,
      secure,
      auth: { user, pass },
    });
  }

  /**
   * Envía el código temporal de recuperación de contraseña vía SMTP.
   * Si SMTP no está configurado, registra un aviso en consola para entorno local.
   */
  async enviarCodigoRecuperacion(
    emailDestino: string,
    codigo: string,
    nombres?: string,
  ): Promise<boolean> {
    const transporter = this.crearTransporter();
    if (!transporter) {
      this.logger.warn(
        `SMTP no configurado (faltan SMTP_HOST, SMTP_USER o SMTP_PASS en .env). Código no enviado por correo a ${emailDestino}.`,
      );
      return false;
    }

    const from =
      this.configService.get<string>('SMTP_FROM') ||
      `"PACYOLO Core Ledger" <${this.configService.get<string>('SMTP_USER')}>`;

    const saludo = nombres ? `Hola ${nombres},` : 'Hola,';

    try {
      await transporter.sendMail({
        from,
        to: emailDestino,
        subject: 'Código de recuperación de contraseña — PACYOLO',
        text: `${saludo}\n\nTu código temporal para restablecer la contraseña de PACYOLO es: ${codigo}\n\nEste código es válido por 15 minutos y de un solo uso.\nSi no solicitaste este cambio, puedes ignorar este correo.`,
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; color: #0f172a;">
            <h2 style="margin: 0 0 12px; color: #4f46e5;">PACYOLO Core Ledger</h2>
            <p style="font-size: 14px; line-height: 1.5;">${saludo}</p>
            <p style="font-size: 14px; line-height: 1.5;">
              Recibimos una solicitud para restablecer tu contraseña. Usa el siguiente código temporal:
            </p>
            <div style="margin: 20px 0; padding: 14px; background: #f1f5f9; border-radius: 8px; text-align: center; font-size: 24px; font-weight: bold; letter-spacing: 4px; font-family: monospace; color: #0f172a;">
              ${codigo}
            </div>
            <p style="font-size: 12px; color: #475569;">
              Este código vence en <strong>15 minutos</strong> y es de un solo uso. Si no solicitaste este cambio, ignora este mensaje.
            </p>
          </div>
        `,
      });

      this.logger.log(`Correo de recuperación enviado exitosamente a ${emailDestino}.`);
      return true;
    } catch (error: any) {
      this.logger.error(
        `Error enviando correo de recuperación a ${emailDestino}: ${error.message}`,
        error.stack,
      );
      return false;
    }
  }
}
