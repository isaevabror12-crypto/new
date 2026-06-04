import { ApiProperty } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';

export class AttachCartDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  cartId!: string;
}
