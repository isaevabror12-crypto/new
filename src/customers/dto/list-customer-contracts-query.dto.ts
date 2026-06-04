import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsOptional } from 'class-validator';

import { TransformBoolean } from '@common/utils';

export class ListCustomerContractsQueryDto {
  @ApiPropertyOptional({ type: Boolean })
  @IsOptional()
  @TransformBoolean()
  @IsBoolean()
  isActive?: boolean;
}
