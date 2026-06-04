import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { OrderStatusEnum, UserRole } from '@common/enums';
import { PasswordService } from '../auth/password.service';
import { Branch, UserBranch } from '../branches/entities';
import { Order } from '../orders/entities';
import { AuthenticatedUser, PaginatedResponse } from '@common/interfaces';
import { buildPaginatedResponse } from '@common/utils';
import {
  CreateUserDto,
  ListPickersQueryDto,
  ListUsersQueryDto,
  PickerWithLoadResponse,
  UpdateUserDto,
} from './dto';
import { User } from './entities';
import { PublicUser } from '@common/interfaces';
import { toPublicUser } from './users.serialization';

@Injectable()
export class UsersService {
  constructor(
    @InjectDataSource()
    private readonly dataSource: DataSource,
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
    @InjectRepository(Order)
    private readonly ordersRepository: Repository<Order>,
    @InjectRepository(Branch)
    private readonly branchesRepository: Repository<Branch>,
    private readonly passwordService: PasswordService,
  ) {}

  async create(
    createUserDto: CreateUserDto,
    actor: AuthenticatedUser,
  ): Promise<PublicUser> {
    await this.ensureUsernameAvailable(createUserDto.username);

    const branches =
      createUserDto.branchIds !== undefined
        ? await this.resolveAndValidateBranches(createUserDto.branchIds)
        : [];

    const passwordHash = await this.passwordService.hash(
      createUserDto.password,
    );

    const createdId = await this.dataSource.transaction(async (em) => {
      const user = em.getRepository(User).create({
        name: createUserDto.name,
        username: createUserDto.username.toLowerCase(),
        passwordHash,
        role: createUserDto.role ?? UserRole.BASIC,
        isActive: createUserDto.isActive ?? true,
      });
      const savedUser = await em.getRepository(User).save(user);

      if (branches.length > 0) {
        const rows = branches.map((branch) =>
          em.getRepository(UserBranch).create({
            userId: savedUser.id,
            branchId: branch.id,
            assignedBy: { id: actor.id } as User,
          }),
        );
        await em.getRepository(UserBranch).save(rows);
      }

      return savedUser.id;
    });

    return this.findOne(createdId);
  }

  async findAll(
    query: ListUsersQueryDto,
  ): Promise<PaginatedResponse<PublicUser>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const qb = this.usersRepository
      .createQueryBuilder('user')
      .orderBy('user.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    if (query.role) {
      qb.andWhere('user.role = :role', { role: query.role });
    }

    if (query.isActive !== undefined) {
      qb.andWhere('user.isActive = :isActive', { isActive: query.isActive });
    }

    if (query.branchId) {
      qb.innerJoin(
        'user_branches',
        'ub',
        'ub."userId" = user.id AND ub."branchId" = :branchId',
        { branchId: query.branchId },
      );
    }

    if (query.search) {
      qb.andWhere('(user.username ILIKE :search OR user.name ILIKE :search)', {
        search: `%${query.search}%`,
      });
    }

    const [data, total] = await qb.getManyAndCount();

    return buildPaginatedResponse(
      data.map((user) => toPublicUser(user)),
      total,
      { page, limit },
    );
  }

  async findPickers(
    query: ListPickersQueryDto,
  ): Promise<PaginatedResponse<PickerWithLoadResponse>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const qb = this.usersRepository
      .createQueryBuilder('user')
      .where('user.role = :role', { role: UserRole.PICKER })
      .orderBy('user.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    if (query.isActive !== undefined) {
      qb.andWhere('user.isActive = :isActive', { isActive: query.isActive });
    }

    if (query.branchId) {
      qb.innerJoin(
        'user_branches',
        'ub',
        'ub."userId" = user.id AND ub."branchId" = :branchId',
        { branchId: query.branchId },
      );
    }

    if (query.search) {
      qb.andWhere('(user.username ILIKE :search OR user.name ILIKE :search)', {
        search: `%${query.search}%`,
      });
    }

    const [pickers, total] = await qb.getManyAndCount();

    const counts = await this.countActiveAssignments(pickers.map((p) => p.id));

    const data: PickerWithLoadResponse[] = pickers.map((picker) => ({
      ...toPublicUser(picker),
      activeAssignmentsCount: counts.get(picker.id) ?? 0,
    }));

    return buildPaginatedResponse(data, total, { page, limit });
  }

  private async countActiveAssignments(
    pickerIds: string[],
  ): Promise<Map<string, number>> {
    if (pickerIds.length === 0) return new Map();

    const rows = await this.ordersRepository
      .createQueryBuilder('order')
      .select('order.pickerId', 'pickerId')
      .addSelect('COUNT(order.id)', 'count')
      .where('order.pickerId IN (:...pickerIds)', { pickerIds })
      .andWhere('order.status = :status', {
        status: OrderStatusEnum.IN_COLLECTION,
      })
      .groupBy('order.pickerId')
      .getRawMany<{ pickerId: string; count: string }>();

    return new Map(rows.map((r) => [r.pickerId, Number.parseInt(r.count, 10)]));
  }

  async findOne(id: string): Promise<PublicUser> {
    const user = await this.usersRepository.findOne({
      where: { id },
      relations: { branchAssignments: { branch: true } },
    });

    if (!user) {
      throw new NotFoundException(`User ${id} was not found`);
    }

    return toPublicUser(user);
  }

  async update(
    id: string,
    updateUserDto: UpdateUserDto,
    actor: AuthenticatedUser,
  ): Promise<PublicUser> {
    const user = await this.usersRepository.findOneBy({ id });

    if (!user) {
      throw new NotFoundException(`User ${id} was not found`);
    }

    if (
      updateUserDto.username &&
      updateUserDto.username.toLowerCase() !== user.username
    ) {
      await this.ensureUsernameAvailable(updateUserDto.username);
      user.username = updateUserDto.username.toLowerCase();
    }

    if (updateUserDto.name !== undefined) {
      user.name = updateUserDto.name;
    }

    if (updateUserDto.password) {
      user.passwordHash = await this.passwordService.hash(
        updateUserDto.password,
      );
    }

    if (updateUserDto.role !== undefined && updateUserDto.role !== user.role) {
      await this.ensureAdminStillExists(
        user,
        updateUserDto.role,
        user.isActive,
      );
      user.role = updateUserDto.role;
    }

    if (
      updateUserDto.isActive !== undefined &&
      updateUserDto.isActive !== user.isActive
    ) {
      await this.ensureAdminStillExists(
        user,
        user.role,
        updateUserDto.isActive,
      );
      user.isActive = updateUserDto.isActive;
    }

    const addBranchIds = updateUserDto.addBranchIds ?? [];
    const removeBranchIds = updateUserDto.removeBranchIds ?? [];

    const overlap = addBranchIds.filter((id) => removeBranchIds.includes(id));
    if (overlap.length > 0) {
      throw new BadRequestException(
        `Branch ids cannot appear in both addBranchIds and removeBranchIds: ${overlap.join(', ')}`,
      );
    }

    const branchesToAdd =
      addBranchIds.length > 0
        ? await this.resolveAndValidateBranches(addBranchIds)
        : [];

    await this.dataSource.transaction(async (em) => {
      await em.getRepository(User).save(user);

      if (removeBranchIds.length > 0) {
        await em.getRepository(UserBranch).delete({
          userId: user.id,
          branchId: In(removeBranchIds),
        });
      }

      if (branchesToAdd.length > 0) {
        const existing = await em.getRepository(UserBranch).find({
          where: {
            userId: user.id,
            branchId: In(branchesToAdd.map((b) => b.id)),
          },
        });
        const existingIds = new Set(existing.map((row) => row.branchId));
        const toInsert = branchesToAdd.filter((b) => !existingIds.has(b.id));
        if (toInsert.length > 0) {
          const rows = toInsert.map((branch) =>
            em.getRepository(UserBranch).create({
              userId: user.id,
              branchId: branch.id,
              assignedBy: { id: actor.id } as User,
            }),
          );
          await em.getRepository(UserBranch).save(rows);
        }
      }
    });

    return this.findOne(id);
  }

  async remove(id: string): Promise<PublicUser> {
    const user = await this.usersRepository.findOneBy({ id });

    if (!user) {
      throw new NotFoundException(`User ${id} was not found`);
    }

    await this.ensureAdminStillExists(user, user.role, false);
    user.isActive = false;

    await this.usersRepository.save(user);
    return this.findOne(id);
  }

  async countAll(): Promise<number> {
    return this.usersRepository.count();
  }

  async createInitialAdmin(
    name: string,
    username: string,
    password: string,
  ): Promise<PublicUser> {
    await this.ensureUsernameAvailable(username);

    const user = this.usersRepository.create({
      name,
      username: username.toLowerCase(),
      passwordHash: await this.passwordService.hash(password),
      role: UserRole.ADMIN,
      isActive: true,
    });

    const savedUser = await this.usersRepository.save(user);
    return toPublicUser(savedUser);
  }

  private async resolveAndValidateBranches(ids: string[]): Promise<Branch[]> {
    if (ids.length === 0) return [];

    const unique = Array.from(new Set(ids));
    const branches = await this.branchesRepository.find({
      where: { id: In(unique) },
    });

    if (branches.length !== unique.length) {
      const found = new Set(branches.map((b) => b.id));
      const missing = unique.filter((id) => !found.has(id));
      throw new BadRequestException(
        `Branches not found: ${missing.join(', ')}`,
      );
    }

    const inactive = branches.filter((b) => !b.isActive).map((b) => b.code);
    if (inactive.length > 0) {
      throw new BadRequestException(
        `Cannot assign to inactive branches: ${inactive.join(', ')}`,
      );
    }

    return branches;
  }

  private async ensureUsernameAvailable(username: string): Promise<void> {
    const existingUser = await this.usersRepository
      .createQueryBuilder('user')
      .where('LOWER(user.username) = LOWER(:username)', { username })
      .getOne();

    if (existingUser) {
      throw new ConflictException(
        `User with username ${username} already exists`,
      );
    }
  }

  private async ensureAdminStillExists(
    currentUser: User,
    nextRole: UserRole,
    nextIsActive: boolean,
  ): Promise<void> {
    const removesAdminAccess =
      currentUser.role === UserRole.ADMIN &&
      (!nextIsActive || nextRole !== UserRole.ADMIN);

    if (!removesAdminAccess) {
      return;
    }

    const activeAdminsCount = await this.usersRepository.count({
      where: { role: UserRole.ADMIN, isActive: true },
    });

    if (activeAdminsCount <= 1) {
      throw new BadRequestException(
        'At least one active admin user must remain',
      );
    }
  }
}
