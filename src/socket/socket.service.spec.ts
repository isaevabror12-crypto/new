import { Test, TestingModule } from '@nestjs/testing';
import type { Server } from 'socket.io';

import { OrderStatusEnum, UserRole } from '@common/enums';

import { OrderSocketPayload, SocketMessage } from './dto';
import { SocketService } from './socket.service';

interface CapturedEmit {
  room: string;
  event: string;
  message: SocketMessage<unknown>;
}

function buildServerStub(): { server: Server; captured: CapturedEmit[] } {
  const captured: CapturedEmit[] = [];
  const server = {
    to(room: string) {
      return {
        emit(event: string, message: SocketMessage<unknown>) {
          captured.push({ room, event, message });
        },
      };
    },
  } as unknown as Server;
  return { server, captured };
}

describe('SocketService', () => {
  let service: SocketService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [SocketService],
    }).compile();
    service = module.get(SocketService);
  });

  it('emitToRoom is a no-op until bindServer is called', () => {
    expect(() =>
      service.emitToRoom('orders:all', 'orders.changed', {}),
    ).not.toThrow();
  });

  it('emits the SocketMessage envelope with type, payload, sentAt', () => {
    const { server, captured } = buildServerStub();
    service.bindServer(server);

    service.emitToRoom('user:123', 'something', { foo: 'bar' });

    expect(captured).toHaveLength(1);
    const [entry] = captured;
    expect(entry.room).toBe('user:123');
    expect(entry.event).toBe('message');
    expect(entry.message.type).toBe('something');
    expect(entry.message.payload).toEqual({ foo: 'bar' });
    expect(typeof entry.message.sentAt).toBe('string');
    expect(Number.isNaN(Date.parse(entry.message.sentAt))).toBe(false);
  });

  it('emitOrderChanged hits orders:all and orders:<id> with the expected types', () => {
    const { server, captured } = buildServerStub();
    service.bindServer(server);

    const payload: OrderSocketPayload = {
      action: 'transitioned',
      orderId: 'order-1',
      branchId: 'branch-1',
      actor: { id: 'user-1', role: UserRole.STORE_MANAGER },
      previousStatus: OrderStatusEnum.CONFIRMED,
      nextStatus: OrderStatusEnum.IN_COLLECTION,
      card: { id: 'order-1' } as unknown as OrderSocketPayload['card'],
    };

    service.emitOrderChanged('order-1', payload);

    expect(captured.map((c) => `${c.room}:${c.message.type}`)).toEqual([
      'orders:all:orders.changed',
      'orders:order-1:order.changed',
    ]);
    expect(captured[0].message.payload).toBe(payload);
    expect(captured[1].message.payload).toBe(payload);
  });

  it('emitNotificationCreated emits to user:<id> with type notification.created', () => {
    const { server, captured } = buildServerStub();
    service.bindServer(server);

    service.emitNotificationCreated('user-9', {
      id: 'r-1',
      notificationId: 'n-1',
      type: 'order.created',
      entityType: 'order',
      entityId: 'order-1',
      title: 't',
      body: 'b',
      data: null,
      createdAt: new Date(0).toISOString(),
      unreadCount: 4,
    });

    expect(captured).toHaveLength(1);
    expect(captured[0].room).toBe('user:user-9');
    expect(captured[0].message.type).toBe('notification.created');
  });

  it('emitUnreadCountChanged emits a count payload to user:<id>', () => {
    const { server, captured } = buildServerStub();
    service.bindServer(server);

    service.emitUnreadCountChanged('user-9', 7);

    expect(captured).toHaveLength(1);
    expect(captured[0].room).toBe('user:user-9');
    expect(captured[0].message.type).toBe('notifications.unread_count_changed');
    expect(captured[0].message.payload).toEqual({ unreadCount: 7 });
  });
});
