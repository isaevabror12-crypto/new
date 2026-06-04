import { ApiProperty } from '@nestjs/swagger';

export class ChurnedCustomerDto {
  @ApiProperty({ format: 'uuid' })
  customerId!: string;

  @ApiProperty()
  companyName!: string;

  @ApiProperty()
  tin!: string;

  @ApiProperty({
    nullable: true,
    type: String,
    format: 'date-time',
    description:
      "Timestamp of the customer's most recent non-cancelled order. null only when the customer has no historical orders, which cannot occur here (they appeared in last month's set).",
  })
  lastOrderAt!: string | null;

  @ApiProperty({
    description:
      'Number of non-cancelled orders the customer placed last calendar month (Asia/Tashkent).',
  })
  lastMonthOrderCount!: number;
}

export class AvgCheckDeclineDto {
  @ApiProperty({ format: 'uuid' })
  customerId!: string;

  @ApiProperty()
  companyName!: string;

  @ApiProperty()
  tin!: string;

  @ApiProperty({
    description:
      "Average `totalAmount` over the customer's non-cancelled orders last calendar month.",
  })
  lastMonthAvgCheck!: number;

  @ApiProperty({
    description:
      "Average `totalAmount` over the customer's non-cancelled orders this calendar month so far.",
  })
  thisMonthAvgCheck!: number;

  @ApiProperty({
    description:
      'thisMonthAvgCheck - lastMonthAvgCheck. Always negative for rows surfaced by this endpoint.',
  })
  delta!: number;

  @ApiProperty({
    description:
      'Percent change vs last month: 100 * delta / lastMonthAvgCheck. Negative.',
  })
  deltaPct!: number;
}

export class EngagementRankingDto {
  @ApiProperty({ format: 'uuid' })
  customerId!: string;

  @ApiProperty()
  companyName!: string;

  @ApiProperty()
  tin!: string;

  @ApiProperty({
    nullable: true,
    type: Number,
    description:
      'Average days between consecutive orders within the scoped window. null when the customer has only one in-scope order. Lower = more frequent.',
  })
  averageDaysBetweenOrders!: number | null;

  @ApiProperty({
    description: 'Count of in-scope non-cancelled orders for this customer.',
  })
  orderCount!: number;

  @ApiProperty({
    description:
      'Per-order average of DISTINCT product categories purchased (active items, category IS NOT NULL). 0 when no item has a category set.',
  })
  avgCategoriesPerOrder!: number;
}
