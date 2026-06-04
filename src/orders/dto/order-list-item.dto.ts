import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

import {
  DeliveryTypeEnum,
  OrderStatusEnum,
  PaymentStatusEnum,
  PaymentTypeEnum,
} from '@common/enums';

export class OrderListCustomerDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  companyName!: string;
}

export class OrderListBranchDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty()
  code!: string;
}

export class OrderListContractDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  contractNumber!: string;
}

export class OrderListPickerDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  name!: string;
}

export class OrderListItemDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ nullable: true })
  code!: string | null;

  @ApiProperty({ enum: OrderStatusEnum })
  status!: OrderStatusEnum;

  @ApiProperty({ type: OrderListCustomerDto })
  customer!: OrderListCustomerDto;

  @ApiProperty({ type: OrderListBranchDto })
  branch!: OrderListBranchDto;

  @ApiProperty({ type: OrderListContractDto })
  contract!: OrderListContractDto;

  @ApiPropertyOptional({ type: OrderListPickerDto, nullable: true })
  picker!: OrderListPickerDto | null;

  @ApiProperty({ type: String, format: 'date-time' })
  endDate!: Date;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  completedAt!: Date | null;

  @ApiProperty({ enum: PaymentTypeEnum })
  paymentType!: PaymentTypeEnum;

  @ApiProperty({ enum: PaymentStatusEnum })
  paymentStatus!: PaymentStatusEnum;

  @ApiProperty({ enum: DeliveryTypeEnum })
  deliveryType!: DeliveryTypeEnum;

  @ApiProperty({ nullable: true })
  notes!: string | null;

  @ApiProperty({ type: String, format: 'date-time' })
  createdAt!: Date;

  @ApiProperty({ type: String, format: 'date-time' })
  updatedAt!: Date;

  @ApiProperty({ description: 'numeric(18,2) as string' })
  totalAmount!: string;

  @ApiProperty({
    description: 'Count of items currently in BACKORDERED status',
  })
  backorderedItemsCount!: number;

  @ApiProperty({
    description: 'Count of carts currently attached to this order',
  })
  cartsCount!: number;
}
