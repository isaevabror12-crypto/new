import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsNumberString,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

import { OrderItemStatusEnum } from '@common/enums';

export class UpdateOrderItemDto {
  @ApiPropertyOptional({
    example: '10.000',
    description:
      'New ordered quantity as a positive decimal string. Stored as numeric(18,3).',
  })
  @IsOptional()
  @IsNumberString({ no_symbols: false })
  quantity?: string;

  @ApiPropertyOptional({
    enum: OrderItemStatusEnum,
    description:
      'Backorder status edit. Only accepted while order is CONFIRMED, IN_COLLECTION, or PARTIAL.',
  })
  @IsOptional()
  @IsEnum(OrderItemStatusEnum)
  status?: OrderItemStatusEnum;

  @ApiPropertyOptional({
    example: '2.500',
    description:
      "Backordered amount. Required when status=BACKORDERED. When status is omitted, adjusts an item that is already BACKORDERED. Must be > 0 and <= the line's quantity.",
  })
  @IsOptional()
  @IsNumberString({ no_symbols: false })
  backorderedQuantity?: string;

  @ApiPropertyOptional({ maxLength: 2000 })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}
