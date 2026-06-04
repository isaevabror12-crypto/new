import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';

import {
  AuditActionEnum,
  AuditEntityTypeEnum,
  OrderStatusEnum,
  UserRole,
} from '@common/enums';
import { AuthenticatedUser } from '@common/interfaces';

import { AuditService } from '../../audit/audit.service';
import { Cart } from '../../carts/entities';
import { CartLookupService } from '../../carts/internal';
import { AttachCartDto } from '../../carts/dto';
import { Order } from '../entities';

import { OrderMutationResult } from './order-mutation-result.type';
import { OrdersQueryService } from './orders-query.service';

const CART_MUTATION_STATUSES: OrderStatusEnum[] = [
  OrderStatusEnum.IN_COLLECTION,
];

@Injectable()
export class OrderCartsMutationService {
  constructor(
    @InjectDataSource()
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    private readonly queryService: OrdersQueryService,
    private readonly cartLookup: CartLookupService,
  ) {}

  async attach(
    orderId: string,
    dto: AttachCartDto,
    actor: AuthenticatedUser,
  ): Promise<OrderMutationResult> {
    const order = await this.queryService.loadOrderOrFail(orderId);
    this.assertActorAllowed(order, actor);
    this.assertPickingState(order);

    await this.dataSource.transaction(async (em) => {
      const cart = await this.cartLookup.loadCartOrFail(em, dto.cartId);
      this.cartLookup.assertAttachable(cart, order);

      cart.orderId = order.id;
      await em.getRepository(Cart).save(cart);

      order.updatedAt = new Date();
      await em.getRepository(Order).save(order);

      await this.auditService.write(em, {
        actorUserId: actor.id,
        entityType: AuditEntityTypeEnum.ORDER,
        entityId: order.id,
        action: AuditActionEnum.UPDATE,
        diff: {
          [`carts.${cart.id}`]: {
            operation: 'attach',
            cart: { id: cart.id, cartNumber: cart.cartNumber },
          },
        },
      });
    });

    return {
      orderId,
      changed: true,
      socketAction: 'cartAttached',
      notifyResults: [],
    };
  }

  async detach(
    orderId: string,
    cartId: string,
    actor: AuthenticatedUser,
  ): Promise<OrderMutationResult> {
    const order = await this.queryService.loadOrderOrFail(orderId);
    this.assertActorAllowed(order, actor);
    this.assertPickingState(order);

    await this.dataSource.transaction(async (em) => {
      const cart = await this.cartLookup.loadCartOrFail(em, cartId);
      if (cart.orderId !== order.id) {
        throw new NotFoundException(
          `Cart ${cartId} is not attached to order ${orderId}`,
        );
      }

      cart.orderId = null;
      await em.getRepository(Cart).save(cart);

      order.updatedAt = new Date();
      await em.getRepository(Order).save(order);

      await this.auditService.write(em, {
        actorUserId: actor.id,
        entityType: AuditEntityTypeEnum.ORDER,
        entityId: order.id,
        action: AuditActionEnum.UPDATE,
        diff: {
          [`carts.${cart.id}`]: {
            operation: 'detach',
            cart: { id: cart.id, cartNumber: cart.cartNumber },
          },
        },
      });
    });

    return {
      orderId,
      changed: true,
      socketAction: 'cartDetached',
      notifyResults: [],
    };
  }

  private assertActorAllowed(order: Order, actor: AuthenticatedUser): void {
    if (actor.role === UserRole.PICKER && order.pickerId !== actor.id) {
      throw new ForbiddenException(
        `Picker can only manage carts on their own assigned order`,
      );
    }
  }

  private assertPickingState(order: Order): void {
    if (!CART_MUTATION_STATUSES.includes(order.status)) {
      throw new BadRequestException(
        `Carts can only be attached or detached while the order is IN_COLLECTION (current: ${order.status})`,
      );
    }
  }
}
