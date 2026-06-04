import { Injectable } from '@nestjs/common';
import { EntityManager } from 'typeorm';

import {
  NotificationEntityTypeEnum,
  OrderItemStatusEnum,
  OrderStatusEnum,
  PaymentStatusEnum,
  PaymentTypeEnum,
  UserRole,
} from '@common/enums';
import { AuthenticatedUser, PublicCustomer } from '@common/interfaces';

import { Branch } from '../../branches/entities';
import { NotificationsService } from '../../notifications/notifications.service';
import { NotifyResult } from '../../notifications/notifications.types';
import { Order } from '../entities';

@Injectable()
export class OrderNotificationsService {
  constructor(private readonly notificationsService: NotificationsService) {}

  async collectCreateNotifications(
    em: EntityManager,
    order: Order,
    branch: Branch,
    customer: PublicCustomer,
    options: {
      isBankPayment: boolean;
      markPaidAtCreate: boolean;
      paymentType: PaymentTypeEnum;
    },
    actor: AuthenticatedUser,
  ): Promise<NotifyResult[]> {
    const results: NotifyResult[] = [];

    results.push(
      await this.notificationsService.notify(
        em,
        {
          type: 'order.created',
          entityType: NotificationEntityTypeEnum.ORDER,
          entityId: order.id,
          title: `New order at ${branch.code}`,
          body: `${customer.companyName} placed an order`,
          data: {
            orderId: order.id,
            orderCode: order.code,
            branchId: branch.id,
            branchCode: branch.code,
            customerCompanyName: customer.companyName,
          },
          recipients: { roles: [UserRole.SCM] },
        },
        actor,
      ),
    );

    if (options.isBankPayment && !options.markPaidAtCreate) {
      results.push(
        await this.notificationsService.notify(
          em,
          {
            type: 'payment.required',
            entityType: NotificationEntityTypeEnum.ORDER,
            entityId: order.id,
            title: 'Bank-paid order needs sign-off',
            body: `${customer.companyName} at ${branch.code} — ${options.paymentType}`,
            data: {
              orderId: order.id,
              orderCode: order.code,
              branchId: branch.id,
              branchCode: branch.code,
              customerCompanyName: customer.companyName,
              paymentType: options.paymentType,
            },
            recipients: { roles: [UserRole.ACCOUNTANT] },
          },
          actor,
        ),
      );
    }

    return results;
  }

  async collectTransitionNotifications(
    em: EntityManager,
    order: Order,
    from: OrderStatusEnum,
    to: OrderStatusEnum,
    itemDiff: Record<string, unknown> | null,
    actor: AuthenticatedUser,
  ): Promise<NotifyResult[]> {
    const results: NotifyResult[] = [];

    const orderRow = await em.getRepository(Order).findOne({
      where: { id: order.id },
      relations: { customer: true, branch: true },
    });
    if (!orderRow) return results;

    const branchCode = orderRow.branch.code;
    const customerName = orderRow.customer.companyName;
    const orderCode = orderRow.code ?? '';
    const baseData = {
      orderId: orderRow.id,
      orderCode,
      branchId: orderRow.branch.id,
      branchCode,
      customerCompanyName: customerName,
    };

    if (to === OrderStatusEnum.IN_COLLECTION && orderRow.pickerId) {
      results.push(
        await this.notificationsService.notify(
          em,
          {
            type: 'order.assigned_to_picker',
            entityType: NotificationEntityTypeEnum.ORDER,
            entityId: orderRow.id,
            title: "You've been assigned an order",
            body: `${orderCode} at ${branchCode}`,
            data: { ...baseData, pickerId: orderRow.pickerId },
            recipients: { userIds: [orderRow.pickerId] },
          },
          actor,
        ),
      );
    }

    if (from === OrderStatusEnum.DRAFT && to === OrderStatusEnum.CONFIRMED) {
      results.push(
        await this.notificationsService.notify(
          em,
          {
            type: 'order.confirmed',
            entityType: NotificationEntityTypeEnum.ORDER,
            entityId: orderRow.id,
            title: `${orderCode} confirmed at ${branchCode}`,
            body: customerName,
            data: baseData,
            recipients: {
              roles: [UserRole.STORE_MANAGER],
              branchId: orderRow.branch.id,
            },
          },
          actor,
        ),
      );

      const backorderedCount = this.countItemsFlippedTo(
        itemDiff,
        OrderItemStatusEnum.BACKORDERED,
      );
      if (backorderedCount > 0) {
        results.push(
          await this.notificationsService.notify(
            em,
            {
              type: 'backorder.created',
              entityType: NotificationEntityTypeEnum.ORDER,
              entityId: orderRow.id,
              title: `${orderCode}: ${backorderedCount} item(s) backordered`,
              body: `${customerName} at ${branchCode}`,
              data: { ...baseData, backorderedItemCount: backorderedCount },
              recipients: { roles: [UserRole.SCM] },
            },
            actor,
          ),
        );
      }
    }

    if (to === OrderStatusEnum.PARTIAL) {
      results.push(
        await this.notificationsService.notify(
          em,
          {
            type: 'order.partial',
            entityType: NotificationEntityTypeEnum.ORDER,
            entityId: orderRow.id,
            title: `${orderCode} is PARTIAL — backorders pending`,
            body: `${customerName} at ${branchCode}`,
            data: baseData,
            recipients: {
              userIds: [orderRow.salesManagerId],
              roles: [UserRole.SCM, UserRole.STORE_MANAGER],
              branchId: orderRow.branch.id,
            },
          },
          actor,
        ),
      );
    }

    if (to === OrderStatusEnum.READY) {
      results.push(
        await this.notificationsService.notify(
          em,
          {
            type: 'order.ready',
            entityType: NotificationEntityTypeEnum.ORDER,
            entityId: orderRow.id,
            title: `${orderCode} is READY`,
            body: `${customerName} at ${branchCode}`,
            data: baseData,
            recipients: {
              userIds: [orderRow.salesManagerId],
              roles: [UserRole.STORE_MANAGER],
              branchId: orderRow.branch.id,
            },
          },
          actor,
        ),
      );
    }

    const isBank =
      orderRow.paymentType === PaymentTypeEnum.BANK_PREPAYMENT ||
      orderRow.paymentType === PaymentTypeEnum.BANK_POST_PAYMENT;
    if (
      to === OrderStatusEnum.READY &&
      isBank &&
      orderRow.paymentStatus === PaymentStatusEnum.UNPAID
    ) {
      results.push(
        await this.notificationsService.notify(
          em,
          {
            type: 'payment.required_before_completion',
            entityType: NotificationEntityTypeEnum.ORDER,
            entityId: orderRow.id,
            title: `${orderCode} is READY but unpaid`,
            body: 'Bank-paid order awaiting payment confirmation',
            data: { ...baseData, paymentType: orderRow.paymentType },
            recipients: { roles: [UserRole.ACCOUNTANT] },
          },
          actor,
        ),
      );
    }

    if (from === OrderStatusEnum.READY && to === OrderStatusEnum.COMPLETED) {
      results.push(
        await this.notificationsService.notify(
          em,
          {
            type: 'order.completed',
            entityType: NotificationEntityTypeEnum.ORDER,
            entityId: orderRow.id,
            title: `${orderCode} completed`,
            body: `${customerName} at ${branchCode}`,
            data: baseData,
            recipients: {
              userIds: [orderRow.salesManagerId],
              roles: [UserRole.ADMIN],
            },
          },
          actor,
        ),
      );
    }

    return results;
  }

  async collectOrderDetailEditNotifications(
    em: EntityManager,
    order: Order,
    options: {
      amountChanged: boolean;
      backorderChanged: boolean;
      includeScm: boolean;
      notificationTitle: string;
    },
    actor: AuthenticatedUser,
  ): Promise<NotifyResult[]> {
    const results: NotifyResult[] = [];
    const orderRow = await em.getRepository(Order).findOne({
      where: { id: order.id },
      relations: { customer: true, branch: true },
    });
    if (!orderRow) return results;

    const branchCode = orderRow.branch.code;
    const customerName = orderRow.customer.companyName;
    const orderCode = orderRow.code ?? '';
    const baseData = {
      orderId: orderRow.id,
      orderCode,
      branchId: orderRow.branch.id,
      branchCode,
      customerCompanyName: customerName,
    };

    results.push(
      await this.notificationsService.notify(
        em,
        {
          type: 'order.details_updated',
          entityType: NotificationEntityTypeEnum.ORDER,
          entityId: orderRow.id,
          title: options.notificationTitle,
          body: `${orderCode || 'Draft order'} at ${branchCode}`,
          data: baseData,
          recipients: {
            userIds: [orderRow.salesManagerId],
            roles: options.includeScm
              ? [UserRole.ADMIN, UserRole.STORE_MANAGER, UserRole.SCM]
              : [UserRole.ADMIN, UserRole.STORE_MANAGER],
            branchId: orderRow.branch.id,
          },
        },
        actor,
      ),
    );

    if (options.backorderChanged) {
      results.push(
        await this.notificationsService.notify(
          em,
          {
            type: 'backorder.updated',
            entityType: NotificationEntityTypeEnum.ORDER,
            entityId: orderRow.id,
            title: 'Backorder updated',
            body: `${orderCode || 'Draft order'} at ${branchCode}`,
            data: baseData,
            recipients: { roles: [UserRole.SCM] },
          },
          actor,
        ),
      );
    }

    if (
      options.amountChanged &&
      (orderRow.paymentType === PaymentTypeEnum.BANK_PREPAYMENT ||
        orderRow.paymentType === PaymentTypeEnum.BANK_POST_PAYMENT)
    ) {
      results.push(
        await this.notificationsService.notify(
          em,
          {
            type: 'payment.recheck_required',
            entityType: NotificationEntityTypeEnum.ORDER,
            entityId: orderRow.id,
            title: 'Bank payment needs recheck',
            body: `${orderCode || 'Draft order'} total changed`,
            data: { ...baseData, paymentType: orderRow.paymentType },
            recipients: { roles: [UserRole.ACCOUNTANT] },
          },
          actor,
        ),
      );
    }

    return results;
  }

  async collectPaymentUnmarkedNotifications(
    em: EntityManager,
    order: Order,
    actor: AuthenticatedUser,
  ): Promise<NotifyResult[]> {
    const results: NotifyResult[] = [];

    const orderRow = await em.getRepository(Order).findOne({
      where: { id: order.id },
      relations: { customer: true, branch: true },
    });
    if (!orderRow) return results;

    const orderCode = orderRow.code ?? '';
    const customerName = orderRow.customer.companyName;
    const branchCode = orderRow.branch.code;

    results.push(
      await this.notificationsService.notify(
        em,
        {
          type: 'payment.unmarked',
          entityType: NotificationEntityTypeEnum.ORDER,
          entityId: orderRow.id,
          title: `${orderCode || 'Draft order'} flipped back to UNPAID`,
          body: `${customerName} at ${branchCode} — admin reopened for edits`,
          data: {
            orderId: orderRow.id,
            orderCode,
            branchId: orderRow.branch.id,
            branchCode,
            customerCompanyName: customerName,
            paymentType: orderRow.paymentType,
          },
          recipients: { roles: [UserRole.ACCOUNTANT] },
        },
        actor,
      ),
    );

    return results;
  }

  async collectPaymentMarkedPaidNotifications(
    em: EntityManager,
    order: Order,
    previousStatus: OrderStatusEnum,
    actor: AuthenticatedUser,
  ): Promise<NotifyResult[]> {
    const results: NotifyResult[] = [];
    if (previousStatus !== OrderStatusEnum.READY) {
      return results;
    }

    const orderRow = await em.getRepository(Order).findOne({
      where: { id: order.id },
      relations: { customer: true, branch: true },
    });
    if (!orderRow) return results;

    results.push(
      await this.notificationsService.notify(
        em,
        {
          type: 'payment.paid',
          entityType: NotificationEntityTypeEnum.ORDER,
          entityId: orderRow.id,
          title: `${orderRow.code ?? ''} paid — ready to complete`,
          body: `${orderRow.customer.companyName}, ${orderRow.branch.code}`,
          data: {
            orderId: orderRow.id,
            orderCode: orderRow.code,
            branchId: orderRow.branch.id,
            branchCode: orderRow.branch.code,
            customerCompanyName: orderRow.customer.companyName,
            paymentType: orderRow.paymentType,
          },
          recipients: {
            roles: [UserRole.STORE_MANAGER],
            branchId: orderRow.branch.id,
          },
        },
        actor,
      ),
    );

    return results;
  }

  async dispatch(results: NotifyResult[]): Promise<void> {
    for (const result of results) {
      await this.notificationsService.emitAfterCommit(result);
    }
  }

  private countItemsFlippedTo(
    itemDiff: Record<string, unknown> | null,
    targetStatus: OrderItemStatusEnum,
  ): number {
    if (!itemDiff) return 0;
    let count = 0;
    for (const value of Object.values(itemDiff)) {
      if (
        value &&
        typeof value === 'object' &&
        'status' in (value as Record<string, unknown>)
      ) {
        const statusEntry = (value as { status?: { to?: unknown } }).status;
        if (statusEntry && statusEntry.to === targetStatus) {
          count += 1;
        }
      }
    }
    return count;
  }
}
