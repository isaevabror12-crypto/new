import { ApiProperty } from '@nestjs/swagger';
import { IsDateString } from 'class-validator';

import { IsNotInPast } from '@common/validators';

export class UpdateOrderDetailsDto {
  @ApiProperty({
    example: '2026-05-01T12:00:00.000Z',
    description: 'New required-by date. Must not be in the past.',
  })
  @IsDateString()
  @IsNotInPast()
  endDate!: string;
}
