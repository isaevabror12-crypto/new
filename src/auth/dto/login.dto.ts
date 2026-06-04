import {
  Matches,
  IsString,
  MaxLength,
  MinLength,
  IsNotEmpty,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

import { USERNAME_REGEX } from '@common/constants';

export class LoginDto {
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
}
