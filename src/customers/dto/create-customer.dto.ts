import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsEnum,
  IsNotEmpty,
  IsNumberString,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

import { PaymentTermsEnum } from '@common/enums';

export class CreateCustomerDto {
  @ApiProperty({ example: 'Korzinka Wholesale LLC' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  companyName!: string;

  @ApiProperty({
    example: '301234567',
    description: 'Tax identification number (INN)',
  })
  @IsString()
  @MinLength(5)
  @MaxLength(50)
  tin!: string;

  @ApiProperty({
    type: [String],
    example: ['KB-2026-0001', 'KB-2026-0002'],
    description:
      'Contract numbers (договоры). At least one is required. Each value is globally unique across all customers; duplicates within the array are rejected.',
  })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayUnique()
  @IsString({ each: true })
  @IsNotEmpty({ each: true })
  @MaxLength(100, { each: true })
  contractNumbers!: string[];

  @ApiPropertyOptional({
    example: '0000123456',
    description:
      'SAP customer code — unique when set; nullable for customers not yet onboarded in SAP',
  })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  sapId?: string;

  @ApiPropertyOptional({
    example: 'Akmal Karimov',
    description: 'Primary contact person at the customer organization',
  })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  contactPerson?: string;

  @ApiProperty({ example: '+998901234567' })
  @IsString()
  @Matches(/^\+?[0-9]{7,20}$/, {
    message: 'phone must be 7-20 digits, optionally prefixed with +',
  })
  phone!: string;

  @ApiProperty({
    enum: PaymentTermsEnum,
    example: PaymentTermsEnum.BANK_PREPAYMENT,
  })
  @IsEnum(PaymentTermsEnum)
  paymentTerms!: PaymentTermsEnum;

  @ApiPropertyOptional({
    example: '5.50',
    description:
      'Discount percent (0–100). Stored as numeric(5,2) — up to 2 fractional digits (e.g. "5.50" = 5.5%).',
    default: '0',
  })
  @IsOptional()
  @IsNumberString({ no_symbols: false })
  discountPercent?: string;
}
