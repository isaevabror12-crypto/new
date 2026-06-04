import { ApiPropertyOptional, OmitType, PartialType } from '@nestjs/swagger';
import {
  ArrayUnique,
  IsArray,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

import { CreateCustomerDto } from './create-customer.dto';

export class UpdateCustomerDto extends PartialType(
  OmitType(CreateCustomerDto, ['contractNumbers'] as const),
) {
  @ApiPropertyOptional({
    type: [String],
    example: ['001', '002'],
    description:
      'Contract numbers to add to this customer. Idempotent — numbers already active on this customer are silent no-ops; numbers that exist as **inactive** rows on this customer are **revived** (`isActive` flips back to true, the original `id` and `createdAt` are preserved so the planned `Invoice.contractId` FK stays stable). Two different customers may hold the same contract number (uniqueness is per-customer). Cannot overlap with `removeContractNumbers`.',
  })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  @IsNotEmpty({ each: true })
  @MaxLength(100, { each: true })
  addContractNumbers?: string[];

  @ApiPropertyOptional({
    type: [String],
    example: ['003'],
    description:
      'Contract numbers to remove from this customer. **Soft delete** — the matching rows are flipped to `isActive = false`, not hard-deleted, so the row keeps its `id` for downstream FKs and history. Idempotent: numbers not currently active on this customer are silently ignored. Cannot overlap with `addContractNumbers`, and cannot empty out the last active contract (400 with `Customer must have at least one active contract`).',
  })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  @IsNotEmpty({ each: true })
  @MaxLength(100, { each: true })
  removeContractNumbers?: string[];
}
