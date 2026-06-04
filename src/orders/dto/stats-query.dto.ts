import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsOptional } from 'class-validator';

export class StatsQueryDto {
  @ApiPropertyOptional({
    format: 'date-time',
    description:
      'Inclusive lower bound on `createdAt` (ISO-8601, UTC). Omit for all-time.',
  })
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional({
    format: 'date-time',
    description:
      'Inclusive upper bound on `createdAt` (ISO-8601, UTC). Omit for all-time.',
  })
  @IsOptional()
  @IsDateString()
  to?: string;
}
