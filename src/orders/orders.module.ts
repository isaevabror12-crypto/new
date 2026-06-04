import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { AuditModule } from '../audit/audit.module';
import { BranchesModule } from '../branches/branches.module';
import { CartsModule } from '../carts/carts.module';
import { CustomersModule } from '../customers/customers.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { SocketModule } from '../socket/socket.module';

import { Order, OrderItem } from './entities';
import {
  CustomerRetentionService,
  OrderCartsMutationService,
  OrderCreationService,
  OrderDetailsMutationService,
  OrderLineService,
  OrderNotificationsService,
  OrderPaymentPolicy,
  OrderPaymentService,
  OrderRealtimeService,
  OrderStatsService,
  OrderTransitionService,
  OrdersQueryService,
  ProductSalesService,
} from './internal';
import { OrdersController } from './orders.controller';
import { OrdersService } from './orders.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Order, OrderItem]),
    AuditModule,
    BranchesModule,
    CartsModule,
    CustomersModule,
    SocketModule,
    NotificationsModule,
  ],
  controllers: [OrdersController],
  providers: [
    OrdersService,
    OrdersQueryService,
    OrderCreationService,
    OrderDetailsMutationService,
    OrderTransitionService,
    OrderPaymentService,
    OrderPaymentPolicy,
    OrderCartsMutationService,
    OrderNotificationsService,
    OrderRealtimeService,
    OrderLineService,
    OrderStatsService,
    CustomerRetentionService,
    ProductSalesService,
  ],
  exports: [OrdersService],
})
export class OrdersModule {}
