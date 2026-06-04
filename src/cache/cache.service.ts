import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

@Injectable()
export class CacheService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(CacheService.name);
  private client: Redis | null = null;

  constructor(private readonly configService: ConfigService) {}

  onModuleInit(): void {
    const host = this.configService.getOrThrow<string>('redis.host');
    const port = this.configService.getOrThrow<number>('redis.port');
    const username = this.configService.get<string | undefined>(
      'redis.username',
    );
    const password = this.configService.get<string | undefined>(
      'redis.password',
    );

    const client = new Redis({
      host,
      port,
      username,
      password,
      lazyConnect: false,
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
    });
    client.on('error', (err) => {
      this.logger.warn(
        `Redis client error (cache will fall through): ${err.message}`,
      );
    });
    this.client = client;
  }

  async onModuleDestroy(): Promise<void> {
    if (this.client) {
      await this.client.quit().catch(() => undefined);
      this.client = null;
    }
  }

  async getOrCompute<T>(
    key: string,
    ttlSeconds: number,
    compute: () => Promise<T>,
  ): Promise<T> {
    if (this.client) {
      try {
        const cached = await this.client.get(key);
        if (cached !== null) {
          return JSON.parse(cached) as T;
        }
      } catch (err) {
        this.logger.warn(
          `Redis GET ${key} failed; recomputing: ${(err as Error).message}`,
        );
      }
    }

    const value = await compute();

    if (this.client) {
      try {
        await this.client.set(key, JSON.stringify(value), 'EX', ttlSeconds);
      } catch (err) {
        this.logger.warn(
          `Redis SET ${key} failed; ignoring: ${(err as Error).message}`,
        );
      }
    }

    return value;
  }
}
