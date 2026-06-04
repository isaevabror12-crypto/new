import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager, IsNull } from 'typeorm';

import {
  ALLOWED_ORDER_TRANSITIONS,
  ORDER_TRANSITION_ROLES,
} from '@common/constants';
import {
  AuditActionEnum,
  AuditEntityTypeEnum,
  OrderItemStatusEnum,
  OrderStatusEnum,
  PaymentStatusEnum,
  UserRole,
} from '@common/enums';
import { AuthenticatedUser } from '@common/interfaces';

import { AuditService } from '../../audit/audit.service';
import { Cart } from '../../carts/entities';
import { CartLookupService } from '../../carts/internal';
import { User } from '../../users/entities';
import { TransitionOrderDto } from '../dto';
import { Order, OrderItem } from '../entities';

import { OrderLineService } from './order-line.service';
import { OrderMutationResult } from './order-mutation-result.type';
import { OrderNotificationsService } from './order-notifications.service';
import { OrderPaymentPolicy } from './order-payment.policy';
import { OrdersQueryService } from './orders-query.service';

@Injectable()
export class OrderTransitionService {
  constructor(
    @InjectDataSource()
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    private readonly queryService: OrdersQueryService,
    private readonly lineService: OrderLineService,
    private readonly notificationsService: OrderNotificationsService,
    private readonly paymentPolicy: OrderPaymentPolicy,
    private readonly cartLookup: CartLookupService,
  ) {}

  async transition(
    id: string,
    dto: TransitionOrderDto,
    actor: AuthenticatedUser,
  ): Promise<OrderMutationResult> {
    const order = await this.queryService.loadOrderOrFail(id);

    const from = order.status;
    const to = dto.nextStatus;

    if (from === to) {
      throw new BadRequestException(`Order is already in status ${from}`);
    }

    if (!ALLOWED_ORDER_TRANSITIONS[from].includes(to)) {
      throw new BadRequestException(
        `Transition ${from} → ${to} is not allowed`,
      );
    }

    const allowedRoles = ORDER_TRANSITION_ROLES[`${from}->${to}`] ?? [];
    if (!allowedRoles.includes(actor.role)) {
      throw new ForbiddenException(
        `Role ${actor.role} cannot perform ${from} → ${to}`,
      );
    }

    if (actor.role === UserRole.PICKER && order.pickerId !== actor.id) {
      throw new ForbiddenException(
        `Picker can only advance their own assigned order`,
      );
    }

    if (
      from === OrderStatusEnum.READY &&
      to === OrderStatusEnum.COMPLETED &&
      order.paymentStatus !== PaymentStatusEnum.PAID
    ) {
      throw new BadRequestException(
        `Order must be marked PAID before READY → COMPLETED`,
      );
    }

    if (
      from === OrderStatusEnum.READY &&
      (to === OrderStatusEnum.IN_COLLECTION ||
        to === OrderStatusEnum.PARTIAL) &&
      order.paymentStatus === PaymentStatusEnum.PAID &&
      !this.paymentPolicy.isBankPayment(order.paymentType)
    ) {
      throw new BadRequestException(
        `READY → ${to} is blocked for PAID cash/card orders. Unmark paid first via POST /orders/:id/unmark-paid`,
      );
    }

    const notifyResults = await this.dataSource.transaction(async (em) => {
      const itemDiff = await this.applyTransitionSideEffects(
        em,
        order,
        to,
        dto,
      );

      order.status = to;
      await em.getRepository(Order).save(order);

      await this.auditService.write(em, {
        actorUserId: actor.id,
        entityType: AuditEntityTypeEnum.ORDER,
        entityId: order.id,
        action: AuditActionEnum.STATUS_CHANGE,
        fromState: from,
        toState: to,
        diff: itemDiff,
        notes: dto.notes ?? null,
      });

      return this.notificationsService.collectTransitionNotifications(
        em,
        order,
        from,
        to,
        itemDiff,
        actor,
      );
    });

    return {
      orderId: id,
      changed: true,
      socketAction: 'transitioned',
      socketMeta: { previousStatus: from, nextStatus: to },
      notifyResults,
    };
  }

  private async applyTransitionSideEffects(
    em: EntityManager,
    order: Order,
    to: OrderStatusEnum,
    dto: TransitionOrderDto,
  ): Promise<Record<string, unknown> | null> {
    switch (to) {
      case OrderStatusEnum.CONFIRMED: {
        const itemDiff = await this.lineService.applyBackorderDeclaration(
          em,
          order,
          dto.backorderedItems ?? [],
        );
        order.code = await this.generateOrderCode(em);
        return itemDiff;
      }
      case OrderStatusEnum.IN_COLLECTION: {
        if (dto.pickerId) {
          const picker = await em.getRepository(User).findOneBy({
            id: dto.pickerId,
          });
          if (!picker) {
            throw new NotFoundException(`User ${dto.pickerId} was not found`);
          }
          if (picker.role !== UserRole.PICKER) {
            throw new BadRequestException(
              `Picker must have role ${UserRole.PICKER}`,
            );
          }
          order.pickerId = picker.id;
          return null;
        }
        if (
          order.status === OrderStatusEnum.READY ||
          order.status === OrderStatusEnum.PARTIAL
        ) {
          return null;
        }
        throw new BadRequestException(
          'pickerId is required to start collection',
        );
      }
      case OrderStatusEnum.PARTIAL: {
        if (order.status === OrderStatusEnum.READY) {
          if (!dto.backorderedItems?.length) {
            throw new BadRequestException(
              'backorderedItems is required on READY → PARTIAL',
            );
          }
          return this.lineService.applyBackorderDeclaration(
            em,
            order,
            dto.backorderedItems,
          );
        }
        if (dto.backorderedItems?.length) {
          throw new BadRequestException(
            'backorderedItems is no longer accepted on IN_COLLECTION → PARTIAL; declare backorders at confirm time or via PATCH /orders/:orderId/items/:itemId',
          );
        }
        const backorderedCount = await em.getRepository(OrderItem).count({
          where: {
            orderId: order.id,
            status: OrderItemStatusEnum.BACKORDERED,
            deletedAt: IsNull(),
          },
        });
        if (backorderedCount === 0) {
          throw new BadRequestException(
            'Cannot transition to PARTIAL without at least one BACKORDERED item',
          );
        }
        return null;
      }
      case OrderStatusEnum.READY: {
        const arrivedIds = dto.arrivedItemIds ?? [];
        const diff: Record<string, unknown> = {};
        let stillBackordered: number;

        if (arrivedIds.length > 0) {
          const seen = new Set<string>();
          const items = await em.getRepository(OrderItem).find({
            where: { orderId: order.id, deletedAt: IsNull() },
            relations: { product: true },
          });
          const itemsById = new Map(items.map((i) => [i.id, i]));
          const toSave: OrderItem[] = [];

          for (const id of arrivedIds) {
            if (seen.has(id)) {
              throw new BadRequestException(
                `Item ${id} listed more than once in arrivedItemIds`,
              );
            }
            seen.add(id);
            const item = itemsById.get(id);
            if (!item) {
              throw new BadRequestException(
                `Item ${id} does not belong to this order`,
              );
            }
            if (item.status !== OrderItemStatusEnum.BACKORDERED) {
              throw new BadRequestException(
                `Item ${id} is not BACKORDERED (current status: ${item.status})`,
              );
            }
            const prev = {
              status: item.status,
              backorderedQuantity: item.backorderedQuantity,
            };
            item.status = OrderItemStatusEnum.AVAILABLE;
            item.backorderedQuantity = '0';
            toSave.push(item);
            const entry = this.lineService.buildItemDiffEntry(item, prev, {
              status: item.status,
              backorderedQuantity: item.backorderedQuantity,
            });
            if (entry) {
              diff[`items.${item.id}`] = entry;
            }
          }
          await em.getRepository(OrderItem).save(toSave);

          stillBackordered = items.filter(
            (i) => i.status === OrderItemStatusEnum.BACKORDERED,
          ).length;
        } else {
          stillBackordered = await em.getRepository(OrderItem).count({
            where: {
              orderId: order.id,
              status: OrderItemStatusEnum.BACKORDERED,
              deletedAt: IsNull(),
            },
          });
        }

        if (stillBackordered > 0) {
          throw new BadRequestException(
            `Cannot move to READY while ${stillBackordered} item(s) are still BACKORDERED`,
          );
        }
        return Object.keys(diff).length > 0 ? diff : null;
      }
      case OrderStatusEnum.COMPLETED: {
        order.completedAt = new Date();
        const freed = await this.cartLookup.loadActiveCartsForOrder(
          em,
          order.id,
        );
        if (freed.length === 0) {
          return null;
        }
        await em
          .getRepository(Cart)
          .update({ orderId: order.id }, { orderId: null });
        return {
          cartsFreed: freed.map((c) => ({
            id: c.id,
            cartNumber: c.cartNumber,
          })),
        };
      }
      default:
        return null;
    }
  }

  private async generateOrderCode(em: EntityManager): Promise<string> {
    const yy = new Date().getFullYear().toString().slice(-2);
    const result = await em
      .getRepository(Order)
      .createQueryBuilder('order')
      .select('MAX(order.code)', 'maxCode')
      .where('order.code LIKE :prefix', { prefix: `${yy}%` })
      .getRawOne<{ maxCode: string | null }>();

    if (!result?.maxCode) {
      return `${yy}AA_001`;
    }

    // Parse format: {YY}{LL}_{NNN}  e.g. "26AA_001"
    const letters = result.maxCode.slice(2, 4);
    const num = Number.parseInt(result.maxCode.slice(5), 10);

    if (num < 999) {
      return `${yy}${letters}_${(num + 1).toString().padStart(3, '0')}`;
    }

    // Roll to next letter pair: AA → AB → … → AZ → BA → …
    let first = letters.charCodeAt(0) - 65;
    let second = letters.charCodeAt(1) - 65 + 1;
    if (second > 25) {
      second = 0;
      first += 1;
    }
    return `${yy}${String.fromCharCode(65 + first)}${String.fromCharCode(65 + second)}_001`;
  }
}
