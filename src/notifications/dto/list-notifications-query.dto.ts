import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsOptional } from 'class-validator';

import { PaginationQueryDto } from '../../common/dto';
import { TransformBoolean } from '../../common/utils/transform-boolean.util';

export class ListNotificationsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    description:
      'Filter by read state. true = read, false = unread, omitted = both.',
  })
  @IsOptional()
  @TransformBoolean()
  @IsBoolean()
  isRead?: boolean;
}
