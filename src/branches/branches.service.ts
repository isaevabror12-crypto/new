import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Not, Repository } from 'typeorm';

import { PaginatedResponse } from '@common/interfaces';
import { buildPaginatedResponse } from '@common/utils';
import { User } from '../users/entities';

import { CreateBranchDto, ListBranchesQueryDto, UpdateBranchDto } from './dto';
import { Branch, UserBranch } from './entities';

@Injectable()
export class BranchesService {
  constructor(
    @InjectDataSource()
    private readonly dataSource: DataSource,
    @InjectRepository(Branch)
    private readonly branchesRepository: Repository<Branch>,
    @InjectRepository(UserBranch)
    private readonly userBranchesRepository: Repository<UserBranch>,
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
  ) {}

  async create(createBranchDto: CreateBranchDto): Promise<Branch> {
    await this.ensureCodeAvailable(createBranchDto.code);

    return this.dataSource.transaction(async (em) => {
      if (createBranchDto.isDefault === true) {
        await this.clearDefaultFlag(em);
      }
      const branch = em.getRepository(Branch).create({
        name: createBranchDto.name,
        code: createBranchDto.code,
        address: createBranchDto.address ?? null,
        region: createBranchDto.region ?? null,
        deliveryThreshold: createBranchDto.deliveryThreshold ?? '500000',
        isActive: createBranchDto.isActive ?? true,
        isDefault: createBranchDto.isDefault ?? false,
      });
      return em.getRepository(Branch).save(branch);
    });
  }

  async findAll(
    query: ListBranchesQueryDto,
  ): Promise<PaginatedResponse<Branch>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const qb = this.branchesRepository
      .createQueryBuilder('branch')
      .orderBy('branch.isDefault', 'DESC')
      .addOrderBy('branch.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    if (query.isActive !== undefined) {
      qb.andWhere('branch.isActive = :isActive', { isActive: query.isActive });
    }

    const [data, total] = await qb.getManyAndCount();

    return buildPaginatedResponse(data, total, { page, limit });
  }

  async findOne(id: string): Promise<Branch> {
    const branch = await this.branchesRepository.findOne({
      where: { id },
      relations: { userAssignments: { user: true } },
    });

    if (!branch) {
      throw new NotFoundException(`Branch ${id} was not found`);
    }

    return branch;
  }

  async update(id: string, updateBranchDto: UpdateBranchDto): Promise<Branch> {
    const branch = await this.branchesRepository.findOneBy({ id });

    if (!branch) {
      throw new NotFoundException(`Branch ${id} was not found`);
    }

    if (updateBranchDto.code && updateBranchDto.code !== branch.code) {
      await this.ensureCodeAvailable(updateBranchDto.code);
      branch.code = updateBranchDto.code;
    }

    if (updateBranchDto.name !== undefined) branch.name = updateBranchDto.name;
    if (updateBranchDto.address !== undefined)
      branch.address = updateBranchDto.address ?? null;
    if (updateBranchDto.region !== undefined)
      branch.region = updateBranchDto.region ?? null;
    if (updateBranchDto.deliveryThreshold !== undefined)
      branch.deliveryThreshold = updateBranchDto.deliveryThreshold;
    if (updateBranchDto.isActive !== undefined) {
      if (updateBranchDto.isActive === false && branch.isDefault) {
        throw new BadRequestException(
          'The default branch cannot be deactivated. Promote another branch as default first.',
        );
      }
      branch.isActive = updateBranchDto.isActive;
    }

    if (updateBranchDto.isDefault === false && branch.isDefault) {
      throw new BadRequestException(
        'The default branch cannot be demoted directly. Promote another branch as default instead.',
      );
    }

    return this.dataSource.transaction(async (em) => {
      if (updateBranchDto.isDefault === true && !branch.isDefault) {
        await this.clearDefaultFlag(em, branch.id);
      }
      if (updateBranchDto.isDefault !== undefined) {
        branch.isDefault = updateBranchDto.isDefault;
      }
      return em.getRepository(Branch).save(branch);
    });
  }

  private async clearDefaultFlag(
    em: EntityManager,
    exceptId?: string,
  ): Promise<void> {
    const repo = em.getRepository(Branch);
    const where = exceptId
      ? { isDefault: true, id: Not(exceptId) }
      : { isDefault: true };
    await repo.update(where, { isDefault: false });
  }

  async remove(id: string): Promise<Branch> {
    const branch = await this.branchesRepository.findOneBy({ id });

    if (!branch) {
      throw new NotFoundException(`Branch ${id} was not found`);
    }

    if (branch.isDefault) {
      throw new BadRequestException(
        'The default branch cannot be deleted. Promote another branch as default first.',
      );
    }

    branch.isActive = false;
    return this.branchesRepository.save(branch);
  }

  async assignUser(
    branchId: string,
    userId: string,
    assignedByUserId: string,
  ): Promise<UserBranch> {
    const branch = await this.branchesRepository.findOneBy({ id: branchId });
    if (!branch) {
      throw new NotFoundException(`Branch ${branchId} was not found`);
    }

    const user = await this.usersRepository.findOneBy({ id: userId });
    if (!user) {
      throw new NotFoundException(`User ${userId} was not found`);
    }

    const existing = await this.userBranchesRepository.findOneBy({
      userId,
      branchId,
    });
    if (existing) {
      throw new ConflictException(
        `User ${userId} is already assigned to branch ${branchId}`,
      );
    }

    const assignment = this.userBranchesRepository.create({
      userId,
      branchId,
      assignedBy: { id: assignedByUserId } as User,
    });

    return this.userBranchesRepository.save(assignment);
  }

  async unassignUser(branchId: string, userId: string): Promise<void> {
    const result = await this.userBranchesRepository.delete({
      userId,
      branchId,
    });

    if (result.affected === 0) {
      throw new NotFoundException(
        `User ${userId} is not assigned to branch ${branchId}`,
      );
    }
  }

  private async ensureCodeAvailable(code: string): Promise<void> {
    const existing = await this.branchesRepository.findOneBy({ code });

    if (existing) {
      throw new ConflictException(`Branch with code ${code} already exists`);
    }
  }
}
