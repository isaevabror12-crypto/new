import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';

import { Branch } from '../../branches/entities';
import { Order } from '../../orders/entities';

@Entity('carts')
@Unique('UQ_carts_branch_cartNumber', ['branchId', 'cartNumber'])
@Index('IDX_carts_branch_order', ['branchId', 'orderId'])
export class Cart {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  branchId!: string;

  @ManyToOne(() => Branch, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'branchId' })
  branch!: Branch;

  @Column({ type: 'varchar', length: 50 })
  cartNumber!: string;

  @Column({ type: 'uuid', nullable: true })
  orderId!: string | null;

  @ManyToOne(() => Order, (order) => order.carts, {
    onDelete: 'SET NULL',
    nullable: true,
  })
  @JoinColumn({ name: 'orderId' })
  order!: Order | null;

  @Column({ type: 'boolean', default: true })
  isActive!: boolean;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt!: Date;
}
