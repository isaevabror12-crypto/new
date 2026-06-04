import { Injectable } from '@nestjs/common';

import { OrderStatusEnum } from '@common/enums';
import { AuthenticatedUser } from '@common/interfaces';

import { SocketService } from '../../socket/socket.service';
import { OrderSocketAction } from '../../socket/dto';
import { OrderListItemDto } from '../dto';

import { OrdersQueryService } from './orders-query.service';

@Injectable()
export class OrderRealtimeService {
  constructor(
    private readonly queryService: OrdersQueryService,
    private readonly socketService: SocketService,
  ) {}

  async emitOrderChange(
    orderId: string,
    action: OrderSocketAction,
    actor: AuthenticatedUser,
    options?: {
      previousStatus?: OrderStatusEnum;
      nextStatus?: OrderStatusEnum;
    },
  ): Promise<OrderListItemDto> {
    const card = await this.queryService.findOneAsListItem(orderId);
    this.socketService.emitOrderChanged(card.id, {
      action,
      orderId: card.id,
      branchId: card.branch.id,
      actor: { id: actor.id, role: actor.role },
      previousStatus: options?.previousStatus,
      nextStatus: options?.nextStatus,
      card,
    });
    return card;
  }
}
