import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';

import { User } from '../../users/entities';

import { AuditActionEnum } from '@common/enums';
import { AuditEntityTypeEnum } from '@common/enums';

@Entity('audit_logs')
@Index('idx_audit_entity_timeline', ['entityType', 'entityId', 'createdAt'])
export class AuditLog {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid', nullable: true })
  actorUserId!: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'actorUserId' })
  actor!: User | null;

  @Column({ type: 'enum', enum: AuditEntityTypeEnum })
  entityType!: AuditEntityTypeEnum;

  @Column({ type: 'uuid' })
  entityId!: string;

  @Column({ type: 'enum', enum: AuditActionEnum })
  action!: AuditActionEnum;

  @Column({ type: 'varchar', length: 50, nullable: true })
  fromState!: string | null;

  @Column({ type: 'varchar', length: 50, nullable: true })
  toState!: string | null;

  @Column({ type: 'jsonb', nullable: true })
  diff!: Record<string, unknown> | null;

  @Column({ type: 'text', nullable: true })
  notes!: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;
}
