import { INestApplicationContext, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { IoAdapter } from '@nestjs/platform-socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import Redis from 'ioredis';
import type { ServerOptions } from 'socket.io';
import { Server } from 'socket.io';

export class RedisSocketIoAdapter extends IoAdapter {
  private readonly logger = new Logger(RedisSocketIoAdapter.name);
  private readonly configService: ConfigService;
  private pubClient: Redis | null = null;
  private subClient: Redis | null = null;

  constructor(app: INestApplicationContext, configService: ConfigService) {
    super(app);
    this.configService = configService;
  }

  override createIOServer(port: number, options?: ServerOptions): Server {
    const host = this.configService.getOrThrow<string>('redis.host');
    const redisPort = this.configService.getOrThrow<number>('redis.port');
    const username = this.configService.get<string | undefined>(
      'redis.username',
    );
    const password = this.configService.get<string | undefined>(
      'redis.password',
    );

    this.pubClient = new Redis({
      host,
      port: redisPort,
      username,
      password,
      lazyConnect: false,
      maxRetriesPerRequest: null,
    });
    this.subClient = this.pubClient.duplicate();

    this.attachErrorLogger(this.pubClient, 'pub');
    this.attachErrorLogger(this.subClient, 'sub');

    const server = super.createIOServer(port, {
      ...options,
      transports: ['websocket'],
      cors: { origin: true, credentials: true },
    }) as Server;

    server.adapter(createAdapter(this.pubClient, this.subClient));
    this.logger.log(`Socket.IO Redis adapter bound to ${host}:${redisPort}`);
    return server;
  }

  private attachErrorLogger(client: Redis, label: 'pub' | 'sub'): void {
    client.on('connect', () => {
      this.logger.log(`Redis ${label} client TCP connected`);
    });
    client.on('ready', () => {
      this.logger.log(`Redis ${label} client ready`);
    });
    client.on('end', () => {
      this.logger.warn(`Redis ${label} client connection ended`);
    });
    client.on('error', (err) => {
      const e = err as NodeJS.ErrnoException & {
        address?: string;
        port?: number;
      };
      const detail =
        e.code ??
        e.message ??
        (typeof err === 'object' ? JSON.stringify(err) : String(err));
      const target = e.address && e.port ? ` (${e.address}:${e.port})` : '';
      this.logger.error(`Redis ${label} client error: ${detail}${target}`);
    });
  }
}
