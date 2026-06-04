import { ApiProperty } from '@nestjs/swagger';
import { IsEnum } from 'class-validator';

import { LanguageEnum } from '@common/enums';

export class ImportProductsDto {
  @ApiProperty({
    enum: LanguageEnum,
    description:
      'Language of the product names in the uploaded file. ' +
      'Determines which side of the bilingual jsonb name (name.uz / name.ru) the imported text is written to.',
  })
  @IsEnum(LanguageEnum)
  lang!: LanguageEnum;
}
