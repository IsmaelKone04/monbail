import { Global, Module } from '@nestjs/common';
import { AppConfigService } from '../config/config.module.js';
import { ConsoleMailProvider } from './mail/console-mail.provider.js';
import { MAIL_PROVIDER, type MailProvider } from './mail/mail.provider.js';
import { SmtpMailProvider } from './mail/smtp-mail.provider.js';
import { ConsoleSmsProvider } from './sms/console-sms.provider.js';
import { OrangeSmsProvider } from './sms/orange-sms.provider.js';
import { SMS_PROVIDER, type SmsProvider } from './sms/sms.provider.js';
import { TwilioSmsProvider } from './sms/twilio-sms.provider.js';

/**
 * Envois sortants (SMS, e-mail). Le fournisseur concret est choisi au démarrage
 * par `SMS_PROVIDER` / `MAIL_PROVIDER`. Les fournisseurs « console » sont le
 * défaut hors production : ils n'émettent rien mais journalisent et déposent le
 * message dans Redis pour l'outillage de test.
 */
@Global()
@Module({
  providers: [
    ConsoleSmsProvider,
    TwilioSmsProvider,
    OrangeSmsProvider,
    ConsoleMailProvider,
    SmtpMailProvider,
    {
      provide: SMS_PROVIDER,
      useFactory: (
        config: AppConfigService,
        console: ConsoleSmsProvider,
        twilio: TwilioSmsProvider,
        orange: OrangeSmsProvider,
      ): SmsProvider => {
        switch (config.get('SMS_PROVIDER')) {
          case 'twilio':
            return twilio;
          case 'orange':
            return orange;
          default:
            return console;
        }
      },
      inject: [AppConfigService, ConsoleSmsProvider, TwilioSmsProvider, OrangeSmsProvider],
    },
    {
      provide: MAIL_PROVIDER,
      useFactory: (
        config: AppConfigService,
        console: ConsoleMailProvider,
        smtp: SmtpMailProvider,
      ): MailProvider => (config.get('MAIL_PROVIDER') === 'smtp' ? smtp : console),
      inject: [AppConfigService, ConsoleMailProvider, SmtpMailProvider],
    },
  ],
  exports: [SMS_PROVIDER, MAIL_PROVIDER],
})
export class MessagingModule {}
