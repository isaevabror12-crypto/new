import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsOptional, IsString, MinLength } from 'class-validator';

import { PaginationQueryDto } from '@common/dto';
import { TransformBoolean } from '@common/utils';

export class ListProductsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    description:
      'Search text matched against Uzbek + Russian names. ' +
      'Tokenized on whitespace (≥2 chars/token). Each token is routed by shape: ' +
      'SKU-shaped tokens (alphanumeric + dash, ≥1 digit) match the SKU column, ' +
      'barcode column, or a literal substring of the name; all other tokens match ' +
      'the name via ILIKE or pg_trgm strict_word_similarity > 0.4 (word-bounded), ' +
      'with Cyrillic ↔ Latin transliteration variants tried. Routing prevents ' +
      'numeric tokens from fuzzy-matching numeric words inside names. Ranked by ' +
      'sum of best per-token name similarity; SKU/barcode-only queries fall back ' +
      'to SKU ascending.',
    example: 'сыр пружанский',
  })
  @IsOptional()
  @IsString()
  @MinLength(2)
  search?: string;

  @ApiPropertyOptional({ type: Boolean })
  @IsOptional()
  @TransformBoolean()
  @IsBoolean()
  isActive?: boolean;
}
