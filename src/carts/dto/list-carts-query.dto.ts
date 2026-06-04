import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsIn, IsOptional, IsString, IsUUID } from 'class-validator';

import { PaginationQueryDto } from '../../common/dto';
import { TransformBoolean } from '@common/utils';

export type CartAvailabilityFilter = 'available' | 'in_use';

export class ListCartsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  branchId?: string;

  @ApiPropertyOptional({ type: Boolean })
  @IsOptional()
  @TransformBoolean()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({
    enum: ['available', 'in_use'],
    description:
      "Derived from orderId: 'available' = orderId IS NULL, 'in_use' = orderId IS NOT NULL. Combine with isActive=true to find rentable carts.",
  })
  @IsOptional()
  @IsIn(['available', 'in_use'])
  availability?: CartAvailabilityFilter;

  @ApiPropertyOptional({ description: 'Case-insensitive ILIKE on cartNumber' })
  @IsOptional()
  @IsString()
  search?: string;
}
