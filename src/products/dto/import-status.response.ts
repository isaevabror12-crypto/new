import { ApiProperty } from '@nestjs/swagger';

import { LanguageEnum } from '@common/enums';

export class ImportRunDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({
    type: String,
    format: 'uuid',
    nullable: true,
    description:
      'User who uploaded the file; null if their account was deleted.',
  })
  actorUserId!: string | null;

  @ApiProperty({ enum: LanguageEnum, example: LanguageEnum.UZ })
  lang!: LanguageEnum;

  @ApiProperty({ example: 12 })
  createdCount!: number;

  @ApiProperty({ example: 48 })
  updatedCount!: number;

  @ApiProperty({ example: 7 })
  skippedCount!: number;

  @ApiProperty({ type: String, format: 'date-time' })
  createdAt!: string;
}

export class ImportStatusResponseDto {
  @ApiProperty({
    example: true,
    description:
      "True when the most recent run's createdAt falls within today's Asia/Tashkent calendar day. False when no run exists or the latest run is older.",
  })
  importedToday!: boolean;

  @ApiProperty({
    type: String,
    format: 'date-time',
    nullable: true,
    description:
      'createdAt of the most recent run, or null if no run has ever been recorded.',
  })
  lastImportedAt!: string | null;

  @ApiProperty({ type: ImportRunDto, nullable: true })
  lastRun!: ImportRunDto | null;
}
