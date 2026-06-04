import { ApiProperty } from '@nestjs/swagger';

import { UserRole } from '@common/enums';

export class PickerWithLoadResponse {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty()
  username!: string;

  @ApiProperty({ enum: UserRole })
  role!: UserRole;

  @ApiProperty()
  isActive!: boolean;

  @ApiProperty({ type: String, format: 'date-time' })
  createdAt!: Date;

  @ApiProperty({ type: String, format: 'date-time' })
  updatedAt!: Date;

  @ApiProperty({
    description:
      'Count of orders currently in IN_COLLECTION status assigned to this picker',
    example: 2,
  })
  activeAssignmentsCount!: number;
}
