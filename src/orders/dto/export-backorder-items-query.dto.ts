import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  MinLength,
} from 'class-validator';

import { LanguageEnum } from '@common/enums';

export class ExportBackorderItemsQueryDto {
  @ApiProperty({
    enum: LanguageEnum,
    description: 'Language used for the product name (Nomi) column in the file',
  })
  @IsEnum(LanguageEnum)
  lang!: LanguageEnum;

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
