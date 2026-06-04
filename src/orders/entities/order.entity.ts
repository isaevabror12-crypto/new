import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { ApiHideProperty } from '@nestjs/swagger';

import { Branch } from '../../branches/entities';
import { Cart } from '../../carts/entities';
import { Customer, CustomerContract } from '../../customers/entities';
import { User } from '../../users/entities';

import { OrderItem } from './order-item.entity';
import { DeliveryTypeEnum } from '@common/enums';
import { OrderStatusEnum } from '@common/enums';
import { PaymentStatusEnum } from '@common/enums';
import { PaymentTypeEnum } from '@common/enums';

@Entity('orders')
export class Order {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index({ unique: true, where: '"code" IS NOT NULL' })
  @Column({ type: 'varchar', length: 50, nullable: true })
  code!: string | null;

  @Column({
    type: 'enum',
    enum: OrderStatusEnum,
    default: OrderStatusEnum.DRAFT,
  })
  status!: OrderStatusEnum;

  @Column({ type: 'uuid' })
  customerId!: string;

  @ManyToOne(() => Customer, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'customerId' })
  customer!: Customer;

  @Index()
  @Column({ type: 'uuid' })
  contractId!: string;

  @ManyToOne(() => CustomerContract, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'contractId' })
  contract!: CustomerContract;

  @Column({ type: 'uuid' })
  branchId!: string;

  @ManyToOne(() => Branch, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'branchId' })
  branch!: Branch;

  @Column({ type: 'uuid' })
  salesManagerId!: string;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'salesManagerId' })
  salesManager!: User;

  @Index()
  @Column({ type: 'uuid', nullable: true })
  pickerId!: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'pickerId' })
  picker!: User | null;

  @Column({ type: 'timestamptz' })
  endDate!: Date;

  @Index()
  @Column({ type: 'timestamptz', nullable: true })
  completedAt!: Date | null;

  @Column({ type: 'enum', enum: PaymentTypeEnum })
  paymentType!: PaymentTypeEnum;

  @Column({
    type: 'enum',
    enum: PaymentStatusEnum,
    default: PaymentStatusEnum.UNPAID,
  })
  paymentStatus!: PaymentStatusEnum;

  @Column({
    type: 'enum',
    enum: DeliveryTypeEnum,
    default: DeliveryTypeEnum.DELIVERY,
  })
  deliveryType!: DeliveryTypeEnum;

  @Column({ type: 'numeric', precision: 18, scale: 2, default: 0 })
  totalAmount!: string;

  @Column({ type: 'text', nullable: true })
  notes!: string | null;

  @ApiHideProperty()
  @OneToMany(() => OrderItem, (item) => item.order, { cascade: ['insert'] })
  items!: OrderItem[];

  @ApiHideProperty()
  @OneToMany(() => Cart, (cart) => cart.order)
  carts!: Cart[];

  @Index()
  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt!: Date;
}
