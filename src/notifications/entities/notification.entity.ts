import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  OneToMany,
  PrimaryGeneratedColumn,
} from 'typeorm';

import { NotificationEntityTypeEnum } from '@common/enums';

import { NotificationRecipient } from './notification-recipient.entity';

@Entity('notifications')
@Index('IDX_notifications_entity', ['entityType', 'entityId'])
export class Notification {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 100 })
  type!: string;

  @Column({ type: 'enum', enum: NotificationEntityTypeEnum })
  entityType!: NotificationEntityTypeEnum;

  @Column({ type: 'uuid' })
  entityId!: string;

  @Column({ type: 'varchar', length: 255 })
  title!: string;

  @Column({ type: 'text' })
  body!: string;

  @Column({ type: 'jsonb', nullable: true })
  data!: Record<string, unknown> | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  @OneToMany(() => NotificationRecipient, (recipient) => recipient.notification)
  recipients!: NotificationRecipient[];
}
