import { BadRequestException, ForbiddenException } from '@nestjs/common';

import {
  AuditActionEnum,
  AuditEntityTypeEnum,
  DeliveryTypeEnum,
  OrderItemStatusEnum,
  OrderStatusEnum,
  PaymentStatusEnum,
  PaymentTypeEnum,
  UserRole,
} from '@common/enums';

import { Branch } from '../branches/entities';
import { Product } from '../products/entities';
import { User } from '../users/entities';

import { Order, OrderItem } from './entities';
import {
  OrderDetailsMutationService,
  OrderLineService,
  OrderPaymentPolicy,
  OrderPaymentService,
  OrderTransitionService,
  OrdersQueryService,
} from './internal';
import { OrdersService } from './orders.service';

function buildOrder(overrides: Partial<Order> = {}): Order {
  return {
    id: 'order-1',
    code: null,
    status: OrderStatusEnum.CONFIRMED,
    branchId: 'branch-1',
    customerId: 'customer-1',
    contractId: 'contract-1',
    salesManagerId: 'sales-1',
    pickerId: null,
    paymentType: PaymentTypeEnum.CASH,
    paymentStatus: PaymentStatusEnum.UNPAID,
    deliveryType: DeliveryTypeEnum.DELIVERY,
    totalAmount: '100.00',
    endDate: new Date('2026-06-01T00:00:00.000Z'),
    completedAt: null,
    notes: null,
    createdAt: new Date('2026-05-01T00:00:00.000Z'),
    updatedAt: new Date('2026-05-01T00:00:00.000Z'),
    ...overrides,
  } as Order;
}

function buildItem(overrides: Partial<OrderItem> = {}): OrderItem {
  return {
    id: 'item-1',
    orderId: 'order-1',
    productId: 'product-1',
    quantity: '10.000',
    backorderedQuantity: '0',
    originalPrice: '10',
    discountedPrice: '10.00',
    status: OrderItemStatusEnum.AVAILABLE,
    deletedAt: null,
    product: buildProduct(),
    ...overrides,
  } as OrderItem;
}

function buildProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: 'product-1',
    sku: 'SKU-1',
    name: { uz: 'Mahsulot', ru: 'Товар' },
    isActive: true,
    ...overrides,
  } as Product;
}

function buildActor(role = UserRole.STORE_MANAGER) {
  return {
    id: 'actor-1',
    name: 'Store Manager',
    role,
    username: 'store',
    isActive: true,
  };
}

function containing(value: Record<string, unknown>): unknown {
  return expect.objectContaining(value) as unknown;
}

function createManager(repos: Map<unknown, unknown>) {
  return {
    getRepository: jest.fn((entity: unknown) => {
      const repo = repos.get(entity);
      if (!repo) throw new Error('Unexpected repository');
      return repo;
    }),
  };
}

function setupDetails(order = buildOrder()) {
  const orderRepo = {
    save: jest.fn((entity: Order) => Promise.resolve(entity)),
  };
  const itemRepo = {
    findOne: jest.fn(),
    find: jest.fn(),
    count: jest.fn(),
    create: jest.fn((value: Partial<OrderItem>) => value as OrderItem),
    save: jest.fn((entity: OrderItem | OrderItem[]) => Promise.resolve(entity)),
  };
  const productRepo = { find: jest.fn() };
  const manager = createManager(
    new Map<unknown, unknown>([
      [Order, orderRepo],
      [OrderItem, itemRepo],
      [Product, productRepo],
    ]),
  );
  const dataSource = {
    transaction: jest.fn((cb: (em: typeof manager) => unknown) =>
      Promise.resolve(cb(manager)),
    ),
  };
  const auditService = { write: jest.fn() };
  const customersService = {
    findOne: jest.fn().mockResolvedValue({ discountPercent: '0' }),
  };
  const queryService = {
    loadOrderOrFail: jest.fn().mockResolvedValue(order),
  };
  const notificationsService = {
    collectOrderDetailEditNotifications: jest
      .fn()
      .mockResolvedValue([
        { notificationId: 'n-1', recipientUserIds: ['u-1'] },
      ]),
  };
  const lineService = new OrderLineService();
  const service = new OrderDetailsMutationService(
    dataSource as never,
    auditService as never,
    customersService as never,
    queryService as never,
    lineService,
    notificationsService as never,
  );

  return {
    service,
    order,
    itemRepo,
    productRepo,
    auditService,
    customersService,
    notificationsService,
  };
}

describe('OrderDetailsMutationService order detail CRUD', () => {
  const actor = buildActor();

  it('skips audit, notifications, and socket metadata when endDate is unchanged', async () => {
    const order = buildOrder();
    const { service, auditService, notificationsService } = setupDetails(order);

    const result = await service.updateDetails(
      order.id,
      { endDate: order.endDate.toISOString() },
      actor,
    );

    expect(result).toEqual({
      orderId: order.id,
      changed: false,
      socketAction: undefined,
      notifyResults: [],
    });
    expect(auditService.write).not.toHaveBeenCalled();
    expect(
      notificationsService.collectOrderDetailEditNotifications,
    ).not.toHaveBeenCalled();
  });

  it('rejects detail edits in terminal statuses', async () => {
    const { service } = setupDetails(
      buildOrder({ status: OrderStatusEnum.COMPLETED }),
    );

    await expect(
      service.updateDetails(
        'order-1',
        { endDate: '2026-06-02T00:00:00.000Z' },
        actor,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('adds a new active item and writes an item-scoped audit entry', async () => {
    const { service, itemRepo, productRepo, auditService, customersService } =
      setupDetails();
    const added = buildItem({ id: 'item-new', quantity: '2.000' });
    itemRepo.findOne.mockResolvedValueOnce(null).mockResolvedValueOnce(added);
    itemRepo.find.mockResolvedValue([added]);
    productRepo.find.mockResolvedValue([added.product]);

    const result = await service.addItem(
      'order-1',
      {
        productId: added.productId,
        quantity: added.quantity,
        originalPrice: '10',
      },
      actor,
    );

    expect(customersService.findOne).toHaveBeenCalledWith('customer-1');
    expect(auditService.write).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        entityType: AuditEntityTypeEnum.ORDER,
        action: AuditActionEnum.UPDATE,
        diff: containing({
          'items.item-new': containing({
            operation: 'add',
            quantity: { from: null, to: '2.000' },
          }),
          totalAmount: { from: '100.00', to: '20.00' },
        }),
      }),
    );
    expect(result).toEqual(
      expect.objectContaining({
        orderId: 'order-1',
        changed: true,
        socketAction: 'itemAdded',
      }),
    );
  });

  it('rejects adding a duplicate active product', async () => {
    const { service, itemRepo } = setupDetails();
    itemRepo.findOne.mockResolvedValue(buildItem());

    await expect(
      service.addItem(
        'order-1',
        { productId: 'product-1', quantity: '1.000' },
        actor,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects basket-composition or quantity edits on a PAID order across all three mutators', async () => {
    const paidOrder = buildOrder({
      paymentType: PaymentTypeEnum.BANK_PREPAYMENT,
      paymentStatus: PaymentStatusEnum.PAID,
    });

    const addCtx = setupDetails(paidOrder);
    await expect(
      addCtx.service.addItem(
        'order-1',
        { productId: 'product-1', quantity: '1.000' },
        actor,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(addCtx.auditService.write).not.toHaveBeenCalled();

    const updateCtx = setupDetails(paidOrder);
    await expect(
      updateCtx.service.updateItem(
        'order-1',
        'item-1',
        {
          quantity: '2.000',
          status: OrderItemStatusEnum.BACKORDERED,
          backorderedQuantity: '1.000',
        },
        actor,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(updateCtx.auditService.write).not.toHaveBeenCalled();

    const deleteCtx = setupDetails(paidOrder);
    await expect(
      deleteCtx.service.deleteItem('order-1', 'item-1', actor),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(deleteCtx.auditService.write).not.toHaveBeenCalled();
  });

  it('allows backorder-only updateItem on a PAID order without flipping payment status or total', async () => {
    const paidOrder = buildOrder({
      paymentType: PaymentTypeEnum.BANK_PREPAYMENT,
      paymentStatus: PaymentStatusEnum.PAID,
      status: OrderStatusEnum.IN_COLLECTION,
    });
    const item = buildItem({
      status: OrderItemStatusEnum.AVAILABLE,
      backorderedQuantity: '0',
    });
    const { service, itemRepo, auditService, notificationsService } =
      setupDetails(paidOrder);
    itemRepo.findOne.mockResolvedValue(item);
    itemRepo.find.mockResolvedValue([item]);

    const result = await service.updateItem(
      'order-1',
      'item-1',
      {
        status: OrderItemStatusEnum.BACKORDERED,
        backorderedQuantity: '1.000',
      },
      actor,
    );

    expect(item.status).toBe(OrderItemStatusEnum.BACKORDERED);
    expect(item.backorderedQuantity).toBe('1.000');
    expect(paidOrder.paymentStatus).toBe(PaymentStatusEnum.PAID);
    expect(auditService.write).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        action: AuditActionEnum.UPDATE,
        diff: containing({
          'items.item-1': containing({
            operation: 'update',
            status: {
              from: OrderItemStatusEnum.AVAILABLE,
              to: OrderItemStatusEnum.BACKORDERED,
            },
            backorderedQuantity: { from: '0', to: '1.000' },
          }),
        }),
      }),
    );
    expect(
      notificationsService.collectOrderDetailEditNotifications,
    ).toHaveBeenCalledWith(
      expect.anything(),
      paidOrder,
      expect.objectContaining({
        amountChanged: false,
        backorderChanged: true,
      }),
      actor,
    );
    expect(result.socketAction).toBe('itemUpdated');
  });

  it('lets the assigned PICKER flag an item as BACKORDERED in IN_COLLECTION', async () => {
    const order = buildOrder({
      status: OrderStatusEnum.IN_COLLECTION,
      pickerId: 'actor-1',
    });
    const item = buildItem({
      status: OrderItemStatusEnum.AVAILABLE,
      backorderedQuantity: '0',
    });
    const { service, itemRepo } = setupDetails(order);
    itemRepo.findOne.mockResolvedValue(item);
    itemRepo.find.mockResolvedValue([item]);

    const result = await service.updateItem(
      'order-1',
      'item-1',
      {
        status: OrderItemStatusEnum.BACKORDERED,
        backorderedQuantity: '1.000',
      },
      buildActor(UserRole.PICKER),
    );

    expect(item.status).toBe(OrderItemStatusEnum.BACKORDERED);
    expect(item.backorderedQuantity).toBe('1.000');
    expect(result.socketAction).toBe('itemUpdated');
  });

  it('rejects a PICKER editing items on an order they are not assigned to', async () => {
    const { service } = setupDetails(
      buildOrder({
        status: OrderStatusEnum.IN_COLLECTION,
        pickerId: 'picker-2',
      }),
    );

    await expect(
      service.updateItem(
        'order-1',
        'item-1',
        {
          status: OrderItemStatusEnum.BACKORDERED,
          backorderedQuantity: '1.000',
        },
        buildActor(UserRole.PICKER),
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects a PICKER attempting to change item quantity', async () => {
    const { service } = setupDetails(
      buildOrder({
        status: OrderStatusEnum.IN_COLLECTION,
        pickerId: 'actor-1',
      }),
    );

    await expect(
      service.updateItem(
        'order-1',
        'item-1',
        { quantity: '5.000' },
        buildActor(UserRole.PICKER),
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects deleting the last active item', async () => {
    const { service, itemRepo } = setupDetails();
    itemRepo.findOne.mockResolvedValue(buildItem());
    itemRepo.count.mockResolvedValue(1);

    await expect(
      service.deleteItem('order-1', 'item-1', actor),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('soft-deletes an item and marks backorder notifications when needed', async () => {
    const item = buildItem({
      status: OrderItemStatusEnum.BACKORDERED,
      backorderedQuantity: '3.000',
    });
    const remaining = buildItem({
      id: 'item-2',
      productId: 'product-2',
      quantity: '1.000',
    });
    const { service, itemRepo, auditService, notificationsService } =
      setupDetails();
    itemRepo.findOne.mockResolvedValue(item);
    itemRepo.count.mockResolvedValue(2);
    itemRepo.find.mockResolvedValue([remaining]);

    const result = await service.deleteItem('order-1', 'item-1', actor);

    expect(item.deletedAt).toBeInstanceOf(Date);
    expect(auditService.write).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        diff: containing({
          'items.item-1': containing({
            operation: 'delete',
            deletedAt: {
              from: null,
              to: item.deletedAt?.toISOString(),
            },
          }),
        }),
      }),
    );
    expect(
      notificationsService.collectOrderDetailEditNotifications,
    ).toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      expect.objectContaining({ backorderChanged: true, includeScm: true }),
      actor,
    );
    expect(result.socketAction).toBe('itemDeleted');
  });

  it('notifies SCM on addItem via includeScm', async () => {
    const { service, itemRepo, productRepo, notificationsService } =
      setupDetails();
    const added = buildItem({ id: 'item-new', quantity: '2.000' });
    itemRepo.findOne.mockResolvedValueOnce(null).mockResolvedValueOnce(added);
    itemRepo.find.mockResolvedValue([added]);
    productRepo.find.mockResolvedValue([added.product]);

    await service.addItem(
      'order-1',
      {
        productId: added.productId,
        quantity: added.quantity,
        originalPrice: '10',
      },
      actor,
    );

    expect(
      notificationsService.collectOrderDetailEditNotifications,
    ).toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      expect.objectContaining({ includeScm: true }),
      actor,
    );
  });

  it('notifies SCM on deleting an AVAILABLE item via includeScm', async () => {
    const item = buildItem({ status: OrderItemStatusEnum.AVAILABLE });
    const remaining = buildItem({
      id: 'item-2',
      productId: 'product-2',
      quantity: '1.000',
    });
    const { service, itemRepo, notificationsService } = setupDetails();
    itemRepo.findOne.mockResolvedValue(item);
    itemRepo.count.mockResolvedValue(2);
    itemRepo.find.mockResolvedValue([remaining]);

    await service.deleteItem('order-1', 'item-1', actor);

    expect(
      notificationsService.collectOrderDetailEditNotifications,
    ).toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      expect.objectContaining({ backorderChanged: false, includeScm: true }),
      actor,
    );
  });

  it('includes SCM on updateDetails endDate change', async () => {
    const order = buildOrder();
    const { service, notificationsService } = setupDetails(order);
    const nextEndDate = new Date(order.endDate.getTime() + 86_400_000);

    await service.updateDetails(
      order.id,
      { endDate: nextEndDate.toISOString() },
      actor,
    );

    expect(
      notificationsService.collectOrderDetailEditNotifications,
    ).toHaveBeenCalledWith(
      expect.anything(),
      order,
      expect.objectContaining({ includeScm: true }),
      actor,
    );
  });
});

function setupTransition(order = buildOrder()) {
  const orderQb = {
    select: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    getRawOne: jest.fn().mockResolvedValue({ maxCode: null }),
  };
  const orderRepo = {
    save: jest.fn((entity: Order) => Promise.resolve(entity)),
    createQueryBuilder: jest.fn(() => orderQb),
  };
  const itemRepo = {
    find: jest.fn(),
    count: jest.fn(),
    save: jest.fn((entity: OrderItem | OrderItem[]) => Promise.resolve(entity)),
  };
  const userRepo = { findOneBy: jest.fn() };
  const branchRepo = {
    findOneByOrFail: jest
      .fn()
      .mockResolvedValue({ id: 'branch-1', code: 'K1' } as Branch),
  };
  const manager = createManager(
    new Map<unknown, unknown>([
      [Order, orderRepo],
      [OrderItem, itemRepo],
      [User, userRepo],
      [Branch, branchRepo],
    ]),
  );
  const dataSource = {
    transaction: jest.fn((cb: (em: typeof manager) => unknown) =>
      Promise.resolve(cb(manager)),
    ),
  };
  const auditService = { write: jest.fn() };
  const queryService = { loadOrderOrFail: jest.fn().mockResolvedValue(order) };
  const notificationsService = {
    collectTransitionNotifications: jest
      .fn()
      .mockResolvedValue([
        { notificationId: 'n-1', recipientUserIds: ['u-1'] },
      ]),
  };
  const paymentPolicy = new OrderPaymentPolicy();
  const service = new OrderTransitionService(
    dataSource as never,
    auditService as never,
    queryService as never,
    new OrderLineService(),
    notificationsService as never,
    paymentPolicy,
  );

  return {
    service,
    order,
    itemRepo,
    userRepo,
    branchRepo,
    orderQb,
    auditService,
    notificationsService,
    paymentPolicy,
  };
}

describe('OrderTransitionService', () => {
  it('enforces transition role gates', async () => {
    const { service } = setupTransition(
      buildOrder({ status: OrderStatusEnum.DRAFT }),
    );

    await expect(
      service.transition(
        'order-1',
        { nextStatus: OrderStatusEnum.CONFIRMED },
        buildActor(UserRole.SALES_MANAGER),
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('blocks READY → COMPLETED until the order is paid', async () => {
    const { service } = setupTransition(
      buildOrder({
        status: OrderStatusEnum.READY,
        paymentStatus: PaymentStatusEnum.UNPAID,
      }),
    );

    await expect(
      service.transition(
        'order-1',
        { nextStatus: OrderStatusEnum.COMPLETED },
        buildActor(UserRole.STORE_MANAGER),
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('confirms orders, generates the code, and audits declared backorders', async () => {
    const year = new Date().getFullYear();
    const order = buildOrder({
      status: OrderStatusEnum.DRAFT,
      branchId: 'branch-1',
    });
    const item = buildItem();
    const { service, itemRepo, orderQb, auditService, notificationsService } =
      setupTransition(order);
    itemRepo.find.mockResolvedValue([item]);
    orderQb.getRawOne.mockResolvedValue({
      maxCode: `KB-K1-${year}-0002`,
    });

    const result = await service.transition(
      'order-1',
      {
        nextStatus: OrderStatusEnum.CONFIRMED,
        backorderedItems: [{ itemId: item.id, backorderedQuantity: '3.000' }],
      },
      buildActor(UserRole.ADMIN),
    );

    expect(order.code).toBe(`KB-K1-${year}-0003`);
    expect(item.status).toBe(OrderItemStatusEnum.BACKORDERED);
    expect(item.backorderedQuantity).toBe('3.000');
    expect(auditService.write).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        action: AuditActionEnum.STATUS_CHANGE,
        fromState: OrderStatusEnum.DRAFT,
        toState: OrderStatusEnum.CONFIRMED,
        diff: containing({
          'items.item-1': containing({
            status: {
              from: OrderItemStatusEnum.AVAILABLE,
              to: OrderItemStatusEnum.BACKORDERED,
            },
          }),
        }),
      }),
    );
    expect(
      notificationsService.collectTransitionNotifications,
    ).toHaveBeenCalledWith(
      expect.anything(),
      order,
      OrderStatusEnum.DRAFT,
      OrderStatusEnum.CONFIRMED,
      expect.anything(),
      expect.anything(),
    );
    expect(result).toEqual(
      expect.objectContaining({
        orderId: 'order-1',
        changed: true,
        socketAction: 'transitioned',
        socketMeta: {
          previousStatus: OrderStatusEnum.DRAFT,
          nextStatus: OrderStatusEnum.CONFIRMED,
        },
      }),
    );
  });

  it('rejects PARTIAL when no active item is backordered', async () => {
    const { service, itemRepo } = setupTransition(
      buildOrder({ status: OrderStatusEnum.IN_COLLECTION }),
    );
    itemRepo.count.mockResolvedValue(0);

    await expect(
      service.transition(
        'order-1',
        { nextStatus: OrderStatusEnum.PARTIAL },
        buildActor(UserRole.STORE_MANAGER),
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('resolves arrived backorders before moving PARTIAL → READY', async () => {
    const order = buildOrder({ status: OrderStatusEnum.PARTIAL });
    const item = buildItem({
      status: OrderItemStatusEnum.BACKORDERED,
      backorderedQuantity: '2.000',
    });
    const { service, itemRepo, auditService } = setupTransition(order);
    itemRepo.find.mockResolvedValue([item]);

    await service.transition(
      'order-1',
      { nextStatus: OrderStatusEnum.READY, arrivedItemIds: [item.id] },
      buildActor(UserRole.SALES_MANAGER),
    );

    expect(item.status).toBe(OrderItemStatusEnum.AVAILABLE);
    expect(item.backorderedQuantity).toBe('0');
    expect(order.status).toBe(OrderStatusEnum.READY);
    expect(auditService.write).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        diff: containing({
          'items.item-1': containing({
            backorderedQuantity: { from: '2.000', to: '0' },
          }),
        }),
      }),
    );
  });

  it('reverts READY → IN_COLLECTION while retaining the existing pickerId', async () => {
    const order = buildOrder({
      status: OrderStatusEnum.READY,
      pickerId: 'picker-1',
    });
    const { service, userRepo, auditService } = setupTransition(order);

    const result = await service.transition(
      'order-1',
      { nextStatus: OrderStatusEnum.IN_COLLECTION },
      buildActor(UserRole.STORE_MANAGER),
    );

    expect(order.status).toBe(OrderStatusEnum.IN_COLLECTION);
    expect(order.pickerId).toBe('picker-1');
    expect(userRepo.findOneBy).not.toHaveBeenCalled();
    expect(auditService.write).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        action: AuditActionEnum.STATUS_CHANGE,
        fromState: OrderStatusEnum.READY,
        toState: OrderStatusEnum.IN_COLLECTION,
        diff: null,
      }),
    );
    expect(result.socketMeta).toEqual({
      previousStatus: OrderStatusEnum.READY,
      nextStatus: OrderStatusEnum.IN_COLLECTION,
    });
  });

  it('rejects READY → PARTIAL when backorderedItems is missing', async () => {
    const { service } = setupTransition(
      buildOrder({ status: OrderStatusEnum.READY }),
    );

    await expect(
      service.transition(
        'order-1',
        { nextStatus: OrderStatusEnum.PARTIAL },
        buildActor(UserRole.STORE_MANAGER),
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('moves READY → PARTIAL by re-flagging declared items as BACKORDERED', async () => {
    const order = buildOrder({ status: OrderStatusEnum.READY });
    const item = buildItem({
      status: OrderItemStatusEnum.AVAILABLE,
      backorderedQuantity: '0',
    });
    const { service, itemRepo, auditService, notificationsService } =
      setupTransition(order);
    itemRepo.find.mockResolvedValue([item]);

    const result = await service.transition(
      'order-1',
      {
        nextStatus: OrderStatusEnum.PARTIAL,
        backorderedItems: [{ itemId: item.id, backorderedQuantity: '4.000' }],
      },
      buildActor(UserRole.SALES_MANAGER),
    );

    expect(item.status).toBe(OrderItemStatusEnum.BACKORDERED);
    expect(item.backorderedQuantity).toBe('4.000');
    expect(order.status).toBe(OrderStatusEnum.PARTIAL);
    expect(auditService.write).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        action: AuditActionEnum.STATUS_CHANGE,
        fromState: OrderStatusEnum.READY,
        toState: OrderStatusEnum.PARTIAL,
        diff: containing({
          'items.item-1': containing({
            status: {
              from: OrderItemStatusEnum.AVAILABLE,
              to: OrderItemStatusEnum.BACKORDERED,
            },
            backorderedQuantity: { from: '0', to: '4.000' },
          }),
        }),
      }),
    );
    expect(
      notificationsService.collectTransitionNotifications,
    ).toHaveBeenCalledWith(
      expect.anything(),
      order,
      OrderStatusEnum.READY,
      OrderStatusEnum.PARTIAL,
      expect.anything(),
      expect.anything(),
    );
    expect(result.socketAction).toBe('transitioned');
  });

  it('blocks reverse READY transitions for unauthorized roles', async () => {
    const { service } = setupTransition(
      buildOrder({
        status: OrderStatusEnum.READY,
        pickerId: 'picker-1',
      }),
    );

    await expect(
      service.transition(
        'order-1',
        { nextStatus: OrderStatusEnum.IN_COLLECTION },
        buildActor(UserRole.PICKER),
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('blocks READY → IN_COLLECTION on a PAID cash order', async () => {
    const order = buildOrder({
      status: OrderStatusEnum.READY,
      paymentType: PaymentTypeEnum.CASH,
      paymentStatus: PaymentStatusEnum.PAID,
      pickerId: 'picker-1',
    });
    const { service, auditService } = setupTransition(order);

    await expect(
      service.transition(
        'order-1',
        { nextStatus: OrderStatusEnum.IN_COLLECTION },
        buildActor(UserRole.STORE_MANAGER),
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(order.status).toBe(OrderStatusEnum.READY);
    expect(auditService.write).not.toHaveBeenCalled();
  });

  it('blocks READY → PARTIAL on a PAID card order', async () => {
    const order = buildOrder({
      status: OrderStatusEnum.READY,
      paymentType: PaymentTypeEnum.CARD,
      paymentStatus: PaymentStatusEnum.PAID,
    });
    const { service, auditService } = setupTransition(order);

    await expect(
      service.transition(
        'order-1',
        {
          nextStatus: OrderStatusEnum.PARTIAL,
          backorderedItems: [
            { itemId: 'item-1', backorderedQuantity: '1.000' },
          ],
        },
        buildActor(UserRole.SALES_MANAGER),
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(order.status).toBe(OrderStatusEnum.READY);
    expect(auditService.write).not.toHaveBeenCalled();
  });

  it('allows READY → IN_COLLECTION on a PAID bank order', async () => {
    const order = buildOrder({
      status: OrderStatusEnum.READY,
      paymentType: PaymentTypeEnum.BANK_PREPAYMENT,
      paymentStatus: PaymentStatusEnum.PAID,
      pickerId: 'picker-1',
    });
    const { service, auditService } = setupTransition(order);

    await service.transition(
      'order-1',
      { nextStatus: OrderStatusEnum.IN_COLLECTION },
      buildActor(UserRole.STORE_MANAGER),
    );

    expect(order.status).toBe(OrderStatusEnum.IN_COLLECTION);
    expect(order.paymentStatus).toBe(PaymentStatusEnum.PAID);
    expect(auditService.write).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        action: AuditActionEnum.STATUS_CHANGE,
        fromState: OrderStatusEnum.READY,
        toState: OrderStatusEnum.IN_COLLECTION,
      }),
    );
  });

  it('allows READY → COMPLETED on a PAID cash order', async () => {
    const order = buildOrder({
      status: OrderStatusEnum.READY,
      paymentType: PaymentTypeEnum.CASH,
      paymentStatus: PaymentStatusEnum.PAID,
    });
    const { service, auditService } = setupTransition(order);

    await service.transition(
      'order-1',
      { nextStatus: OrderStatusEnum.COMPLETED },
      buildActor(UserRole.STORE_MANAGER),
    );

    expect(order.status).toBe(OrderStatusEnum.COMPLETED);
    expect(order.completedAt).toBeInstanceOf(Date);
    expect(auditService.write).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        action: AuditActionEnum.STATUS_CHANGE,
        fromState: OrderStatusEnum.READY,
        toState: OrderStatusEnum.COMPLETED,
      }),
    );
  });

  it('reverts PARTIAL → IN_COLLECTION while retaining pickerId and BACKORDERED items', async () => {
    const order = buildOrder({
      status: OrderStatusEnum.PARTIAL,
      pickerId: 'picker-1',
    });
    const item = buildItem({
      status: OrderItemStatusEnum.BACKORDERED,
      backorderedQuantity: '2.000',
    });
    const { service, userRepo, auditService } = setupTransition(order);

    const result = await service.transition(
      'order-1',
      { nextStatus: OrderStatusEnum.IN_COLLECTION },
      buildActor(UserRole.STORE_MANAGER),
    );

    expect(order.status).toBe(OrderStatusEnum.IN_COLLECTION);
    expect(order.pickerId).toBe('picker-1');
    expect(userRepo.findOneBy).not.toHaveBeenCalled();
    expect(item.status).toBe(OrderItemStatusEnum.BACKORDERED);
    expect(item.backorderedQuantity).toBe('2.000');
    expect(auditService.write).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        action: AuditActionEnum.STATUS_CHANGE,
        fromState: OrderStatusEnum.PARTIAL,
        toState: OrderStatusEnum.IN_COLLECTION,
        diff: null,
      }),
    );
    expect(result.socketMeta).toEqual({
      previousStatus: OrderStatusEnum.PARTIAL,
      nextStatus: OrderStatusEnum.IN_COLLECTION,
    });
  });

  it('reassigns picker on PARTIAL → IN_COLLECTION when pickerId is provided', async () => {
    const order = buildOrder({
      status: OrderStatusEnum.PARTIAL,
      pickerId: 'picker-1',
    });
    const { service, userRepo } = setupTransition(order);
    userRepo.findOneBy.mockResolvedValue({
      id: 'picker-2',
      role: UserRole.PICKER,
    } as User);

    await service.transition(
      'order-1',
      { nextStatus: OrderStatusEnum.IN_COLLECTION, pickerId: 'picker-2' },
      buildActor(UserRole.ADMIN),
    );

    expect(order.status).toBe(OrderStatusEnum.IN_COLLECTION);
    expect(order.pickerId).toBe('picker-2');
    expect(userRepo.findOneBy).toHaveBeenCalledWith({ id: 'picker-2' });
  });

  it('blocks PARTIAL → IN_COLLECTION for unauthorized roles', async () => {
    const { service } = setupTransition(
      buildOrder({
        status: OrderStatusEnum.PARTIAL,
        pickerId: 'picker-1',
      }),
    );

    await expect(
      service.transition(
        'order-1',
        { nextStatus: OrderStatusEnum.IN_COLLECTION },
        buildActor(UserRole.PICKER),
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('lets the assigned PICKER move IN_COLLECTION → READY', async () => {
    const order = buildOrder({
      status: OrderStatusEnum.IN_COLLECTION,
      pickerId: 'actor-1',
    });
    const { service, itemRepo } = setupTransition(order);
    itemRepo.count.mockResolvedValue(0);

    const result = await service.transition(
      'order-1',
      { nextStatus: OrderStatusEnum.READY },
      buildActor(UserRole.PICKER),
    );

    expect(order.status).toBe(OrderStatusEnum.READY);
    expect(result.socketAction).toBe('transitioned');
    expect(result.socketMeta).toEqual({
      previousStatus: OrderStatusEnum.IN_COLLECTION,
      nextStatus: OrderStatusEnum.READY,
    });
  });

  it('lets the assigned PICKER move IN_COLLECTION → PARTIAL when ≥1 item is BACKORDERED', async () => {
    const order = buildOrder({
      status: OrderStatusEnum.IN_COLLECTION,
      pickerId: 'actor-1',
    });
    const { service, itemRepo } = setupTransition(order);
    itemRepo.count.mockResolvedValue(1);

    const result = await service.transition(
      'order-1',
      { nextStatus: OrderStatusEnum.PARTIAL },
      buildActor(UserRole.PICKER),
    );

    expect(order.status).toBe(OrderStatusEnum.PARTIAL);
    expect(result.socketAction).toBe('transitioned');
  });

  it('lets the assigned PICKER move PARTIAL → READY by resolving arrived backorders', async () => {
    const order = buildOrder({
      status: OrderStatusEnum.PARTIAL,
      pickerId: 'actor-1',
    });
    const item = buildItem({
      status: OrderItemStatusEnum.BACKORDERED,
      backorderedQuantity: '2.000',
    });
    const { service, itemRepo } = setupTransition(order);
    itemRepo.find.mockResolvedValue([item]);

    await service.transition(
      'order-1',
      { nextStatus: OrderStatusEnum.READY, arrivedItemIds: [item.id] },
      buildActor(UserRole.PICKER),
    );

    expect(item.status).toBe(OrderItemStatusEnum.AVAILABLE);
    expect(order.status).toBe(OrderStatusEnum.READY);
  });

  it('rejects a PICKER trying to advance an order they are not assigned to', async () => {
    const { service } = setupTransition(
      buildOrder({
        status: OrderStatusEnum.IN_COLLECTION,
        pickerId: 'picker-2',
      }),
    );

    await expect(
      service.transition(
        'order-1',
        { nextStatus: OrderStatusEnum.READY },
        buildActor(UserRole.PICKER),
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});

function setupPayment(order = buildOrder()) {
  const orderRepo = {
    save: jest.fn((entity: Order) => Promise.resolve(entity)),
  };
  const manager = createManager(
    new Map<unknown, unknown>([[Order, orderRepo]]),
  );
  const dataSource = {
    transaction: jest.fn((cb: (em: typeof manager) => unknown) =>
      Promise.resolve(cb(manager)),
    ),
  };
  const auditService = { write: jest.fn() };
  const queryService = { loadOrderOrFail: jest.fn().mockResolvedValue(order) };
  const notificationsService = {
    collectPaymentMarkedPaidNotifications: jest
      .fn()
      .mockResolvedValue([
        { notificationId: 'n-1', recipientUserIds: ['u-1'] },
      ]),
    collectPaymentUnmarkedNotifications: jest
      .fn()
      .mockResolvedValue([
        { notificationId: 'n-2', recipientUserIds: ['u-2'] },
      ]),
  };
  const service = new OrderPaymentService(
    dataSource as never,
    auditService as never,
    queryService as never,
    notificationsService as never,
    new OrderPaymentPolicy(),
  );

  return { service, order, auditService, notificationsService };
}

describe('OrderPaymentService', () => {
  it('rejects marking an already paid order', async () => {
    const { service } = setupPayment(
      buildOrder({ paymentStatus: PaymentStatusEnum.PAID }),
    );

    await expect(
      service.markPaid('order-1', buildActor(UserRole.ACCOUNTANT)),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects non-accountants for bank-paid orders', async () => {
    const { service } = setupPayment(
      buildOrder({ paymentType: PaymentTypeEnum.BANK_PREPAYMENT }),
    );

    await expect(
      service.markPaid('order-1', buildActor(UserRole.STORE_MANAGER)),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('marks cash/card orders paid for non-picker operational roles when status is READY', async () => {
    const { service, order, auditService, notificationsService } = setupPayment(
      buildOrder({
        paymentType: PaymentTypeEnum.CASH,
        status: OrderStatusEnum.READY,
      }),
    );

    const result = await service.markPaid(
      'order-1',
      buildActor(UserRole.STORE_MANAGER),
    );

    expect(order.paymentStatus).toBe(PaymentStatusEnum.PAID);
    expect(auditService.write).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        action: AuditActionEnum.UPDATE,
        diff: {
          paymentStatus: {
            from: PaymentStatusEnum.UNPAID,
            to: PaymentStatusEnum.PAID,
          },
        },
      }),
    );
    expect(
      notificationsService.collectPaymentMarkedPaidNotifications,
    ).toHaveBeenCalled();
    expect(result.socketAction).toBe('paymentMarkedPaid');
  });

  it('rejects marking a cash/card order paid when status is not READY', async () => {
    const { service } = setupPayment(
      buildOrder({
        paymentType: PaymentTypeEnum.CASH,
        status: OrderStatusEnum.CONFIRMED,
      }),
    );

    await expect(
      service.markPaid('order-1', buildActor(UserRole.STORE_MANAGER)),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('allows marking a bank-paid order PAID at any status (not gated to READY)', async () => {
    const { service, order } = setupPayment(
      buildOrder({
        paymentType: PaymentTypeEnum.BANK_PREPAYMENT,
        status: OrderStatusEnum.DRAFT,
      }),
    );

    await service.markPaid('order-1', buildActor(UserRole.ACCOUNTANT));

    expect(order.paymentStatus).toBe(PaymentStatusEnum.PAID);
  });

  it('unmarkPaid flips PAID → UNPAID and emits paymentMarkedUnpaid', async () => {
    const { service, order, auditService, notificationsService } = setupPayment(
      buildOrder({
        paymentType: PaymentTypeEnum.BANK_PREPAYMENT,
        paymentStatus: PaymentStatusEnum.PAID,
      }),
    );

    const result = await service.unmarkPaid(
      'order-1',
      buildActor(UserRole.ADMIN),
    );

    expect(order.paymentStatus).toBe(PaymentStatusEnum.UNPAID);
    expect(auditService.write).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        action: AuditActionEnum.UPDATE,
        diff: {
          paymentStatus: {
            from: PaymentStatusEnum.PAID,
            to: PaymentStatusEnum.UNPAID,
          },
        },
      }),
    );
    expect(
      notificationsService.collectPaymentUnmarkedNotifications,
    ).toHaveBeenCalled();
    expect(result.socketAction).toBe('paymentMarkedUnpaid');
  });

  it('unmarkPaid rejects an already-unpaid order', async () => {
    const { service } = setupPayment(
      buildOrder({ paymentStatus: PaymentStatusEnum.UNPAID }),
    );

    await expect(
      service.unmarkPaid('order-1', buildActor(UserRole.ADMIN)),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('OrdersQueryService', () => {
  it('projects list rows with filters and backordered item counts', async () => {
    const order = buildOrder({
      customer: { id: 'customer-1', companyName: 'ACME' },
      branch: { id: 'branch-1', name: 'Branch 1', code: 'B1' },
      contract: { id: 'contract-1', contractNumber: 'CN-1' },
      picker: { id: 'picker-1', name: 'Picker' },
    } as Partial<Order>);
    const orderQb = {
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      getManyAndCount: jest.fn().mockResolvedValue([[order], 1]),
    };
    const itemQb = {
      select: jest.fn().mockReturnThis(),
      addSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      groupBy: jest.fn().mockReturnThis(),
      getRawMany: jest
        .fn()
        .mockResolvedValue([{ orderId: 'order-1', count: '2' }]),
    };
    const orderRepo = {
      createQueryBuilder: jest.fn(() => orderQb),
    };
    const dataSource = {
      getRepository: jest.fn(() => ({
        createQueryBuilder: jest.fn(() => itemQb),
      })),
      manager: {},
    };
    const service = new OrdersQueryService(
      dataSource as never,
      orderRepo as never,
      { findForEntity: jest.fn() } as never,
    );

    const response = await service.findAll({
      statuses: [OrderStatusEnum.DRAFT, OrderStatusEnum.CONFIRMED],
      branchId: 'branch-1',
      search: ' ACME ',
      page: 2,
      limit: 10,
    });

    expect(orderQb.andWhere).toHaveBeenCalledWith(
      'order.status IN (:...statuses)',
      { statuses: [OrderStatusEnum.DRAFT, OrderStatusEnum.CONFIRMED] },
    );
    expect(orderQb.andWhere).toHaveBeenCalledWith(
      'order.branchId = :branchId',
      { branchId: 'branch-1' },
    );
    expect(orderQb.andWhere).toHaveBeenCalledWith(
      '(' +
        'CAST(order.id AS text) ILIKE :search OR ' +
        'order.code ILIKE :search OR ' +
        'customer.companyName ILIKE :search OR ' +
        'customer.tin ILIKE :search OR ' +
        'customer.sapId ILIKE :search' +
        ')',
      { search: '%ACME%' },
    );
    expect(orderQb.skip).toHaveBeenCalledWith(10);
    expect(orderQb.take).toHaveBeenCalledWith(10);
    expect(response.data[0]).toEqual(
      expect.objectContaining({
        id: 'order-1',
        customer: { id: 'customer-1', companyName: 'ACME' },
        branch: { id: 'branch-1', name: 'Branch 1', code: 'B1' },
        contract: { id: 'contract-1', contractNumber: 'CN-1' },
        picker: { id: 'picker-1', name: 'Picker' },
        backorderedItemsCount: 2,
      }),
    );
    expect(response.data[0]).not.toHaveProperty('salesManager');
    expect(response.meta).toEqual({
      page: 2,
      limit: 10,
      total: 1,
      totalPages: 1,
    });
  });
});

describe('OrdersService facade', () => {
  it('does not dispatch socket or notifications for unchanged mutations', async () => {
    const order = buildOrder();
    const queryService = { findOne: jest.fn().mockResolvedValue(order) };
    const detailsMutationService = {
      updateDetails: jest.fn().mockResolvedValue({
        orderId: order.id,
        changed: false,
        notifyResults: [],
      }),
    };
    const realtimeService = { emitOrderChange: jest.fn() };
    const notificationsService = { dispatch: jest.fn() };
    const service = new OrdersService(
      queryService as never,
      {} as never,
      detailsMutationService as never,
      {} as never,
      {} as never,
      realtimeService as never,
      notificationsService as never,
      {} as never,
      {} as never,
      {} as never,
    );

    await service.updateDetails(
      order.id,
      { endDate: order.endDate.toISOString() },
      buildActor(),
    );

    expect(realtimeService.emitOrderChange).not.toHaveBeenCalled();
    expect(notificationsService.dispatch).not.toHaveBeenCalled();
    expect(queryService.findOne).toHaveBeenCalledWith(order.id);
  });

  it('dispatches realtime before notification fan-out after changed mutations', async () => {
    const order = buildOrder();
    const queryService = { findOne: jest.fn().mockResolvedValue(order) };
    const detailsMutationService = {
      addItem: jest.fn().mockResolvedValue({
        orderId: order.id,
        changed: true,
        socketAction: 'itemAdded',
        notifyResults: [{ notificationId: 'n-1', recipientUserIds: ['u-1'] }],
      }),
    };
    const realtimeService = { emitOrderChange: jest.fn() };
    const notificationsService = { dispatch: jest.fn() };
    const actor = buildActor();
    const service = new OrdersService(
      queryService as never,
      {} as never,
      detailsMutationService as never,
      {} as never,
      {} as never,
      realtimeService as never,
      notificationsService as never,
      {} as never,
      {} as never,
      {} as never,
    );

    await service.addItem(
      order.id,
      { productId: 'product-1', quantity: '1.000' },
      actor,
    );

    expect(realtimeService.emitOrderChange).toHaveBeenCalledWith(
      order.id,
      'itemAdded',
      actor,
      undefined,
    );
    expect(notificationsService.dispatch).toHaveBeenCalledWith([
      { notificationId: 'n-1', recipientUserIds: ['u-1'] },
    ]);
    expect(
      realtimeService.emitOrderChange.mock.invocationCallOrder[0],
    ).toBeLessThan(notificationsService.dispatch.mock.invocationCallOrder[0]);
  });
});
