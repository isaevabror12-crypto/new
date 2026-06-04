import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from './audit/audit.module';
import { AuthModule } from './auth/auth.module';
import { BranchesModule } from './branches/branches.module';
import { CacheModule } from './cache';
import { CartsModule } from './carts/carts.module';
import { CustomersModule } from './customers/customers.module';
import { validateEnv } from './config/env.validation';
import { buildTypeOrmOptions } from './database/typeorm-options';
import { HealthModule } from './health/health.module';
import { NotificationsModule } from './notifications/notifications.module';
import { OrdersModule } from './orders/orders.module';
import { ProductsModule } from './products/products.module';
import { SocketModule } from './socket/socket.module';
import { UsersModule } from './users/users.module';

import { appConfig, authConfig, databaseConfig, redisConfig } from './config';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [appConfig, authConfig, databaseConfig, redisConfig],
      validate: validateEnv,
    }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) =>
        buildTypeOrmOptions(configService),
    }),
    CacheModule,
    AuthModule,
    UsersModule,
    HealthModule,
    ProductsModule,
    BranchesModule,
    CustomersModule,
    AuditModule,
    SocketModule,
    NotificationsModule,
    OrdersModule,
    CartsModule,
  ],
})
export class AppModule {}
