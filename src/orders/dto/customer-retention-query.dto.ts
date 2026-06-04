import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsOptional } from 'class-validator';

import { PaginationQueryDto } from '@common/dto';

export class CustomerRetentionPaginationQueryDto extends PaginationQueryDto {}

export class EngagementRankingQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    format: 'date-time',
    description:
      'Inclusive lower bound on `createdAt` (ISO-8601, UTC). When both `from` and `to` are omitted, the service defaults to a rolling 90-day window from now.',
  })
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional({
    format: 'date-time',
    description:
      'Inclusive upper bound on `createdAt` (ISO-8601, UTC). When both `from` and `to` are omitted, the service defaults to a rolling 90-day window from now.',
  })
  @IsOptional()
  @IsDateString()
  to?: string;
}
