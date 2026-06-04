import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

import { NotificationEntityTypeEnum } from '@common/enums';

export class NotificationResponseDto {
  @ApiProperty({
    format: 'uuid',
    description: 'Recipient row id (per-user delivery row).',
  })
  id!: string;

  @ApiProperty({
    format: 'uuid',
    description:
      'Shared notification id; multiple users can share one notificationId.',
  })
  notificationId!: string;

  @ApiProperty({ description: "Event type, e.g. 'order.created'." })
  type!: string;

  @ApiProperty({ enum: NotificationEntityTypeEnum })
  entityType!: NotificationEntityTypeEnum;

  @ApiProperty({ format: 'uuid' })
  entityId!: string;

  @ApiProperty()
  title!: string;

  @ApiProperty()
  body!: string;

  @ApiPropertyOptional({
    nullable: true,
    type: 'object',
    additionalProperties: true,
  })
  data!: Record<string, unknown> | null;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  readAt!: Date | null;

  @ApiProperty({ type: String, format: 'date-time' })
  createdAt!: Date;
}
