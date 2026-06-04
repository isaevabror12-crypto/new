import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { EntityManager, In, IsNull } from 'typeorm';

import { OrderItemStatusEnum, PaymentStatusEnum } from '@common/enums';
import {
  EDITABLE_ORDER_BACKORDER_STATUSES,
  EDITABLE_ORDER_DETAIL_STATUSES,
} from '@common/constants';
import { PublicCustomer } from '@common/interfaces';

import { Product } from '../../products/entities';
import { BackorderedItemDto, CreateOrderItemDto } from '../dto';
import { Order, OrderItem } from '../entities';

@Injectable()
export class OrderLineService {
  assertOrderDetailsEditable(order: Order): void {
    if (!EDITABLE_ORDER_DETAIL_STATUSES.includes(order.status)) {
      throw new BadRequestException(
        `Order details cannot be edited in status ${order.status}`,
      );
    }
  }

  assertNotPaid(order: Order): void {
    if (order.paymentStatus === PaymentStatusEnum.PAID) {
      throw new BadRequestException(
        `Order items cannot be changed while the order is PAID; unmark paid first via POST /orders/:id/unmark-paid`,
      );
    }
  }

  assertQuantityNotChangedWhilePaid(
    order: Order,
    quantity: string | undefined,
  ): void {
    if (
      quantity !== undefined &&
      order.paymentStatus === PaymentStatusEnum.PAID
    ) {
      throw new BadRequestException(
        `Item quantity cannot be changed while the order is PAID; backorder status edits are still allowed. To change quantity, unmark paid first via POST /orders/:id/unmark-paid`,
      );
    }
  }

  assertBackorderFieldsEditable(order: Order): void {
    if (!EDITABLE_ORDER_BACKORDER_STATUSES.includes(order.status)) {
      throw new BadRequestException(
        `Backorder fields cannot be edited in status ${order.status}`,
      );
    }
  }

  assertValidPositiveQuantity(value: string, field: string): void {
    const parsed = Number.parseFloat(value);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      throw new BadRequestException(`${field} must be > 0`);
    }
  }

  assertValidBackorderedQuantity(
    requested: string,
    itemQuantity: string,
  ): void {
    const req = Number.parseFloat(requested);
    const total = Number.parseFloat(itemQuantity);
    if (!Number.isFinite(req) || req <= 0 || req > total) {
      throw new BadRequestException(
        `backorderedQuantity must be > 0 and ≤ ${itemQuantity}`,
      );
    }
  }

  async findActiveOrderItems(
    em: EntityManager,
    orderId: string,
  ): Promise<OrderItem[]> {
    return em.getRepository(OrderItem).find({
      where: { orderId, deletedAt: IsNull() },
    });
  }

  async buildOrderItems(
    em: EntityManager,
    dtos: CreateOrderItemDto[],
    customer: PublicCustomer,
  ): Promise<OrderItem[]> {
    const productIds = dtos.map((item) => item.productId);
    const products = await em.getRepository(Product).find({
      where: { id: In(productIds) },
    });
    const productsById = new Map(products.map((p) => [p.id, p]));

    for (const id of productIds) {
      const product = productsById.get(id);
      if (!product) {
        throw new NotFoundException(`Product ${id} was not found`);
      }
      if (!product.isActive) {
        throw new BadRequestException(`Product ${product.sku} is not active`);
      }
    }

    const discountPercent = Number.parseFloat(customer.discountPercent) || 0;
    const discountFactor = 1 - discountPercent / 100;

    return dtos.map((dto) =>
      em.getRepository(OrderItem).create({
        productId: dto.productId,
        quantity: dto.quantity,
        backorderedQuantity: '0',
        originalPrice: dto.originalPrice ?? '0',
        discountedPrice: (
          Number.parseFloat(dto.originalPrice ?? '0') * discountFactor
        ).toFixed(2),
        status: OrderItemStatusEnum.AVAILABLE,
      }),
    );
  }

  computeTotal(items: OrderItem[]): string {
    const total = items.reduce((acc, item) => {
      const qty = Number.parseFloat(item.quantity) || 0;
      const price = Number.parseFloat(item.discountedPrice) || 0;
      return acc + qty * price;
    }, 0);
    return total.toFixed(2);
  }

  applyTotalAndPaymentDiff(
    order: Order,
    nextTotal: string,
    diff: Record<string, unknown>,
  ): { amountChanged: boolean } {
    if (nextTotal === order.totalAmount) {
      return { amountChanged: false };
    }

    diff.totalAmount = { from: order.totalAmount, to: nextTotal };
    order.totalAmount = nextTotal;
    return { amountChanged: true };
  }

  buildItemMutationDiffEntry(
    item: OrderItem,
    operation: 'add' | 'update' | 'delete',
    changes: Record<string, unknown>,
  ): Record<string, unknown> {
    return {
      operation,
      product: {
        id: item.product.id,
        sku: item.product.sku,
        name: item.product.name,
      },
      ...changes,
    };
  }

  buildItemDiffEntry(
    item: OrderItem,
    prev: { status: OrderItemStatusEnum; backorderedQuantity: string },
    next: { status: OrderItemStatusEnum; backorderedQuantity: string },
  ): Record<string, unknown> | null {
    const entry: Record<string, unknown> = {};
    if (prev.status !== next.status) {
      entry.status = { from: prev.status, to: next.status };
    }
    if (prev.backorderedQuantity !== next.backorderedQuantity) {
      entry.backorderedQuantity = {
        from: prev.backorderedQuantity,
        to: next.backorderedQuantity,
      };
    }
    if (Object.keys(entry).length === 0) {
      return null;
    }
    entry.product = {
      id: item.product.id,
      sku: item.product.sku,
      name: item.product.name,
    };
    return entry;
  }

  async applyBackorderDeclaration(
    em: EntityManager,
    order: Order,
    entries: BackorderedItemDto[],
  ): Promise<Record<string, unknown> | null> {
    const items = await em.getRepository(OrderItem).find({
      where: { orderId: order.id, deletedAt: IsNull() },
      relations: { product: true },
    });
    const itemsById = new Map(items.map((i) => [i.id, i]));
    const backorderedById = new Map<string, string>();

    for (const entry of entries) {
      if (backorderedById.has(entry.itemId)) {
        throw new BadRequestException(
          `Item ${entry.itemId} listed more than once in backorderedItems`,
        );
      }
      const item = itemsById.get(entry.itemId);
      if (!item) {
        throw new BadRequestException(
          `Item ${entry.itemId} does not belong to this order`,
        );
      }
      const requested = Number.parseFloat(entry.backorderedQuantity);
      const total = Number.parseFloat(item.quantity);
      if (!Number.isFinite(requested) || requested <= 0 || requested > total) {
        throw new BadRequestException(
          `backorderedQuantity for item ${entry.itemId} must be > 0 and ≤ ${item.quantity}`,
        );
      }
      backorderedById.set(entry.itemId, entry.backorderedQuantity);
    }

    const diff: Record<string, unknown> = {};
    const changedItems: OrderItem[] = [];
    for (const item of items) {
      const prev = {
        status: item.status,
        backorderedQuantity: item.backorderedQuantity,
      };
      const backQty = backorderedById.get(item.id);
      if (backQty !== undefined) {
        item.status = OrderItemStatusEnum.BACKORDERED;
        item.backorderedQuantity = backQty;
      } else {
        item.status = OrderItemStatusEnum.AVAILABLE;
        item.backorderedQuantity = '0';
      }
      const entry = this.buildItemDiffEntry(item, prev, {
        status: item.status,
        backorderedQuantity: item.backorderedQuantity,
      });
      if (entry) {
        diff[`items.${item.id}`] = entry;
        changedItems.push(item);
      }
    }
    if (changedItems.length > 0) {
      await em.getRepository(OrderItem).save(changedItems);
    }

    return Object.keys(diff).length > 0 ? diff : null;
  }
}
