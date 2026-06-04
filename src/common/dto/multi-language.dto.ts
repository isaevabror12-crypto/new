import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MinLength } from 'class-validator';

export class MultiLanguage {
  @ApiProperty({ example: 'Suv gazsiz Hydrolife Eco p/b 1l' })
  @IsString()
  @IsNotEmpty()
  @MinLength(2)
  uz!: string;

  @ApiProperty({ example: 'Вода без газа Hydrolife Eco п/б 1л' })
  @IsString()
  @IsNotEmpty()
  @MinLength(2)
  ru!: string;
}
