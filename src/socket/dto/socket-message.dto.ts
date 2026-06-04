import { LanguageEnum, OrderStatusEnum, UserRole } from '@common/enums';
import { OrderListItemDto } from '../../orders/dto/order-list-item.dto';

export interface SocketMessage<T> {
  type: string;
  payload: T;
  sentAt: string;
}

export type OrderSocketAction =
  | 'created'
  | 'updated'
  | 'detailsUpdated'
  | 'transitioned'
  | 'paymentMarkedPaid'
  | 'paymentMarkedUnpaid'
  | 'itemAdded'
  | 'itemUpdated'
  | 'itemDeleted'
  | 'cartAttached'
  | 'cartDetached';

export interface OrderSocketPayload {
  action: OrderSocketAction;
  orderId: string;
  branchId: string;
  actor: { id: string; role: UserRole };
  previousStatus?: OrderStatusEnum;
  nextStatus?: OrderStatusEnum;
  card: OrderListItemDto;
}

export interface NotificationSocketPayload {
  id: string;
  notificationId: string;
  type: string;
  entityType: 'order';
  entityId: string;
  title: string;
  body: string;
  data: Record<string, unknown> | null;
  createdAt: string;
  unreadCount: number;
}

export interface UnreadCountSocketPayload {
  unreadCount: number;
}

export interface ProductImportSocketPayload {
  runId: string;
  importedAt: string;
  actor: { id: string; name: string };
  lang: LanguageEnum;
  createdCount: number;
  updatedCount: number;
  skippedCount: number;
}
