import { Injectable, Logger } from '@nestjs/common';
import { Server } from 'socket.io';

import {
  NotificationSocketPayload,
  OrderSocketPayload,
  SocketMessage,
  UnreadCountSocketPayload,
} from './dto';

@Injectable()
export class SocketService {
  private readonly logger = new Logger(SocketService.name);
  private server: Server | null = null;

  bindServer(server: Server): void {
    this.server = server;
    this.logger.log('Socket.IO server bound to SocketService');
  }

  emitToRoom<T>(room: string, type: string, payload: T): void {
    if (!this.server) {
      return;
    }
    const message: SocketMessage<T> = {
      type,
      payload,
      sentAt: new Date().toISOString(),
    };
    const recipientCount = this.countLocalRecipients(room);
    this.logger.log(
      `→ room=${room} type=${type} localRecipients=${recipientCount} payload=${this.previewPayload(payload)}`,
    );
    this.server.to(room).emit('message', message);
  }

  private countLocalRecipients(room: string): number | string {
    try {
      const adapter = (
        this.server as unknown as {
          adapter?: { rooms?: Map<string, Set<string>> };
        }
      ).adapter;
      const sockets = adapter?.rooms?.get(room);
      return sockets ? sockets.size : 0;
    } catch {
      return '?';
    }
  }

  private previewPayload(payload: unknown): string {
    try {
      const json = JSON.stringify(payload);
      if (!json) return String(payload);
      return json.length > 500
        ? `${json.slice(0, 500)}…(${json.length}b)`
        : json;
    } catch {
      return '<unserializable>';
    }
  }

  emitOrderChanged(orderId: string, payload: OrderSocketPayload): void {
    this.emitToRoom('orders:all', 'orders.changed', payload);
    this.emitToRoom(`orders:${orderId}`, 'order.changed', payload);
  }

  emitNotificationCreated(
    userId: string,
    payload: NotificationSocketPayload,
  ): void {
    this.emitToRoom(`user:${userId}`, 'notification.created', payload);
  }

  emitUnreadCountChanged(userId: string, unreadCount: number): void {
    const payload: UnreadCountSocketPayload = { unreadCount };
    this.emitToRoom(
      `user:${userId}`,
      'notifications.unread_count_changed',
      payload,
    );
  }
}
