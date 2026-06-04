import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Not, Repository } from 'typeorm';

import { PaginatedResponse } from '@common/interfaces';
import { buildPaginatedResponse } from '@common/utils';

import { Branch } from '../branches/entities';

import { CreateCartDto, ListCartsQueryDto, UpdateCartDto } from './dto';
import { Cart } from './entities';

@Injectable()
export class CartsService {
  constructor(
    @InjectRepository(Cart) private readonly cartsRepository: Repository<Cart>,
    @InjectRepository(Branch)
    private readonly branchesRepository: Repository<Branch>,
  ) {}

  async create(dto: CreateCartDto): Promise<Cart> {
    const branch = await this.branchesRepository.findOneBy({
      id: dto.branchId,
    });
    if (!branch) {
      throw new NotFoundException(`Branch ${dto.branchId} was not found`);
    }

    const existing = await this.cartsRepository.findOneBy({
      branchId: dto.branchId,
      cartNumber: dto.cartNumber,
    });

    if (existing) {
      if (existing.isActive) {
        throw new ConflictException(
          `Cart number ${dto.cartNumber} already exists at this branch`,
        );
      }
      existing.isActive = true;
      return this.cartsRepository.save(existing);
    }

    const cart = this.cartsRepository.create({
      branchId: dto.branchId,
      cartNumber: dto.cartNumber,
      isActive: dto.isActive ?? true,
    });

    return this.cartsRepository.save(cart);
  }

  async findAll(query: ListCartsQueryDto): Promise<PaginatedResponse<Cart>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const qb = this.cartsRepository
      .createQueryBuilder('cart')
      .leftJoinAndSelect('cart.branch', 'branch')
      .orderBy('cart.cartNumber', 'ASC')
      .skip((page - 1) * limit)
      .take(limit);

    if (query.branchId) {
      qb.andWhere('cart.branchId = :branchId', { branchId: query.branchId });
    }
    if (query.isActive !== undefined) {
      qb.andWhere('cart.isActive = :isActive', { isActive: query.isActive });
    }
    if (query.availability === 'available') {
      qb.andWhere('cart.orderId IS NULL');
    } else if (query.availability === 'in_use') {
      qb.andWhere('cart.orderId IS NOT NULL');
    }
    const search = query.search?.trim();
    if (search) {
      qb.andWhere('cart.cartNumber ILIKE :search', { search: `%${search}%` });
    }

    const [data, total] = await qb.getManyAndCount();
    return buildPaginatedResponse(data, total, { page, limit });
  }

  async findOne(id: string): Promise<Cart> {
    const cart = await this.cartsRepository.findOne({
      where: { id },
      relations: { branch: true, order: true },
    });
    if (!cart) {
      throw new NotFoundException(`Cart ${id} was not found`);
    }
    return cart;
  }

  async update(id: string, dto: UpdateCartDto): Promise<Cart> {
    const cart = await this.cartsRepository.findOneBy({ id });
    if (!cart) {
      throw new NotFoundException(`Cart ${id} was not found`);
    }

    if (dto.cartNumber !== undefined && dto.cartNumber !== cart.cartNumber) {
      await this.ensureCartNumberAvailable(cart.branchId, dto.cartNumber, id);
      cart.cartNumber = dto.cartNumber;
    }

    if (dto.isActive !== undefined) {
      if (dto.isActive === false && cart.orderId !== null) {
        throw new BadRequestException(
          'Cart cannot be deactivated while attached to an order. Detach it first.',
        );
      }
      cart.isActive = dto.isActive;
    }

    return this.cartsRepository.save(cart);
  }

  async remove(id: string): Promise<Cart> {
    const cart = await this.cartsRepository.findOneBy({ id });
    if (!cart) {
      throw new NotFoundException(`Cart ${id} was not found`);
    }

    if (cart.orderId !== null) {
      throw new BadRequestException(
        'Cart cannot be deleted while attached to an order. Detach it first.',
      );
    }

    cart.isActive = false;
    return this.cartsRepository.save(cart);
  }

  private async ensureCartNumberAvailable(
    branchId: string,
    cartNumber: string,
    exceptId?: string,
  ): Promise<void> {
    const where = exceptId
      ? { branchId, cartNumber, id: Not(exceptId) }
      : { branchId, cartNumber };
    const existing = await this.cartsRepository.findOneBy(where);
    if (existing) {
      throw new ConflictException(
        `Cart number ${cartNumber} already exists at this branch`,
      );
    }
  }
}
