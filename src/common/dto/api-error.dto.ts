import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class ApiErrorDto {
  @ApiProperty({ example: 400 })
  statusCode!: number;

  @ApiProperty({
    example: 'Validation failed',
    description:
      'Human-readable message, or an array of per-field validation errors',
  })
  message!: string | string[];

  @ApiPropertyOptional({ example: 'Bad Request' })
  error?: string;

  @ApiPropertyOptional({ example: '2026-04-22T10:15:30.000Z' })
  timestamp?: string;

  @ApiPropertyOptional({ example: '/branches/abc' })
  path?: string;
}
