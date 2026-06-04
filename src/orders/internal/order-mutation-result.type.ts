import { OrderStatusEnum } from '@common/enums';

import { OrderSocketAction } from '../../socket/dto';
import { NotifyResult } from '../../notifications/notifications.types';

export interface OrderMutationResult {
  orderId: string;
  changed: boolean;
  socketAction?: OrderSocketAction;
  socketMeta?: {
    previousStatus?: OrderStatusEnum;
    nextStatus?: OrderStatusEnum;
  };
  notifyResults: NotifyResult[];
}
