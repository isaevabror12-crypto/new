import { ApiProperty } from '@nestjs/swagger';

export class UnreadCountResponseDto {
  @ApiProperty({ description: 'Total unread notifications for the caller.' })
  unreadCount!: number;
}
