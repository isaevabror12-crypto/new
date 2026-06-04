import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, In, IsNull, Repository } from 'typeorm';

import { UserRole } from '@common/enums';
import { AuthenticatedUser, PaginatedResponse } from '@common/interfaces';
import { buildPaginatedResponse } from '@common/utils';

import { UserBranch } from '../branches/entities';
import { SocketService } from '../socket/socket.service';
import { NotificationSocketPayload } from '../socket/dto';
import { User } from '../users/entities';

import {
  ListNotificationsQueryDto,
  MarkAllReadResponseDto,
  NotificationResponseDto,
  UnreadCountResponseDto,
} from './dto';
import { Notification, NotificationRecipient } from './entities';
import {
  NotifyPayload,
  NotifyRecipientsRules,
  NotifyResult,
} from './notifications.types';

const BRANCH_SCOPED_ROLES: ReadonlySet<UserRole> = new Set([
  UserRole.STORE_MANAGER,
  UserRole.PICKER,
]);

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    @InjectRepository(NotificationRecipient)
    private readonly recipientsRepo: Repository<NotificationRecipient>,
    @InjectRepository(Notification)
    private readonly notificationsRepo: Repository<Notification>,
    private readonly socketService: SocketService,
  ) {}

  async notify(
    em: EntityManager,
    payload: NotifyPayload,
    actor: AuthenticatedUser,
  ): Promise<NotifyResult> {
    const recipientUserIds = await this.resolveRecipients(
      em,
      payload.recipients,
      actor,
    );

    if (recipientUserIds.length === 0) {
      return { notificationId: '', recipientUserIds: [] };
    }

    const notification = em.getRepository(Notification).create({
      type: payload.type,
      entityType: payload.entityType,
      entityId: payload.entityId,
      title: payload.title,
      body: payload.body,
      data: payload.data ?? null,
    });
    const savedNotification = await em
      .getRepository(Notification)
      .save(notification);

    const rows = recipientUserIds.map((userId) =>
      em.getRepository(NotificationRecipient).create({
        notificationId: savedNotification.id,
        userId,
        readAt: null,
      }),
    );
    await em.getRepository(NotificationRecipient).save(rows);

    return {
      notificationId: savedNotification.id,
      recipientUserIds,
    };
  }

  async emitAfterCommit(result: NotifyResult): Promise<void> {
    if (!result.notificationId || result.recipientUserIds.length === 0) return;

    const notification = await this.notificationsRepo.findOne({
      where: { id: result.notificationId },
    });
    if (!notification) {
      this.logger.warn(
        `emitAfterCommit: notification ${result.notificationId} disappeared before emit`,
      );
      return;
    }

    const unreadCounts = await this.getUnreadCounts(result.recipientUserIds);

    for (const userId of result.recipientUserIds) {
      const unreadCount = unreadCounts.get(userId) ?? 0;
      const socketPayload: NotificationSocketPayload = {
        id: '',
        notificationId: notification.id,
        type: notification.type,
        entityType: 'order',
        entityId: notification.entityId,
        title: notification.title,
        body: notification.body,
        data: notification.data,
        createdAt: notification.createdAt.toISOString(),
        unreadCount,
      };

      const recipient = await this.recipientsRepo.findOne({
        where: { notificationId: notification.id, userId },
      });
      if (recipient) {
        socketPayload.id = recipient.id;
      }

      this.socketService.emitNotificationCreated(userId, socketPayload);
      this.socketService.emitUnreadCountChanged(userId, unreadCount);
    }
  }

  async list(
    userId: string,
    query: ListNotificationsQueryDto,
  ): Promise<PaginatedResponse<NotificationResponseDto>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const qb = this.recipientsRepo
      .createQueryBuilder('recipient')
      .innerJoinAndSelect('recipient.notification', 'notification')
      .where('recipient.userId = :userId', { userId })
      .orderBy('recipient.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    if (query.isRead === true) {
      qb.andWhere('recipient.readAt IS NOT NULL');
    } else if (query.isRead === false) {
      qb.andWhere('recipient.readAt IS NULL');
    }

    const [rows, total] = await qb.getManyAndCount();
    const data = rows.map((row) => this.toResponse(row));
    return buildPaginatedResponse(data, total, { page, limit });
  }

  async unreadCount(userId: string): Promise<UnreadCountResponseDto> {
    const unreadCount = await this.recipientsRepo.count({
      where: { userId, readAt: IsNull() },
    });
    return { unreadCount };
  }

  async markRead(
    userId: string,
    recipientId: string,
  ): Promise<NotificationResponseDto> {
    const recipient = await this.recipientsRepo.findOne({
      where: { id: recipientId },
      relations: { notification: true },
    });
    if (!recipient) {
      throw new NotFoundException(`Notification ${recipientId} was not found`);
    }
    if (recipient.userId !== userId) {
      throw new NotFoundException(`Notification ${recipientId} was not found`);
    }
    if (recipient.readAt) {
      return this.toResponse(recipient);
    }

    recipient.readAt = new Date();
    const saved = await this.recipientsRepo.save(recipient);

    const { unreadCount } = await this.unreadCount(userId);
    this.socketService.emitUnreadCountChanged(userId, unreadCount);

    return this.toResponse(saved);
  }

  async markAllRead(userId: string): Promise<MarkAllReadResponseDto> {
    const result = await this.recipientsRepo
      .createQueryBuilder()
      .update(NotificationRecipient)
      .set({ readAt: () => 'now()' })
      .where('userId = :userId', { userId })
      .andWhere('readAt IS NULL')
      .execute();

    const updated = result.affected ?? 0;
    if (updated > 0) {
      this.socketService.emitUnreadCountChanged(userId, 0);
    }
    return { updated };
  }

  // Always exclude actor unless explicit `includeActor` is set.
  private async resolveRecipients(
    em: EntityManager,
    rules: NotifyRecipientsRules,
    actor: AuthenticatedUser,
  ): Promise<string[]> {
    const explicit = (rules.userIds ?? []).filter(
      (id) => typeof id === 'string' && id.length > 0,
    );

    const roleIds = await this.resolveRoleRecipients(
      em,
      rules.roles ?? [],
      rules.branchId,
    );

    const merged = new Set<string>([...explicit, ...roleIds]);

    if (merged.size === 0) {
      return [];
    }

    const activeIds = await this.filterActive(em, Array.from(merged));
    const activeSet = new Set(activeIds);
    if (!rules.includeActor) {
      activeSet.delete(actor.id);
    }
    return Array.from(activeSet);
  }

  private async resolveRoleRecipients(
    em: EntityManager,
    roles: UserRole[],
    branchId: string | undefined,
  ): Promise<string[]> {
    if (roles.length === 0) return [];

    const branchScopedRoles: UserRole[] = [];
    const globalRoles: UserRole[] = [];

    for (const role of roles) {
      if (branchId && BRANCH_SCOPED_ROLES.has(role)) {
        branchScopedRoles.push(role);
      } else {
        globalRoles.push(role);
      }
    }

    const ids = new Set<string>();

    if (globalRoles.length > 0) {
      const rows = await em
        .getRepository(User)
        .createQueryBuilder('user')
        .select('user.id', 'id')
        .where('user.role IN (:...roles)', { roles: globalRoles })
        .andWhere('user.isActive = true')
        .getRawMany<{ id: string }>();
      for (const row of rows) {
        ids.add(row.id);
      }
    }

    if (branchScopedRoles.length > 0 && branchId) {
      const rows = await em
        .getRepository(UserBranch)
        .createQueryBuilder('ub')
        .innerJoin(User, 'user', 'user.id = ub.userId')
        .select('ub.userId', 'id')
        .where('ub.branchId = :branchId', { branchId })
        .andWhere('user.role IN (:...roles)', { roles: branchScopedRoles })
        .andWhere('user.isActive = true')
        .getRawMany<{ id: string }>();
      for (const row of rows) {
        ids.add(row.id);
      }
    }

    return Array.from(ids);
  }

  private async filterActive(
    em: EntityManager,
    ids: string[],
  ): Promise<string[]> {
    if (ids.length === 0) return [];
    const rows = await em.getRepository(User).find({
      where: { id: In(ids), isActive: true },
      select: ['id'],
    });
    return rows.map((u) => u.id);
  }

  private async getUnreadCounts(
    userIds: string[],
  ): Promise<Map<string, number>> {
    if (userIds.length === 0) return new Map();
    const rows = await this.recipientsRepo
      .createQueryBuilder('recipient')
      .select('recipient.userId', 'userId')
      .addSelect('COUNT(*)', 'count')
      .where('recipient.userId IN (:...userIds)', { userIds })
      .andWhere('recipient.readAt IS NULL')
      .groupBy('recipient.userId')
      .getRawMany<{ userId: string; count: string }>();
    return new Map(rows.map((r) => [r.userId, Number.parseInt(r.count, 10)]));
  }

  private toResponse(row: NotificationRecipient): NotificationResponseDto {
    const n = row.notification;
    return {
      id: row.id,
      notificationId: n.id,
      type: n.type,
      entityType: n.entityType,
      entityId: n.entityId,
      title: n.title,
      body: n.body,
      data: n.data,
      readAt: row.readAt,
      createdAt: row.createdAt,
    };
  }
}
