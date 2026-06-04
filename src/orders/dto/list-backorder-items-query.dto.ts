import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, IsUUID, MinLength } from 'class-validator';

import { PaginationQueryDto } from '@common/dto';

export class ListBackorderItemsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Limit the backorder queue to one branch.',
  })
  @IsOptional()
  @IsUUID()
  branchId?: string;

  @ApiPropertyOptional({
    description:
      'Case-insensitive substring search over product SKU and Uzbek/Russian product names.',
    example: '162000001-00100',
  })
  @IsOptional()
  @IsString()
  @MinLength(1)
  search?: string;
}
