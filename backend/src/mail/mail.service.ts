import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  constructor(private readonly config: ConfigService) {}

  async sendPasswordReset(toEmail: string, resetUrl: string): Promise<boolean> {
    const apiKey = this.config.get<string>('BREVO_API_KEY')?.trim();
    const from = this.config.get<string>('EMAIL_FROM_ADDRESS')?.trim();
    const fromName = this.config.get<string>('EMAIL_FROM_NAME')?.trim() ?? 'Ferretería Gastón';

    if (!apiKey || !from) {
      this.logger.warn('Password reset email skipped: BREVO_API_KEY or EMAIL_FROM_ADDRESS is not set');
      return false;
    }

    const subject = 'Restablecer contraseña — Ferretería Gastón';
    const html = `
      <p>Recibimos un pedido para restablecer la contraseña de tu cuenta.</p>
      <p><a href="${resetUrl}">Hacé clic aquí para elegir una contraseña nueva</a></p>
      <p>El enlace vence en 1 hora. Si no pediste esto, ignorá este mensaje.</p>
    `;

    const response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': apiKey, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        sender: { name: fromName, email: from },
        to: [{ email: toEmail }],
        subject,
        htmlContent: html,
      }),
    });

    if (!response.ok) {
      const detail = await response.text();
      this.logger.error(`Brevo send failed: ${response.status} ${detail.slice(0, 200)}`);
      return false;
    }
    return true;
  }

  async sendReport(toEmail: string, subject: string, html: string): Promise<boolean> {
    const apiKey = this.config.get<string>('BREVO_API_KEY')?.trim();
    const from = this.config.get<string>('EMAIL_FROM_ADDRESS')?.trim();
    const fromName = this.config.get<string>('EMAIL_FROM_NAME')?.trim() ?? 'Ferretería Gastón';

    if (!apiKey || !from) {
      this.logger.warn('Report email skipped: BREVO_API_KEY or EMAIL_FROM_ADDRESS is not set');
      return false;
    }

    const response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': apiKey, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        sender: { name: fromName, email: from },
        to: [{ email: toEmail }],
        subject,
        htmlContent: html,
      }),
    });

    if (!response.ok) {
      const detail = await response.text();
      this.logger.error(`Brevo report send failed: ${response.status} ${detail.slice(0, 200)}`);
      return false;
    }
    return true;
  }
}