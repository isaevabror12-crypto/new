import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, IsNull } from 'typeorm';

import {
  AuditActionEnum,
  AuditEntityTypeEnum,
  OrderItemStatusEnum,
  UserRole,
} from '@common/enums';
import { AuthenticatedUser } from '@common/interfaces';

import { AuditService } from '../../audit/audit.service';
import { CustomersService } from '../../customers/customers.service';
import {
  CreateOrderItemDto,
  UpdateOrderDetailsDto,
  UpdateOrderItemDto,
} from '../dto';
import { Order, OrderItem } from '../entities';

import { OrderLineService } from './order-line.service';
import { OrderMutationResult } from './order-mutation-result.type';
import { OrderNotificationsService } from './order-notifications.service';
import { OrdersQueryService } from './orders-query.service';

@Injectable()
export class OrderDetailsMutationService {
  constructor(
    @InjectDataSource()
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    private readonly customersService: CustomersService,
    private readonly queryService: OrdersQueryService,
    private readonly lineService: OrderLineService,
    private readonly notificationsService: OrderNotificationsService,
  ) {}

  async updateDetails(
    id: string,
    dto: UpdateOrderDetailsDto,
    actor: AuthenticatedUser,
  ): Promise<OrderMutationResult> {
    const order = await this.queryService.loadOrderOrFail(id);
    this.lineService.assertOrderDetailsEditable(order);

    const txn = await this.dataSource.transaction(async (em) => {
      const next = new Date(dto.endDate);
      if (next.getTime() === order.endDate.getTime()) {
        return { changed: false, notifyResults: [] };
      }

      const diff: Record<string, unknown> = {
        endDate: {
          from: order.endDate.toISOString(),
          to: next.toISOString(),
        },
      };

      order.endDate = next;
      order.updatedAt = new Date();
      await em.getRepository(Order).save(order);

      await this.auditService.write(em, {
        actorUserId: actor.id,
        entityType: AuditEntityTypeEnum.ORDER,
        entityId: order.id,
        action: AuditActionEnum.UPDATE,
        diff,
      });

      const notifyResults =
        await this.notificationsService.collectOrderDetailEditNotifications(
          em,
          order,
          {
            amountChanged: false,
            backorderChanged: false,
            includeScm: true,
            notificationTitle: 'Order details updated',
          },
          actor,
        );

      return { changed: true, notifyResults };
    });

    return {
      orderId: id,
      changed: txn.changed,
      socketAction: txn.changed ? 'detailsUpdated' : undefined,
      notifyResults: txn.notifyResults,
    };
  }

  async addItem(
    id: string,
    dto: CreateOrderItemDto,
    actor: AuthenticatedUser,
  ): Promise<OrderMutationResult> {
    const order = await this.queryService.loadOrderOrFail(id);
    this.lineService.assertOrderDetailsEditable(order);
    this.lineService.assertNotPaid(order);

    const txn = await this.dataSource.transaction(async (em) => {
      const existing = await em.getRepository(OrderItem).findOne({
        where: {
          orderId: order.id,
          productId: dto.productId,
          deletedAt: IsNull(),
        },
      });
      if (existing) {
        throw new BadRequestException(
          `Product ${dto.productId} is already active on this order`,
        );
      }

      const customer = await this.customersService.findOne(order.customerId);
      const [item] = await this.lineService.buildOrderItems(
        em,
        [dto],
        customer,
      );
      item.orderId = order.id;
      const saved = await em.getRepository(OrderItem).save(item);

      const savedWithProduct = await em.getRepository(OrderItem).findOne({
        where: { id: saved.id },
        relations: { product: true },
      });
      if (!savedWithProduct) {
        throw new NotFoundException(`Item ${saved.id} was not found`);
      }

      const activeItems = await this.lineService.findActiveOrderItems(
        em,
        order.id,
      );
      const nextTotal = this.lineService.computeTotal(activeItems);
      const diff: Record<string, unknown> = {
        [`items.${savedWithProduct.id}`]:
          this.lineService.buildItemMutationDiffEntry(savedWithProduct, 'add', {
            quantity: { from: null, to: savedWithProduct.quantity },
            status: { from: null, to: savedWithProduct.status },
            backorderedQuantity: {
              from: null,
              to: savedWithProduct.backorderedQuantity,
            },
          }),
      };

      const { amountChanged } = this.lineService.applyTotalAndPaymentDiff(
        order,
        nextTotal,
        diff,
      );
      order.updatedAt = new Date();
      await em.getRepository(Order).save(order);

      await this.auditService.write(em, {
        actorUserId: actor.id,
        entityType: AuditEntityTypeEnum.ORDER,
        entityId: order.id,
        action: AuditActionEnum.UPDATE,
        diff,
      });

      const notifyResults =
        await this.notificationsService.collectOrderDetailEditNotifications(
          em,
          order,
          {
            amountChanged,
            backorderChanged: false,
            includeScm: true,
            notificationTitle: 'Order item added',
          },
          actor,
        );

      return { changed: true, notifyResults };
    });

    return {
      orderId: id,
      changed: txn.changed,
      socketAction: 'itemAdded',
      notifyResults: txn.notifyResults,
    };
  }

  async updateItem(
    orderId: string,
    itemId: string,
    dto: UpdateOrderItemDto,
    actor: AuthenticatedUser,
  ): Promise<OrderMutationResult> {
    const order = await this.queryService.loadOrderOrFail(orderId);
    this.lineService.assertOrderDetailsEditable(order);

    if (actor.role === UserRole.PICKER) {
      if (order.pickerId !== actor.id) {
        throw new ForbiddenException(
          `Picker can only edit items on their own assigned order`,
        );
      }
      if (dto.quantity !== undefined) {
        throw new ForbiddenException(
          `Picker cannot change item quantity; only backorder fields (status, backorderedQuantity, notes) are allowed`,
        );
      }
    }

    const { quantity, status, backorderedQuantity, notes } = dto;
    this.lineService.assertQuantityNotChangedWhilePaid(order, quantity);
    if (
      quantity === undefined &&
      status === undefined &&
      backorderedQuantity === undefined
    ) {
      throw new BadRequestException(
        'Provide quantity, status, and/or backorderedQuantity to update the item',
      );
    }
    if (status !== undefined || backorderedQuantity !== undefined) {
      this.lineService.assertBackorderFieldsEditable(order);
    }
    if (quantity !== undefined) {
      this.lineService.assertValidPositiveQuantity(quantity, 'quantity');
    }

    const txn = await this.dataSource.transaction(async (em) => {
      const item = await em.getRepository(OrderItem).findOne({
        where: { id: itemId, orderId: order.id, deletedAt: IsNull() },
        relations: { product: true },
      });
      if (!item) {
        throw new NotFoundException(
          `Item ${itemId} does not belong to order ${orderId}`,
        );
      }

      const prevQuantity = item.quantity;
      let nextStatus = item.status;
      let nextBackQty = item.backorderedQuantity;
      const nextQuantity = quantity ?? item.quantity;

      if (status === OrderItemStatusEnum.AVAILABLE) {
        if (backorderedQuantity !== undefined) {
          throw new BadRequestException(
            'backorderedQuantity must not be provided when status=AVAILABLE',
          );
        }
        nextStatus = OrderItemStatusEnum.AVAILABLE;
        nextBackQty = '0';
      } else if (status === OrderItemStatusEnum.BACKORDERED) {
        if (backorderedQuantity === undefined) {
          throw new BadRequestException(
            'backorderedQuantity is required when status=BACKORDERED',
          );
        }
        this.lineService.assertValidBackorderedQuantity(
          backorderedQuantity,
          nextQuantity,
        );
        nextStatus = OrderItemStatusEnum.BACKORDERED;
        nextBackQty = backorderedQuantity;
      } else if (backorderedQuantity !== undefined) {
        if (item.status !== OrderItemStatusEnum.BACKORDERED) {
          throw new BadRequestException(
            'backorderedQuantity can only be adjusted on an item that is currently BACKORDERED (set status=BACKORDERED to flip an AVAILABLE item)',
          );
        }
        this.lineService.assertValidBackorderedQuantity(
          backorderedQuantity,
          nextQuantity,
        );
        nextBackQty = backorderedQuantity;
      }

      if (nextStatus === OrderItemStatusEnum.BACKORDERED) {
        this.lineService.assertValidBackorderedQuantity(
          nextBackQty,
          nextQuantity,
        );
      }

      const changes: Record<string, unknown> = {};
      if (prevQuantity !== nextQuantity) {
        changes.quantity = { from: prevQuantity, to: nextQuantity };
      }
      const backorderDiff = this.lineService.buildItemDiffEntry(
        item,
        { status: item.status, backorderedQuantity: item.backorderedQuantity },
        { status: nextStatus, backorderedQuantity: nextBackQty },
      );
      if (backorderDiff?.status) {
        changes.status = backorderDiff.status;
      }
      if (backorderDiff?.backorderedQuantity) {
        changes.backorderedQuantity = backorderDiff.backorderedQuantity;
      }

      if (Object.keys(changes).length === 0) {
        return { changed: false, notifyResults: [] };
      }

      const diff: Record<string, unknown> = {
        [`items.${item.id}`]: this.lineService.buildItemMutationDiffEntry(
          item,
          'update',
          changes,
        ),
      };

      item.quantity = nextQuantity;
      item.status = nextStatus;
      item.backorderedQuantity = nextBackQty;
      await em.getRepository(OrderItem).save(item);

      const activeItems = await this.lineService.findActiveOrderItems(
        em,
        order.id,
      );
      const nextTotal = this.lineService.computeTotal(activeItems);
      const { amountChanged } = this.lineService.applyTotalAndPaymentDiff(
        order,
        nextTotal,
        diff,
      );
      order.updatedAt = new Date();
      await em.getRepository(Order).save(order);

      await this.auditService.write(em, {
        actorUserId: actor.id,
        entityType: AuditEntityTypeEnum.ORDER,
        entityId: order.id,
        action: AuditActionEnum.UPDATE,
        diff,
        notes: notes ?? null,
      });

      const notifyResults =
        await this.notificationsService.collectOrderDetailEditNotifications(
          em,
          order,
          {
            amountChanged,
            backorderChanged: Boolean(
              changes.status || changes.backorderedQuantity,
            ),
            includeScm: false,
            notificationTitle: 'Order item updated',
          },
          actor,
        );

      return { changed: true, notifyResults };
    });

    return {
      orderId,
      changed: txn.changed,
      socketAction: txn.changed ? 'itemUpdated' : undefined,
      notifyResults: txn.notifyResults,
    };
  }

  async deleteItem(
    orderId: string,
    itemId: string,
    actor: AuthenticatedUser,
  ): Promise<OrderMutationResult> {
    const order = await this.queryService.loadOrderOrFail(orderId);
    this.lineService.assertOrderDetailsEditable(order);
    this.lineService.assertNotPaid(order);

    const txn = await this.dataSource.transaction(async (em) => {
      const item = await em.getRepository(OrderItem).findOne({
        where: { id: itemId, orderId: order.id, deletedAt: IsNull() },
        relations: { product: true },
      });
      if (!item) {
        throw new NotFoundException(
          `Item ${itemId} does not belong to order ${orderId}`,
        );
      }

      const activeCount = await em.getRepository(OrderItem).count({
        where: { orderId: order.id, deletedAt: IsNull() },
      });
      if (activeCount <= 1) {
        throw new BadRequestException('Order must contain at least one item');
      }

      const deletedAt = new Date();
      item.deletedAt = deletedAt;
      await em.getRepository(OrderItem).save(item);

      const activeItems = await this.lineService.findActiveOrderItems(
        em,
        order.id,
      );
      const nextTotal = this.lineService.computeTotal(activeItems);
      const diff: Record<string, unknown> = {
        [`items.${item.id}`]: this.lineService.buildItemMutationDiffEntry(
          item,
          'delete',
          {
            quantity: { from: item.quantity, to: null },
            status: { from: item.status, to: null },
            backorderedQuantity: { from: item.backorderedQuantity, to: null },
            deletedAt: { from: null, to: deletedAt.toISOString() },
          },
        ),
      };

      const { amountChanged } = this.lineService.applyTotalAndPaymentDiff(
        order,
        nextTotal,
        diff,
      );
      order.updatedAt = new Date();
      await em.getRepository(Order).save(order);

      await this.auditService.write(em, {
        actorUserId: actor.id,
        entityType: AuditEntityTypeEnum.ORDER,
        entityId: order.id,
        action: AuditActionEnum.UPDATE,
        diff,
      });

      const notifyResults =
        await this.notificationsService.collectOrderDetailEditNotifications(
          em,
          order,
          {
            amountChanged,
            backorderChanged: item.status === OrderItemStatusEnum.BACKORDERED,
            includeScm: true,
            notificationTitle: 'Order item deleted',
          },
          actor,
        );

      return { changed: true, notifyResults };
    });

    return {
      orderId,
      changed: txn.changed,
      socketAction: 'itemDeleted',
      notifyResults: txn.notifyResults,
    };
  }
}
