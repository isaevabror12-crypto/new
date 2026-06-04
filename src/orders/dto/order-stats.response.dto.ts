import { ApiProperty } from '@nestjs/swagger';

export class AverageSecondsPerStatusDto {
  @ApiProperty({ nullable: true, type: Number })
  DRAFT!: number | null;

  @ApiProperty({ nullable: true, type: Number })
  CONFIRMED!: number | null;

  @ApiProperty({ nullable: true, type: Number })
  IN_COLLECTION!: number | null;

  @ApiProperty({ nullable: true, type: Number })
  PARTIAL!: number | null;

  @ApiProperty({ nullable: true, type: Number })
  READY!: number | null;
}

export class StatsTotalsResponseDto {
  @ApiProperty({
    description: 'Orders created in range, excluding DRAFT/CANCELLED.',
  })
  totalOrders!: number;

  @ApiProperty({
    description:
      'Average totalAmount in UZS over in-scope orders with paymentStatus=paid. 0 if none.',
  })
  averagePaidOrderAmount!: number;

  @ApiProperty({
    description:
      'Average count of active line items across in-scope orders with paymentStatus=paid. 0 if none.',
  })
  averageItemsPerPaidOrder!: number;

  @ApiProperty({
    nullable: true,
    type: Number,
    description:
      'Average seconds from createdAt to completedAt for in-scope COMPLETED orders. null if none.',
  })
  averageCompletionSeconds!: number | null;

  @ApiProperty({ nullable: true, type: String })
  from!: string | null;

  @ApiProperty({ nullable: true, type: String })
  to!: string | null;
}

export class StatsPerStatusDurationsResponseDto {
  @ApiProperty({ type: AverageSecondsPerStatusDto })
  averageSecondsPerStatus!: AverageSecondsPerStatusDto;

  @ApiProperty({ nullable: true, type: String })
  from!: string | null;

  @ApiProperty({ nullable: true, type: String })
  to!: string | null;
}

export class StatsLateResponseDto {
  @ApiProperty({
    description:
      'Count of in-scope COMPLETED orders where completedAt > endDate. Numerator of the late ratio.',
  })
  completedLateCount!: number;

  @ApiProperty({
    description:
      'Count of in-scope COMPLETED orders (createdAt within range). Denominator of the late ratio.',
  })
  completedTotalCount!: number;

  @ApiProperty({
    description:
      'Live snapshot: count of orders with status NOT IN (completed,cancelled) where endDate < now(). Ignores from/to.',
  })
  currentlyOverdueCount!: number;

  @ApiProperty({
    description:
      'Live snapshot: count of orders with status NOT IN (completed,cancelled). Denominator of the live overdue ratio. Ignores from/to.',
  })
  currentlyActiveCount!: number;

  @ApiProperty({ nullable: true, type: String })
  from!: string | null;

  @ApiProperty({ nullable: true, type: String })
  to!: string | null;
}
