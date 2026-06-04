import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsOptional } from 'class-validator';

import { PaginationQueryDto } from '../../common/dto';
import { TransformBoolean } from '@common/utils';

export class ListBranchesQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ type: Boolean })
  @IsOptional()
  @TransformBoolean()
  @IsBoolean()
  isActive?: boolean;
}
