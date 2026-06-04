import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { ApiHideProperty } from '@nestjs/swagger';

import { PaymentTermsEnum } from '@common/enums';

import { CustomerContract } from './customer-contract.entity';

@Entity('customers')
export class Customer {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 255 })
  companyName!: string;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 50 })
  tin!: string;

  @Index({ unique: true, where: '"sapId" IS NOT NULL' })
  @Column({ type: 'varchar', length: 50, nullable: true })
  sapId!: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  contactPerson!: string | null;

  @Column({ type: 'varchar', length: 32 })
  phone!: string;

  @Column({
    type: 'enum',
    enum: PaymentTermsEnum,
    default: PaymentTermsEnum.BANK_PREPAYMENT,
  })
  paymentTerms!: PaymentTermsEnum;

  @Column({ type: 'numeric', precision: 5, scale: 2, default: 0 })
  discountPercent!: string;

  @ApiHideProperty()
  @OneToMany(() => CustomerContract, (contract) => contract.customer)
  contracts!: CustomerContract[];

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt!: Date;
}
