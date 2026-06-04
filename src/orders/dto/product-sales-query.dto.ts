import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsDateString,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';

import { PaginationQueryDto } from '@common/dto';
import { TransformBoolean } from '@common/utils/transform-boolean.util';

export class ProductSalesByProductQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    format: 'date-time',
    description:
      'Inclusive lower bound on `orders.createdAt` (ISO-8601). When both `from` and `to` are omitted, the service defaults to a rolling 90-day window from now.',
  })
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional({
    format: 'date-time',
    description:
      'Inclusive upper bound on `orders.createdAt` (ISO-8601). When both `from` and `to` are omitted, the service defaults to a rolling 90-day window from now.',
  })
  @IsOptional()
  @IsDateString()
  to?: string;

  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Restrict to a single branch.',
  })
  @IsOptional()
  @IsUUID()
  branchId?: string;

  @ApiPropertyOptional({
    format: 'uuid',
    description:
      'Restrict to a single customer (e.g. "what is account X buying most?"). Backed by IDX_orders_customerId_createdAt.',
  })
  @IsOptional()
  @IsUUID()
  customerId?: string;

  @ApiPropertyOptional({
    description:
      'Exact category match (case-sensitive). Mutually exclusive with `uncategorized=true`.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  category?: string;

  @ApiPropertyOptional({
    type: Boolean,
    description:
      'When true, restricts to products with category IS NULL. Mutually exclusive with `category`.',
  })
  @IsOptional()
  @TransformBoolean()
  @IsBoolean()
  uncategorized?: boolean;
}

export class ProductSalesByCategoryQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    format: 'date-time',
    description:
      'Inclusive lower bound on `orders.createdAt` (ISO-8601). When both `from` and `to` are omitted, the service defaults to a rolling 90-day window from now.',
  })
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional({
    format: 'date-time',
    description:
      'Inclusive upper bound on `orders.createdAt` (ISO-8601). When both `from` and `to` are omitted, the service defaults to a rolling 90-day window from now.',
  })
  @IsOptional()
  @IsDateString()
  to?: string;

  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Restrict to a single branch.',
  })
  @IsOptional()
  @IsUUID()
  branchId?: string;

  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Restrict to a single customer.',
  })
  @IsOptional()
  @IsUUID()
  customerId?: string;
}
