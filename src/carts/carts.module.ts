import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { Branch } from '../branches/entities';

import { CartsController } from './carts.controller';
import { CartsService } from './carts.service';
import { Cart } from './entities';
import { CartLookupService } from './internal';

@Module({
  imports: [TypeOrmModule.forFeature([Cart, Branch])],
  controllers: [CartsController],
  providers: [CartsService, CartLookupService],
  exports: [CartsService, CartLookupService],
})
export class CartsModule {}
