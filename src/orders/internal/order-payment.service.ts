import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';

import {
  AuditActionEnum,
  AuditEntityTypeEnum,
  OrderStatusEnum,
  PaymentStatusEnum,
} from '@common/enums';
import { AuthenticatedUser } from '@common/interfaces';

import { AuditService } from '../../audit/audit.service';
import { Order } from '../entities';

import { OrderMutationResult } from './order-mutation-result.type';
import { OrderNotificationsService } from './order-notifications.service';
import { OrderPaymentPolicy } from './order-payment.policy';
import { OrdersQueryService } from './orders-query.service';

@Injectable()
export class OrderPaymentService {
  constructor(
    @InjectDataSource()
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    private readonly queryService: OrdersQueryService,
    private readonly notificationsService: OrderNotificationsService,
    private readonly paymentPolicy: OrderPaymentPolicy,
  ) {}

  async markPaid(
    id: string,
    actor: AuthenticatedUser,
  ): Promise<OrderMutationResult> {
    const order = await this.queryService.loadOrderOrFail(id);

    if (order.paymentStatus === PaymentStatusEnum.PAID) {
      throw new BadRequestException(`Order is already marked PAID`);
    }

    if (
      !this.paymentPolicy.isBankPayment(order.paymentType) &&
      order.status !== OrderStatusEnum.READY
    ) {
      throw new BadRequestException(
        `Cash/card orders can only be marked PAID in status READY (current: ${order.status})`,
      );
    }

    const allowedRoles = this.paymentPolicy.resolveMarkPaidRoles(
      order.paymentType,
    );
    if (!allowedRoles.includes(actor.role)) {
      throw new ForbiddenException(
        `Role ${actor.role} cannot mark a ${order.paymentType} order PAID`,
      );
    }

    const prevStatus = order.status;

    const notifyResults = await this.dataSource.transaction(async (em) => {
      const prev = order.paymentStatus;
      order.paymentStatus = PaymentStatusEnum.PAID;
      await em.getRepository(Order).save(order);

      await this.auditService.write(em, {
        actorUserId: actor.id,
        entityType: AuditEntityTypeEnum.ORDER,
        entityId: order.id,
        action: AuditActionEnum.UPDATE,
        diff: { paymentStatus: { from: prev, to: order.paymentStatus } },
      });

      return this.notificationsService.collectPaymentMarkedPaidNotifications(
        em,
        order,
        prevStatus,
        actor,
      );
    });

    return {
      orderId: id,
      changed: true,
      socketAction: 'paymentMarkedPaid',
      notifyResults,
    };
  }

  async unmarkPaid(
    id: string,
    actor: AuthenticatedUser,
  ): Promise<OrderMutationResult> {
    const order = await this.queryService.loadOrderOrFail(id);

    if (order.paymentStatus === PaymentStatusEnum.UNPAID) {
      throw new BadRequestException(`Order is not marked PAID`);
    }

    const notifyResults = await this.dataSource.transaction(async (em) => {
      const prev = order.paymentStatus;
      order.paymentStatus = PaymentStatusEnum.UNPAID;
      await em.getRepository(Order).save(order);

      await this.auditService.write(em, {
        actorUserId: actor.id,
        entityType: AuditEntityTypeEnum.ORDER,
        entityId: order.id,
        action: AuditActionEnum.UPDATE,
        diff: { paymentStatus: { from: prev, to: order.paymentStatus } },
      });

      return this.notificationsService.collectPaymentUnmarkedNotifications(
        em,
        order,
        actor,
      );
    });

    return {
      orderId: id,
      changed: true,
      socketAction: 'paymentMarkedUnpaid',
      notifyResults,
    };
  }
}
