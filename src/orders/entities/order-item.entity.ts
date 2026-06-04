import {
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

import { Product } from '../../products/entities';

import { Order } from './order.entity';
import { OrderItemStatusEnum } from '@common/enums';

@Entity('order_items')
@Index('IDX_order_items_active_order_product', ['orderId', 'productId'], {
  where: '"deletedAt" IS NULL',
})
export class OrderItem {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  orderId!: string;

  @ManyToOne(() => Order, (order) => order.items, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'orderId' })
  order!: Order;

  @Column({ type: 'uuid' })
  productId!: string;

  @ManyToOne(() => Product, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'productId' })
  product!: Product;

  @Column({ type: 'numeric', precision: 18, scale: 3 })
  quantity!: string;

  @Column({ type: 'numeric', precision: 18, scale: 3, default: 0 })
  backorderedQuantity!: string;

  @Column({ type: 'numeric', precision: 18, scale: 0 })
  originalPrice!: string;

  @Column({ type: 'numeric', precision: 18, scale: 2 })
  discountedPrice!: string;

  @Column({
    type: 'enum',
    enum: OrderItemStatusEnum,
    default: OrderItemStatusEnum.AVAILABLE,
  })
  status!: OrderItemStatusEnum;

  @Column({ type: 'timestamptz', nullable: true })
  etaAt!: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt!: Date;

  @DeleteDateColumn({ type: 'timestamptz', nullable: true })
  deletedAt!: Date | null;
}
