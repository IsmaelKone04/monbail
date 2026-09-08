import { Injectable, NotImplementedException, ServiceUnavailableException } from '@nestjs/common';
import { createTransport, type Transporter } from 'nodemailer';
import { AppConfigService } from '../../config/config.module.js';
import type { MailMessage, MailProvider } from './mail.provider.js';

/**
 * Fournisseur e-mail SMTP (nodemailer). Inerte tant que `MAIL_SMTP_HOST` n'est
 * pas renseigné : `send` lève alors une erreur explicite. Le transport est
 * construit une seule fois (connexions réutilisées via le pool).
 */
@Injectable()
export class SmtpMailProvider implements MailProvider {
  readonly name = 'smtp';
  private transporter: Transporter | null = null;

  constructor(private readonly config: AppConfigService) {}

  private get transport(): Transporter {
    if (this.transporter) return this.transporter;

    const host = this.config.get('MAIL_SMTP_HOST');
    if (!host) {
      throw new NotImplementedException('Fournisseur e-mail SMTP non configuré (MAIL_SMTP_HOST).');
    }
    const user = this.config.get('MAIL_SMTP_USER');
    const pass = this.config.get('MAIL_SMTP_PASSWORD');
    this.transporter = createTransport({
      host,
      port: this.config.get('MAIL_SMTP_PORT'),
      secure: this.config.get('MAIL_SMTP_SECURE'),
      auth: user && pass ? { user, pass } : undefined,
      pool: true,
    });
    return this.transporter;
  }

  async send({ to, subject, text, html }: MailMessage): Promise<void> {
    try {
      await this.transport.sendMail({
        from: this.config.get('MAIL_FROM'),
        to,
        subject,
        text,
        ...(html ? { html } : {}),
      });
    } catch (error) {
      throw new ServiceUnavailableException(`Envoi SMTP impossible : ${(error as Error).message}`);
    }
  }
}
