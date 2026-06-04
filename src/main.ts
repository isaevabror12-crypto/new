import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';
import morgan from 'morgan';
import { AppModule } from './app.module';
import { AuthenticatedUser } from './common/interfaces/authenticated-user.interface';
import { TypeOrmExceptionFilter } from './common/filters/typeorm-exception.filter';
import { setupSwagger } from './config/swagger.config';
import { RedisSocketIoAdapter } from './socket/redis-socket-io.adapter';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    cors: true,
  });

  morgan.token('user', (req: Request) => {
    const user = (req as Request & { user?: AuthenticatedUser }).user;
    return user ? `${user.username}(${user.role})` : 'anonymous';
  });

  app.use(
    morgan(':method :url :status :response-time ms - user=:user', {
      skip: (req) => req.method === 'OPTIONS',
    }),
  );

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
    }),
  );
  app.useGlobalFilters(new TypeOrmExceptionFilter());

  setupSwagger(app);

  const configService = app.get(ConfigService);
  app.useWebSocketAdapter(new RedisSocketIoAdapter(app, configService));

  const port = configService.get<number>('app.port') ?? 3000;

  await app.listen(port);
}

void bootstrap();
