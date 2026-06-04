import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsNotEmpty,
  IsNumberString,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class CreateBranchDto {
  @ApiProperty({ example: 'Tashkent Chilonzor' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name!: string;

  @ApiProperty({
    example: 'K053',
    description:
      'Short branch identifier. Freeform — any non-empty string up to 20 characters.',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  code!: string;

  @ApiPropertyOptional({ example: 'Chilonzor-9, Tashkent', nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  address?: string | null;

  @ApiPropertyOptional({ example: 'Tashkent', nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  region?: string | null;

  @ApiPropertyOptional({
    example: '500000',
    description:
      'Minimum order total (UZS) for free delivery. Stored as numeric(18,0) — whole UZS only; fractional input is rounded by Postgres.',
  })
  @IsOptional()
  @IsNumberString({ no_symbols: false })
  deliveryThreshold?: string;

  @ApiPropertyOptional({ example: true, default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({
    example: false,
    default: false,
    description:
      'Mark this branch as the default. At most one branch is default at a time — promoting this one automatically demotes the previous default.',
  })
  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;
}
