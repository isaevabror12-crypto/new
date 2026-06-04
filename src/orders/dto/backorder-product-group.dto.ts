import { ApiProperty } from '@nestjs/swagger';

import { MultiLanguage } from '@common/dto';
import { OrderStatusEnum } from '@common/enums';

export class BackorderProductDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({
    example: { uz: 'Sut', ru: 'Молоко' },
  })
  name!: MultiLanguage;

  @ApiProperty()
  sku!: string;

  @ApiProperty()
  unit!: string;

  @ApiProperty({ nullable: true })
  brand!: string | null;

  @ApiProperty({ nullable: true })
  barcode!: string | null;
}

export class BackorderBranchRefDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty()
  code!: string;
}

export class BackorderCustomerRefDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  companyName!: string;
}

export class BackorderOrderRefDto {
  @ApiProperty({ format: 'uuid' })
  itemId!: string;

  @ApiProperty({ format: 'uuid' })
  orderId!: string;

  @ApiProperty({ nullable: true })
  orderCode!: string | null;

  @ApiProperty({ enum: OrderStatusEnum })
  orderStatus!: OrderStatusEnum;

  @ApiProperty({ type: String, format: 'date-time' })
  endDate!: Date;

  @ApiProperty({ type: BackorderBranchRefDto })
  branch!: BackorderBranchRefDto;

  @ApiProperty({ type: BackorderCustomerRefDto })
  customer!: BackorderCustomerRefDto;

  @ApiProperty({ description: 'numeric(18,3) as string' })
  quantity!: string;

  @ApiProperty({ description: 'numeric(18,3) as string' })
  backorderedQuantity!: string;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  etaAt!: Date | null;
}

export class BackorderProductGroupDto {
  @ApiProperty({ type: BackorderProductDto })
  product!: BackorderProductDto;

  @ApiProperty({
    description: 'Sum of backorderedQuantity across all returned order refs.',
  })
  totalBackorderedQuantity!: number;

  @ApiProperty({ type: BackorderOrderRefDto, isArray: true })
  orders!: BackorderOrderRefDto[];
}
