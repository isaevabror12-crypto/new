import { ApiProperty } from '@nestjs/swagger';
import { IsNumberString, IsUUID } from 'class-validator';

export class BackorderedItemDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  itemId!: string;

  @ApiProperty({
    example: '4.000',
    description:
      "Amount of this line that is backordered from the main warehouse. Must be > 0 and ≤ the line's `quantity`. Stored as numeric(18,3).",
  })
  @IsNumberString({ no_symbols: false })
  backorderedQuantity!: string;
}
