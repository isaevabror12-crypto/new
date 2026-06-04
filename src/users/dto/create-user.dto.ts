import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { USERNAME_REGEX } from '@common/constants';
import { UserRole } from '@common/enums';

export class CreateUserDto {
  @ApiProperty({ example: 'Inventory Admin' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name!: string;

  @ApiProperty({ example: 'admin' })
  @IsString()
  @Matches(USERNAME_REGEX, {
    message: 'username must be 3-32 chars, letters/digits/underscore only',
  })
  username!: string;

  @ApiProperty({ example: 'StrongPassword123' })
  @IsString()
  @IsNotEmpty()
  @MinLength(8)
  @MaxLength(255)
  password!: string;

  @ApiPropertyOptional({
    enum: UserRole,
    example: UserRole.BASIC,
    default: UserRole.BASIC,
  })
  @IsOptional()
  @IsEnum(UserRole)
  role?: UserRole;

  @ApiPropertyOptional({ example: true, default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({
    type: [String],
    format: 'uuid',
    description:
      'Optional list of branch ids to assign the new user to. Branches must exist and be active. Empty array or omitted = no branches.',
  })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  branchIds?: string[];
}
