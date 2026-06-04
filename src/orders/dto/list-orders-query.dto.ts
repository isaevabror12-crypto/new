import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  ArrayNotEmpty,
  IsArray,
  IsDateString,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';

import { PaginationQueryDto } from '../../common/dto';
import {
  DeliveryTypeEnum,
  OrderStatusEnum,
  PaymentStatusEnum,
  PaymentTypeEnum,
} from '@common/enums';

export class ListOrdersQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    enum: OrderStatusEnum,
    isArray: true,
    description:
      'Filter by one or more order statuses. Repeat the param (?statuses=DRAFT&statuses=CONFIRMED) or pass comma-separated (?statuses=DRAFT,CONFIRMED).',
  })
  @IsOptional()
  @Transform(({ value }): unknown => {
    const split = (s: string) =>
      s
        .split(',')
        .map((v) => v.trim())
        .filter(Boolean);
    if (Array.isArray(value)) {
      return (value as string[]).flatMap(split);
    }
    if (typeof value === 'string') {
      return split(value);
    }
    return value;
  })
  @IsArray()
  @ArrayNotEmpty()
  @IsEnum(OrderStatusEnum, { each: true })
  statuses?: OrderStatusEnum[];

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  branchId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  customerId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  salesManagerId?: string;

  @ApiPropertyOptional({ enum: PaymentStatusEnum })
  @IsOptional()
  @IsEnum(PaymentStatusEnum)
  paymentStatus?: PaymentStatusEnum;

  @ApiPropertyOptional({ enum: PaymentTypeEnum })
  @IsOptional()
  @IsEnum(PaymentTypeEnum)
  paymentType?: PaymentTypeEnum;

  @ApiPropertyOptional({ enum: DeliveryTypeEnum })
  @IsOptional()
  @IsEnum(DeliveryTypeEnum)
  deliveryType?: DeliveryTypeEnum;

  @ApiPropertyOptional({
    format: 'date-time',
    description:
      'Inclusive lower bound on `completedAt` (ISO-8601). Only matches orders that reached COMPLETED (rows with `completedAt IS NULL` are excluded).',
  })
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional({
    format: 'date-time',
    description:
      'Inclusive upper bound on `completedAt` (ISO-8601). Only matches orders that reached COMPLETED.',
  })
  @IsOptional()
  @IsDateString()
  to?: string;

  @ApiPropertyOptional({
    description:
      'Case-insensitive ILIKE match against order id/code, customer companyName, tin (INN), or sapId.',
    example: '26AA_001',
  })
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  search?: string;
}
