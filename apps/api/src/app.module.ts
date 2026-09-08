import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ScheduleModule } from '@nestjs/schedule';
import { LoggerModule } from 'nestjs-pino';
import { AppConfigModule, AppConfigService } from './config/config.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { RedisModule } from './redis/redis.module.js';
import { HealthModule } from './health/health.module.js';
import { AppController } from './app.controller.js';
import { CryptoModule } from './common/crypto/crypto.module.js';
import { AuditModule } from './common/audit/audit.module.js';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter.js';
import { MoneyGuardsModule } from './common/money-guards.module.js';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard.js';
import { RolesGuard } from './common/guards/roles.guard.js';
import { KycVerifiedGuard } from './common/guards/kyc-verified.guard.js';
import { ProxyThrottlerGuard } from './common/throttler/proxy-throttler.guard.js';
import { ThrottlerConfigModule } from './common/throttler/throttler-config.module.js';
import { StorageModule } from './storage/storage.module.js';
import { MessagingModule } from './messaging/messaging.module.js';
import { AuthModule } from './auth/auth.module.js';
import { UsersModule } from './users/users.module.js';
import { KycModule } from './kyc/kyc.module.js';
import { OrganisationsModule } from './organisations/organisations.module.js';
import { GeoModule } from './geo/geo.module.js';
import { ListingsModule } from './listings/listings.module.js';
import { ReservationsModule } from './reservations/reservations.module.js';
import { NotificationsModule } from './notifications/notifications.module.js';
import { SearchModule } from './search/search.module.js';
import { BarometreModule } from './barometre/barometre.module.js';
import { PaymentsModule } from './payments/payments.module.js';
import { ChatModule } from './chat/chat.module.js';
import { ReputationModule } from './reputation/reputation.module.js';
import { HelpModule } from './help/help.module.js';
import { SupportModule } from './support/support.module.js';
import { TrustModule } from './trust/trust.module.js';
import { BillingModule } from './billing/billing.module.js';
import { MonetizationModule } from './monetization/monetization.module.js';
import { ServicesModule } from './services/services.module.js';

@Module({
  imports: [
    AppConfigModule,
    LoggerModule.forRootAsync({
      imports: [AppConfigModule],
      inject: [AppConfigService],
      useFactory: (config: AppConfigService) => ({
        pinoHttp: {
          level: config.get('LOG_LEVEL'),
          transport: config.isProduction
            ? undefined
            : { target: 'pino-pretty', options: { singleLine: true, translateTime: 'HH:MM:ss' } },
          redact: {
            paths: [
              'req.headers.authorization',
              'req.headers.cookie',
              'res.headers["set-cookie"]',
              'req.body.password',
              'req.body.currentPassword',
              'req.body.newPassword',
              'req.body.refreshToken',
            ],
            remove: true,
          },
        },
      }),
    }),
    ScheduleModule.forRoot(),
    ThrottlerConfigModule,
    PrismaModule,
    RedisModule,
    CryptoModule,
    AuditModule,
    MoneyGuardsModule,
    StorageModule,
    MessagingModule,
    HealthModule,
    AuthModule,
    UsersModule,
    KycModule,
    OrganisationsModule,
    GeoModule,
    ListingsModule,
    NotificationsModule,
    SearchModule,
    BarometreModule,
    ReputationModule,
    BillingModule,
    PaymentsModule,
    MonetizationModule,
    ChatModule,
    HelpModule,
    SupportModule,
    TrustModule,
    ServicesModule,
    ReservationsModule,
  ],
  controllers: [AppController],
  providers: [
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    // La limitation de débit passe avant l'authentification pour protéger
    // `/auth/*` du bruteforce sans consommer de ressource.
    { provide: APP_GUARD, useClass: ProxyThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_GUARD, useClass: KycVerifiedGuard },
  ],
})
export class AppModule {}
