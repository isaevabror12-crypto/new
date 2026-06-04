import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';

import { CurrentUser } from '../auth/decorators';
import { ApiCustomResponse } from '../common/decorators';
import { AuthenticatedUser } from '@common/interfaces';

import {
  ListNotificationsQueryDto,
  MarkAllReadResponseDto,
  NotificationResponseDto,
  UnreadCountResponseDto,
} from './dto';
import { NotificationsService } from './notifications.service';

@ApiTags('Notifications')
@ApiBearerAuth()
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @ApiOperation({
    summary:
      "Paginated list of the caller's notifications. Optional `isRead` filter.",
  })
  @ApiCustomResponse({
    model: NotificationResponseDto,
    isPaginated: true,
    unauthorized: true,
  })
  @Get()
  list(
    @CurrentUser() actor: AuthenticatedUser,
    @Query() query: ListNotificationsQueryDto,
  ) {
    return this.notificationsService.list(actor.id, query);
  }

  @ApiOperation({ summary: "Caller's unread notification count." })
  @ApiCustomResponse({
    model: UnreadCountResponseDto,
    unauthorized: true,
  })
  @Get('unread-count')
  unreadCount(@CurrentUser() actor: AuthenticatedUser) {
    return this.notificationsService.unreadCount(actor.id);
  }

  @ApiOperation({
    summary:
      'Mark a single notification recipient row as read (idempotent on already-read rows).',
  })
  @ApiParam({
    name: 'id',
    format: 'uuid',
    description: 'NotificationRecipient.id (the per-user delivery row).',
  })
  @ApiCustomResponse({
    model: NotificationResponseDto,
    badRequest: 'Invalid id format',
    unauthorized: true,
    notFound: 'Notification not found for this user',
  })
  @Patch(':id/read')
  markRead(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.notificationsService.markRead(actor.id, id);
  }

  @ApiOperation({
    summary: "Mark all of the caller's unread notifications as read.",
  })
  @ApiCustomResponse({
    model: MarkAllReadResponseDto,
    status: HttpStatus.OK,
    unauthorized: true,
  })
  @HttpCode(HttpStatus.OK)
  @Patch('read-all')
  markAllRead(@CurrentUser() actor: AuthenticatedUser) {
    return this.notificationsService.markAllRead(actor.id);
  }
}
