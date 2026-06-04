import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EntityManager } from 'typeorm';

import { Order } from '../../orders/entities';
import { Cart } from '../entities';

@Injectable()
export class CartLookupService {
  async loadCartOrFail(em: EntityManager, cartId: string): Promise<Cart> {
    const cart = await em.getRepository(Cart).findOneBy({ id: cartId });
    if (!cart) {
      throw new NotFoundException(`Cart ${cartId} was not found`);
    }
    return cart;
  }

  assertAttachable(cart: Cart, order: Order): void {
    if (!cart.isActive) {
      throw new BadRequestException(`Cart ${cart.id} is inactive`);
    }
    if (cart.orderId !== null) {
      throw new ConflictException(
        `Cart ${cart.id} is already attached to another order`,
      );
    }
    if (cart.branchId !== order.branchId) {
      throw new BadRequestException(
        `Cart ${cart.id} belongs to a different branch`,
      );
    }
  }

  loadActiveCartsForOrder(em: EntityManager, orderId: string): Promise<Cart[]> {
    return em.getRepository(Cart).find({ where: { orderId } });
  }
}
