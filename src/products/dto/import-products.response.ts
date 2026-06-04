import { ApiProperty } from '@nestjs/swagger';

export class ImportProductsResponse {
  @ApiProperty({ example: 12 })
  createdCount!: number;

  @ApiProperty({ example: 48 })
  updatedCount!: number;

  @ApiProperty({
    example: 7,
    description: 'Rows skipped because SKU or price was missing / unparseable.',
  })
  skippedCount!: number;

  @ApiProperty({
    type: [Number],
    description: 'Row numbers (1-indexed) of skipped entries.',
    example: [14, 15, 23],
  })
  skippedRows!: number[];
}
