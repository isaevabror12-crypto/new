import { ApiProperty } from '@nestjs/swagger';

export class MarkAllReadResponseDto {
  @ApiProperty({
    description: 'Number of recipient rows whose readAt was just set.',
  })
  updated!: number;
}
