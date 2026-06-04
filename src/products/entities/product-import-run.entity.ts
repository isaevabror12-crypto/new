import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';

import { LanguageEnum } from '@common/enums';

import { User } from '../../users/entities';

@Entity('product_import_runs')
@Index('IDX_product_import_runs_createdAt', ['createdAt'])
export class ProductImportRun {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid', nullable: true })
  actorUserId!: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'actorUserId' })
  actor!: User | null;

  @Column({ type: 'enum', enum: LanguageEnum })
  lang!: LanguageEnum;

  @Column({ type: 'int' })
  createdCount!: number;

  @Column({ type: 'int' })
  updatedCount!: number;

  @Column({ type: 'int' })
  skippedCount!: number;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;
}
