import type { INestApplicationContext } from '@nestjs/common';
import { Logger } from '@nestjs/common';
import { IoAdapter } from '@nestjs/platform-socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import Redis from 'ioredis';
import type { Server, ServerOptions } from 'socket.io';
import { AppConfigService } from '../../config/config.module.js';

/**
 * Adaptateur Socket.IO avec diffusion inter-instances via Redis pub/sub.
 * Permet de faire tourner plusieurs répliques de l'API derrière un load
 * balancer sans perdre de message temps réel (chaque réplique republie les
 * événements aux sockets qu'elle détient).
 *
 * En mono-instance (dev / test), on peut couper Redis via
 * `CHAT_REDIS_ADAPTER_ENABLED=false` : l'adaptateur mémoire par défaut suffit.
 */
export class RedisIoAdapter extends IoAdapter {
  private readonly logger = new Logger(RedisIoAdapter.name);
  private adapterConstructor?: ReturnType<typeof createAdapter>;
  private pubClient?: Redis;
  private subClient?: Redis;

  constructor(
    app: INestApplicationContext,
    private readonly config: AppConfigService,
  ) {
    super(app);
  }

  async connectToRedis(): Promise<void> {
    const options = {
      host: this.config.get('REDIS_HOST'),
      port: this.config.get('REDIS_PORT'),
      password: this.config.get('REDIS_PASSWORD'),
      maxRetriesPerRequest: null,
    };
    this.pubClient = new Redis(options);
    this.subClient = this.pubClient.duplicate();
    this.adapterConstructor = createAdapter(this.pubClient, this.subClient);
    this.logger.log('Adaptateur Socket.IO Redis connecté');
  }

  override createIOServer(port: number, options?: ServerOptions): Server {
    const server = super.createIOServer(port, {
      ...options,
      cors: {
        origin: this.config.corsOrigins,
        credentials: true,
        methods: ['GET', 'POST'],
      },
    }) as Server;
    if (this.adapterConstructor) {
      server.adapter(this.adapterConstructor);
    }
    return server;
  }

  async closeRedis(): Promise<void> {
    await Promise.allSettled([this.pubClient?.quit(), this.subClient?.quit()]);
  }
}
