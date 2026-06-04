import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { User } from '../users/entities';

import { BranchesController } from './branches.controller';
import { BranchesService } from './branches.service';
import { Branch, UserBranch } from './entities';

@Module({
  imports: [TypeOrmModule.forFeature([Branch, UserBranch, User])],
  controllers: [BranchesController],
  providers: [BranchesService],
  exports: [BranchesService],
})
export class BranchesModule {}
