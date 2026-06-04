import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';

import {
  AuditActionEnum,
  AuditEntityTypeEnum,
  DeliveryTypeEnum,
  OrderStatusEnum,
  PaymentStatusEnum,
  PaymentTypeEnum,
} from '@common/enums';
import { AuthenticatedUser } from '@common/interfaces';

import { AuditService } from '../../audit/audit.service';
import { BranchesService } from '../../branches/branches.service';
import { CustomersService } from '../../customers/customers.service';
import { CreateOrderDto } from '../dto';
import { Order } from '../entities';

import { OrderLineService } from './order-line.service';
import { OrderMutationResult } from './order-mutation-result.type';
import { OrderNotificationsService } from './order-notifications.service';
import { OrderPaymentPolicy } from './order-payment.policy';

@Injectable()
export class OrderCreationService {
  constructor(
    @InjectDataSource()
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    private readonly customersService: CustomersService,
    private readonly branchesService: BranchesService,
    private readonly lineService: OrderLineService,
    private readonly notificationsService: OrderNotificationsService,
    private readonly paymentPolicy: OrderPaymentPolicy,
  ) {}

  async create(
    dto: CreateOrderDto,
    actor: AuthenticatedUser,
  ): Promise<OrderMutationResult> {
    const endDate = new Date(dto.endDate);
    const customer = await this.customersService.findOne(dto.customerId);
    const branch = await this.branchesService.findOne(dto.branchId);
    if (!branch.isActive) {
      throw new BadRequestException(`Branch ${branch.code} is not active`);
    }

    const contract = customer.contracts?.find((c) => c.id === dto.contractId);
    if (!contract) {
      throw new BadRequestException(
        `Contract ${dto.contractId} does not belong to customer ${dto.customerId}`,
      );
    }
    if (!contract.isActive) {
      throw new BadRequestException(
        `Contract ${contract.contractNumber} is not active`,
      );
    }

    const paymentType = customer.paymentTerms as unknown as PaymentTypeEnum;
    const markPaidAtCreate = dto.paymentStatus === PaymentStatusEnum.PAID;
    const isBankPayment = this.paymentPolicy.isBankPayment(paymentType);
    if (markPaidAtCreate) {
      if (!isBankPayment) {
        throw new BadRequestException(
          `Cash/card orders cannot be created with paymentStatus=paid; mark PAID after the order reaches READY`,
        );
      }
      const allowedRoles = this.paymentPolicy.resolveMarkPaidRoles(paymentType);
      if (!allowedRoles.includes(actor.role)) {
        throw new ForbiddenException(
          `Role ${actor.role} cannot create a ${paymentType} order already marked PAID`,
        );
      }
    }

    const { createdId, notifyResults } = await this.dataSource.transaction(
      async (manager) => {
        const items = await this.lineService.buildOrderItems(
          manager,
          dto.items,
          customer,
        );
        const totalAmount = this.lineService.computeTotal(items);

        const order = manager.getRepository(Order).create({
          status: OrderStatusEnum.DRAFT,
          customerId: dto.customerId,
          contractId: dto.contractId,
          branchId: dto.branchId,
          salesManagerId: actor.id,
          endDate,
          paymentType,
          paymentStatus: markPaidAtCreate
            ? PaymentStatusEnum.PAID
            : PaymentStatusEnum.UNPAID,
          deliveryType: dto.deliveryType ?? DeliveryTypeEnum.DELIVERY,
          totalAmount,
          notes: dto.notes ?? null,
          items,
        });

        const saved = await manager.getRepository(Order).save(order);

        await this.auditService.write(manager, {
          actorUserId: actor.id,
          entityType: AuditEntityTypeEnum.ORDER,
          entityId: saved.id,
          action: AuditActionEnum.CREATE,
          toState: saved.status,
          notes: dto.notes ?? null,
        });

        if (markPaidAtCreate) {
          await this.auditService.write(manager, {
            actorUserId: actor.id,
            entityType: AuditEntityTypeEnum.ORDER,
            entityId: saved.id,
            action: AuditActionEnum.UPDATE,
            diff: {
              paymentStatus: {
                from: PaymentStatusEnum.UNPAID,
                to: PaymentStatusEnum.PAID,
              },
            },
          });
        }

        const results =
          await this.notificationsService.collectCreateNotifications(
            manager,
            saved,
            branch,
            customer,
            { isBankPayment, markPaidAtCreate, paymentType },
            actor,
          );

        return { createdId: saved.id, notifyResults: results };
      },
    );

    return {
      orderId: createdId,
      changed: true,
      socketAction: 'created',
      notifyResults,
    };
  }
}
