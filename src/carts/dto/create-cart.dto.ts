import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';

export class CreateCartDto {
  @ApiProperty({ format: 'uuid', description: 'Owner branch' })
  @IsUUID()
  branchId!: string;

  @ApiProperty({
    example: '1',
    description:
      'Cart label, unique per branch. Freeform — any non-empty string up to 50 characters.',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  cartNumber!: string;

  @ApiPropertyOptional({ example: true, default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
