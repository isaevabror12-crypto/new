import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  IsArray,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateNested,
} from 'class-validator';

import { OrderStatusEnum } from '@common/enums';

import { BackorderedItemDto } from './backordered-item.dto';

export class TransitionOrderDto {
  @ApiProperty({ enum: OrderStatusEnum })
  @IsEnum(OrderStatusEnum)
  nextStatus!: OrderStatusEnum;

  @ApiPropertyOptional({
    format: 'uuid',
    description:
      'Required on CONFIRMED → IN_COLLECTION; optional on READY → IN_COLLECTION (omit to retain the order’s existing picker, or pass a different id to reassign). Must reference a user with the PICKER role.',
  })
  @IsOptional()
  @IsUUID()
  pickerId?: string;

  @ApiPropertyOptional({
    type: [BackorderedItemDto],
    description:
      'Accepted on DRAFT → CONFIRMED (optional) and required on READY → PARTIAL. Declares which lines are backordered from the main warehouse: listed items become BACKORDERED with the given quantity; unlisted items become AVAILABLE. Omit or pass an empty array on DRAFT → CONFIRMED if everything is in stock; ≥1 entry is required on READY → PARTIAL.',
  })
  @IsOptional()
  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => BackorderedItemDto)
  backorderedItems?: BackorderedItemDto[];

  @ApiPropertyOptional({
    type: [String],
    description:
      'Used on PARTIAL → READY. Item ids whose backorder has arrived from the main warehouse — each is flipped to AVAILABLE with backorderedQuantity = 0. Every listed id must currently be BACKORDERED and belong to this order. Any item still BACKORDERED after applying this list blocks the transition.',
  })
  @IsOptional()
  @IsArray()
  @ArrayNotEmpty()
  @IsUUID('all', { each: true })
  arrivedItemIds?: string[];

  @ApiPropertyOptional({ maxLength: 2000 })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}
