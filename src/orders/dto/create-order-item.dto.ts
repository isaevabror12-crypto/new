import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNumberString, IsOptional, IsUUID } from 'class-validator';

export class CreateOrderItemDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  productId!: string;

  @ApiProperty({
    example: '10.000',
    description:
      'Quantity as a decimal string. Stored as numeric(18,3) — up to 3 fractional digits (supports fractional units like 1.5 kg).',
  })
  @IsNumberString({ no_symbols: false })
  quantity!: string;

  @ApiPropertyOptional({
    example: '25000',
    description:
      'Override base price (UZS) at creation time. Stored as numeric(18,0) — whole UZS only; fractional input is rounded by Postgres. Defaults to 0 when omitted.',
  })
  @IsOptional()
  @IsNumberString({ no_symbols: false })
  originalPrice?: string;
}
