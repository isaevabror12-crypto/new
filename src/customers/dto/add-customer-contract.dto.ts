import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class AddCustomerContractDto {
  @ApiProperty({
    example: 'KB-2026-0042',
    description:
      'Contract number to add. Per-customer unique: a different customer may already hold this number, but this customer may not already have it as an **active** row (409 if so). Inactive rows on this customer are revived in place — the original `id`/`createdAt` are preserved.',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  contractNumber!: string;
}
