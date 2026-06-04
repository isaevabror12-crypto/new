import {
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
} from 'typeorm';

import { User } from '../../users/entities';
import { Branch } from './branch.entity';

@Entity('user_branches')
export class UserBranch {
  @PrimaryColumn({ type: 'uuid' })
  userId!: string;

  @PrimaryColumn({ type: 'uuid' })
  branchId!: string;

  @ManyToOne(() => User, (user) => user.branchAssignments, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'userId' })
  user!: User;

  @ManyToOne(() => Branch, (branch) => branch.userAssignments, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'branchId' })
  branch!: Branch;

  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
  assignedBy!: User;

  @CreateDateColumn({ type: 'timestamptz' })
  assignedAt!: Date;
}
