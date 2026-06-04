import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateNested,
} from 'class-validator';

import { DeliveryTypeEnum, PaymentStatusEnum } from '@common/enums';
import { IsNotInPast } from '@common/validators';

import { CreateOrderItemDto } from './create-order-item.dto';

export class CreateOrderDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  customerId!: string;

  @ApiProperty({
    format: 'uuid',
    description: 'Must reference an active contract belonging to `customerId`.',
  })
  @IsUUID()
  contractId!: string;

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  branchId!: string;

  @ApiProperty({
    example: '2026-05-01T12:00:00.000Z',
    description:
      'Required-by date (end date shown on the Kanban card). Must not be in the past.',
  })
  @IsDateString()
  @IsNotInPast()
  endDate!: string;

  @ApiProperty({ type: [CreateOrderItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CreateOrderItemDto)
  items!: CreateOrderItemDto[];

  @ApiPropertyOptional({
    enum: DeliveryTypeEnum,
    default: DeliveryTypeEnum.DELIVERY,
    description: 'Defaults to DELIVERY when omitted',
  })
  @IsOptional()
  @IsEnum(DeliveryTypeEnum)
  deliveryType?: DeliveryTypeEnum;

  @ApiPropertyOptional({
    enum: PaymentStatusEnum,
    default: PaymentStatusEnum.UNPAID,
    description:
      'Optional. When set to PAID at creation, the same per-paymentType role gate as POST /orders/:id/mark-paid is enforced (bank-paid → ADMIN/ACCOUNTANT only; cash/card → any role except PICKER and BASIC). Omit to leave the order UNPAID.',
  })
  @IsOptional()
  @IsEnum(PaymentStatusEnum)
  paymentStatus?: PaymentStatusEnum;

  @ApiPropertyOptional({ maxLength: 2000 })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}
