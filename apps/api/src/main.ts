import 'reflect-metadata';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app.module.js';
import { RedisIoAdapter } from './common/adapters/redis-io.adapter.js';
import { AppConfigService } from './config/config.module.js';

async function bootstrap(): Promise<void> {
  // Parseur de corps par défaut de NestJS : limite à 100 ko, suffisante (aucune
  // route ne reçoit de gros corps — les fichiers passent en URL signée directe).
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bufferLogs: true,
    // Conserve le corps brut des requêtes (`req.rawBody`) : indispensable pour
    // vérifier la signature HMAC des webhooks de paiement à l'octet près.
    rawBody: true,
  });
  app.useLogger(app.get(Logger));

  const config = app.get(AppConfigService);

  // Derrière le reverse proxy (Docker / VPS), l'IP réelle vient de X-Forwarded-For.
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(
    helmet({
      // API pure : pas de contenu HTML servi, la CSP par défaut suffit.
      hsts: { maxAge: 15_552_000, includeSubDomains: true, preload: false },
      referrerPolicy: { policy: 'no-referrer' },
      crossOriginResourcePolicy: { policy: 'same-site' },
    }),
  );
  app.use(cookieParser());
  app.enableCors({
    origin: config.corsOrigins,
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    maxAge: 86_400,
  });
  // Messagerie temps réel : adaptateur Socket.IO (diffusion Redis multi-instances).
  const wsAdapter = new RedisIoAdapter(app, config);
  if (config.get('CHAT_REDIS_ADAPTER_ENABLED')) {
    await wsAdapter.connectToRedis();
  }
  app.useWebSocketAdapter(wsAdapter);

  app.setGlobalPrefix(config.get('API_GLOBAL_PREFIX'));
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }),
  );
  app.enableShutdownHooks();

  if (config.get('SWAGGER_ENABLED')) {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('monbail API')
      .setDescription('Plateforme immobilière de particulier à particulier — Côte d’Ivoire')
      .setVersion('0.1.0')
      .addBearerAuth()
      .build();
    SwaggerModule.setup('api/docs', app, SwaggerModule.createDocument(app, swaggerConfig));
  }

  const server = app.getHttpServer();
  const timeout = config.get('REQUEST_TIMEOUT_MS');
  server.requestTimeout = timeout;
  server.headersTimeout = timeout + 1_000;

  const port = config.get('API_PORT');
  await app.listen(port, '0.0.0.0');
  app.get(Logger).log(`monbail API à l'écoute sur le port ${port}`);
}

void bootstrap();
