import { ApiPropertyOptional, OmitType, PartialType } from '@nestjs/swagger';
import { ArrayUnique, IsArray, IsOptional, IsUUID } from 'class-validator';
import { CreateUserDto } from './create-user.dto';

export class UpdateUserDto extends PartialType(
  OmitType(CreateUserDto, ['branchIds'] as const),
) {
  @ApiPropertyOptional({
    type: [String],
    format: 'uuid',
    description:
      'Branch ids to assign to the user. Idempotent: ids already assigned are silently skipped (existing assignedAt/assignedBy preserved). Branches must exist and be active. Must not overlap with removeBranchIds.',
  })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  addBranchIds?: string[];

  @ApiPropertyOptional({
    type: [String],
    format: 'uuid',
    description:
      'Branch ids to unassign from the user. Idempotent: ids not currently assigned are silently ignored. Inactive branches can be unassigned. Must not overlap with addBranchIds.',
  })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  removeBranchIds?: string[];
}
