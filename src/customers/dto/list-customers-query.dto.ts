import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';

import { PaginationQueryDto } from '../../common/dto';

export class ListCustomersQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    description:
      'Case-insensitive ILIKE match against `companyName`, `tin` (INN), or `sapId`',
  })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  search?: string;
}
