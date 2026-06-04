import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, Repository } from 'typeorm';

import {
  PaginatedResponse,
  PublicCustomer,
  PublicCustomerContract,
} from '@common/interfaces';
import { buildPaginatedResponse } from '@common/utils';

import { toPublicCustomer } from './customers.serialization';
import {
  AddCustomerContractDto,
  CreateCustomerDto,
  ListCustomerContractsQueryDto,
  ListCustomersQueryDto,
  UpdateCustomerDto,
} from './dto';
import { Customer, CustomerContract } from './entities';

@Injectable()
export class CustomersService {
  constructor(
    @InjectDataSource()
    private readonly dataSource: DataSource,
    @InjectRepository(Customer)
    private readonly customersRepository: Repository<Customer>,
  ) {}

  async create(createCustomerDto: CreateCustomerDto): Promise<PublicCustomer> {
    await this.ensureTinAvailable(createCustomerDto.tin);

    if (createCustomerDto.sapId) {
      await this.ensureSapIdAvailable(createCustomerDto.sapId);
    }

    const createdId = await this.dataSource.transaction(async (em) => {
      const customer = em.getRepository(Customer).create({
        companyName: createCustomerDto.companyName,
        tin: createCustomerDto.tin,
        sapId: createCustomerDto.sapId ?? null,
        contactPerson: createCustomerDto.contactPerson ?? null,
        phone: createCustomerDto.phone,
        paymentTerms: createCustomerDto.paymentTerms,
        discountPercent: createCustomerDto.discountPercent ?? '0',
      });
      const saved = await em.getRepository(Customer).save(customer);

      const contractRows = createCustomerDto.contractNumbers.map((number) =>
        em.getRepository(CustomerContract).create({
          customerId: saved.id,
          contractNumber: number,
        }),
      );
      await em.getRepository(CustomerContract).save(contractRows);

      return saved.id;
    });

    return this.findOne(createdId);
  }

  async findAll(
    query: ListCustomersQueryDto,
  ): Promise<PaginatedResponse<PublicCustomer>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const qb = this.customersRepository
      .createQueryBuilder('customer')
      .orderBy('customer.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    if (query.search) {
      qb.andWhere(
        '(customer.companyName ILIKE :search OR customer.tin ILIKE :search OR customer.sapId ILIKE :search)',
        { search: `%${query.search}%` },
      );
    }

    const [data, total] = await qb.getManyAndCount();

    return buildPaginatedResponse(
      data.map((customer) => toPublicCustomer(customer)),
      total,
      { page, limit },
    );
  }

  async findOne(id: string): Promise<PublicCustomer> {
    const customer = await this.findCustomerOrFail(id);
    return toPublicCustomer(customer);
  }

  async findContracts(
    id: string,
    query: ListCustomerContractsQueryDto,
  ): Promise<PublicCustomerContract[]> {
    await this.findCustomerOrFail(id);

    const where: { customerId: string; isActive?: boolean } = {
      customerId: id,
    };
    if (query.isActive !== undefined) {
      where.isActive = query.isActive;
    }

    const contracts = await this.dataSource
      .getRepository(CustomerContract)
      .find({ where, order: { createdAt: 'ASC' } });

    return contracts.map((c) => ({
      id: c.id,
      contractNumber: c.contractNumber,
      isActive: c.isActive,
      createdAt: c.createdAt,
    }));
  }

  async update(
    id: string,
    updateCustomerDto: UpdateCustomerDto,
  ): Promise<PublicCustomer> {
    const addContractNumbers = updateCustomerDto.addContractNumbers ?? [];
    const removeContractNumbers = updateCustomerDto.removeContractNumbers ?? [];

    const overlap = addContractNumbers.filter((n) =>
      removeContractNumbers.includes(n),
    );
    if (overlap.length > 0) {
      throw new BadRequestException(
        `Contract numbers cannot appear in both addContractNumbers and removeContractNumbers: ${overlap.join(', ')}`,
      );
    }

    const customer = await this.findCustomerOrFail(id);

    if (updateCustomerDto.tin && updateCustomerDto.tin !== customer.tin) {
      await this.ensureTinAvailable(updateCustomerDto.tin);
      customer.tin = updateCustomerDto.tin;
    }

    if (
      updateCustomerDto.sapId !== undefined &&
      updateCustomerDto.sapId !== customer.sapId
    ) {
      if (updateCustomerDto.sapId) {
        await this.ensureSapIdAvailable(updateCustomerDto.sapId);
      }
      customer.sapId = updateCustomerDto.sapId ?? null;
    }

    if (updateCustomerDto.contactPerson !== undefined)
      customer.contactPerson = updateCustomerDto.contactPerson ?? null;
    if (updateCustomerDto.companyName !== undefined)
      customer.companyName = updateCustomerDto.companyName;
    if (updateCustomerDto.phone !== undefined)
      customer.phone = updateCustomerDto.phone;
    if (updateCustomerDto.paymentTerms !== undefined)
      customer.paymentTerms = updateCustomerDto.paymentTerms;
    if (updateCustomerDto.discountPercent !== undefined)
      customer.discountPercent = updateCustomerDto.discountPercent;

    await this.dataSource.transaction(async (em) => {
      await em.getRepository(Customer).save(customer);

      if (addContractNumbers.length > 0) {
        await this.applyContractAdds(em, id, addContractNumbers);
      }

      if (removeContractNumbers.length > 0) {
        await em
          .getRepository(CustomerContract)
          .createQueryBuilder()
          .update()
          .set({ isActive: false })
          .where('"customerId" = :customerId', { customerId: id })
          .andWhere('"contractNumber" IN (:...numbers)', {
            numbers: removeContractNumbers,
          })
          .andWhere('"isActive" = true')
          .execute();
      }

      if (addContractNumbers.length > 0 || removeContractNumbers.length > 0) {
        const activeRemaining = await em.getRepository(CustomerContract).count({
          where: { customerId: id, isActive: true },
        });
        if (activeRemaining === 0) {
          throw new BadRequestException(
            'Customer must have at least one active contract',
          );
        }
      }
    });

    return this.findOne(id);
  }

  async addContract(
    customerId: string,
    dto: AddCustomerContractDto,
  ): Promise<PublicCustomerContract> {
    await this.findCustomerOrFail(customerId);

    return this.dataSource.transaction(async (em) => {
      const repo = em.getRepository(CustomerContract);
      const existing = await repo.findOne({
        where: { customerId, contractNumber: dto.contractNumber },
      });

      if (existing && existing.isActive) {
        throw new ConflictException(
          `Customer ${customerId} already has an active contract ${dto.contractNumber}`,
        );
      }

      const saved = existing
        ? await repo.save(Object.assign(existing, { isActive: true }))
        : await repo.save(
            repo.create({
              customerId,
              contractNumber: dto.contractNumber,
            }),
          );

      return {
        id: saved.id,
        contractNumber: saved.contractNumber,
        isActive: saved.isActive,
        createdAt: saved.createdAt,
      };
    });
  }

  async removeContract(customerId: string, contractId: string): Promise<void> {
    await this.findCustomerOrFail(customerId);

    await this.dataSource.transaction(async (em) => {
      const repo = em.getRepository(CustomerContract);
      const contract = await repo.findOne({
        where: { id: contractId, customerId },
      });

      if (!contract) {
        throw new NotFoundException(
          `Contract ${contractId} was not found on customer ${customerId}`,
        );
      }

      if (!contract.isActive) {
        return;
      }

      const activeCount = await repo.count({
        where: { customerId, isActive: true },
      });
      if (activeCount <= 1) {
        throw new BadRequestException(
          'Customer must have at least one active contract',
        );
      }

      contract.isActive = false;
      await repo.save(contract);
    });
  }

  private async applyContractAdds(
    em: EntityManager,
    customerId: string,
    addContractNumbers: string[],
  ): Promise<void> {
    const existing = await em.getRepository(CustomerContract).find({
      where: {
        customerId,
        contractNumber: In(addContractNumbers),
      },
    });
    const existingByNumber = new Map(
      existing.map((c) => [c.contractNumber, c]),
    );

    const toRevive: CustomerContract[] = [];
    const trulyNewNumbers: string[] = [];
    for (const number of addContractNumbers) {
      const row = existingByNumber.get(number);
      if (!row) {
        trulyNewNumbers.push(number);
      } else if (!row.isActive) {
        row.isActive = true;
        toRevive.push(row);
      }
      // else: row exists and is already active → silent no-op
    }

    if (toRevive.length > 0) {
      await em.getRepository(CustomerContract).save(toRevive);
    }

    if (trulyNewNumbers.length > 0) {
      const rows = trulyNewNumbers.map((number) =>
        em.getRepository(CustomerContract).create({
          customerId,
          contractNumber: number,
        }),
      );
      await em.getRepository(CustomerContract).save(rows);
    }
  }

  private async findCustomerOrFail(id: string): Promise<Customer> {
    const customer = await this.customersRepository.findOne({
      where: { id },
      relations: { contracts: true },
    });

    if (!customer) {
      throw new NotFoundException(`Customer ${id} was not found`);
    }

    return customer;
  }

  private async ensureTinAvailable(tin: string): Promise<void> {
    const existing = await this.customersRepository.findOneBy({ tin });

    if (existing) {
      throw new ConflictException(`Customer with TIN ${tin} already exists`);
    }
  }

  private async ensureSapIdAvailable(sapId: string): Promise<void> {
    const existing = await this.customersRepository.findOneBy({ sapId });

    if (existing) {
      throw new ConflictException(
        `Customer with SAP ID ${sapId} already exists`,
      );
    }
  }
}
