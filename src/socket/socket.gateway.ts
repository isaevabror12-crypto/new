import { Logger } from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';

import { UserRole } from '@common/enums';
import { AuthenticatedUser } from '@common/interfaces';

import { AuthService } from '../auth/auth.service';
import { SocketService } from './socket.service';

interface OrderWatchPayload {
  orderId?: unknown;
}

@WebSocketGateway({
  namespace: '/socket',
  transports: ['websocket'],
  cors: true,
})
export class SocketGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect
{
  private readonly logger = new Logger(SocketGateway.name);

  @WebSocketServer()
  private readonly server!: Server;

  constructor(
    private readonly authService: AuthService,
    private readonly socketService: SocketService,
  ) {}

  afterInit(server: Server): void {
    this.socketService.bindServer(server);
  }

  async handleConnection(client: Socket): Promise<void> {
    const token = this.extractToken(client);

    let user: AuthenticatedUser;
    try {
      user = await this.authService.authenticateAccessToken(token);
    } catch {
      this.logger.warn(
        `Socket ${client.id} rejected: invalid or missing token`,
      );
      client.disconnect(true);
      return;
    }

    (client.data as { user: AuthenticatedUser }).user = user;

    await client.join(`user:${user.id}`);
    await client.join(`role:${user.role}`);
    if (user.role !== UserRole.BASIC) {
      await client.join('orders:all');
    }

    this.logger.log(
      `Socket ${client.id} connected as ${user.username} (${user.role})`,
    );
  }

  handleDisconnect(client: Socket): void {
    const user = (client.data as { user?: AuthenticatedUser }).user;
    if (user) {
      this.logger.log(
        `Socket ${client.id} disconnected (${user.username}/${user.role})`,
      );
    }
  }

  @SubscribeMessage('order.watch')
  async handleOrderWatch(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: OrderWatchPayload,
  ): Promise<void> {
    const orderId = this.parseOrderId(body);
    if (!orderId) return;
    await client.join(`orders:${orderId}`);
  }

  @SubscribeMessage('order.unwatch')
  async handleOrderUnwatch(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: OrderWatchPayload,
  ): Promise<void> {
    const orderId = this.parseOrderId(body);
    if (!orderId) return;
    await client.leave(`orders:${orderId}`);
  }

  private extractToken(client: Socket): string | null {
    const auth = client.handshake.auth as { token?: unknown } | undefined;
    if (auth && typeof auth.token === 'string' && auth.token.length > 0) {
      return auth.token;
    }
    const header = client.handshake.headers.authorization;
    if (typeof header === 'string') {
      const [type, token] = header.split(' ');
      if (type === 'Bearer' && token) {
        return token;
      }
    }
    return null;
  }

  private parseOrderId(body: OrderWatchPayload): string | null {
    if (body && typeof body.orderId === 'string' && body.orderId.length > 0) {
      return body.orderId;
    }
    return null;
  }
}
