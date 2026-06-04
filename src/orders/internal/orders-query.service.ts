import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import * as XLSX from 'xlsx';
import { DataSource, Repository, SelectQueryBuilder } from 'typeorm';

import {
  AuditEntityTypeEnum,
  OrderItemStatusEnum,
  OrderStatusEnum,
} from '@common/enums';
import { PaginatedResponse } from '@common/interfaces';
import { UNIT_LABELS } from '@common/constants';
import { applyProductSearch, buildPaginatedResponse } from '@common/utils';

import { AuditLog } from '../../audit/entities';
import { AuditService } from '../../audit/audit.service';
import { Cart } from '../../carts/entities';
import {
  BackorderProductGroupDto,
  ExportBackorderItemsQueryDto,
  ListBackorderItemsQueryDto,
  ListOrdersQueryDto,
  OrderListItemDto,
} from '../dto';
import { Order, OrderItem } from '../entities';

const LIVE_BACKORDER_ORDER_STATUSES = [
  OrderStatusEnum.CONFIRMED,
  OrderStatusEnum.IN_COLLECTION,
  OrderStatusEnum.PARTIAL,
];

@Injectable()
export class OrdersQueryService {
  constructor(
    @InjectDataSource()
    private readonly dataSource: DataSource,
    @InjectRepository(Order)
    private readonly ordersRepository: Repository<Order>,
    private readonly auditService: AuditService,
  ) {}

  async findAll(
    query: ListOrdersQueryDto,
  ): Promise<PaginatedResponse<OrderListItemDto>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const qb = this.ordersRepository
      .createQueryBuilder('order')
      .leftJoinAndSelect('order.customer', 'customer')
      .leftJoinAndSelect('order.contract', 'contract')
      .leftJoinAndSelect('order.branch', 'branch')
      .leftJoinAndSelect('order.picker', 'picker')
      .orderBy('order.updatedAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    if (query.statuses && query.statuses.length > 0) {
      qb.andWhere('order.status IN (:...statuses)', {
        statuses: query.statuses,
      });
    }
    if (query.branchId) {
      qb.andWhere('order.branchId = :branchId', { branchId: query.branchId });
    }
    if (query.customerId) {
      qb.andWhere('order.customerId = :customerId', {
        customerId: query.customerId,
      });
    }
    if (query.salesManagerId) {
      qb.andWhere('order.salesManagerId = :salesManagerId', {
        salesManagerId: query.salesManagerId,
      });
    }
    if (query.paymentStatus) {
      qb.andWhere('order.paymentStatus = :paymentStatus', {
        paymentStatus: query.paymentStatus,
      });
    }
    if (query.paymentType) {
      qb.andWhere('order.paymentType = :paymentType', {
        paymentType: query.paymentType,
      });
    }
    if (query.deliveryType) {
      qb.andWhere('order.deliveryType = :deliveryType', {
        deliveryType: query.deliveryType,
      });
    }
    if (query.from) {
      qb.andWhere('order.completedAt >= :from', { from: query.from });
    }
    if (query.to) {
      qb.andWhere('order.completedAt <= :to', { to: query.to });
    }
    const search = query.search?.trim();
    if (search) {
      qb.andWhere(
        '(' +
          'CAST(order.id AS text) ILIKE :search OR ' +
          'order.code ILIKE :search OR ' +
          'customer.companyName ILIKE :search OR ' +
          'customer.tin ILIKE :search OR ' +
          'customer.sapId ILIKE :search' +
          ')',
        { search: `%${search}%` },
      );
    }

    const [orders, total] = await qb.getManyAndCount();

    const orderIds = orders.map((o) => o.id);
    const [backorderedCounts, cartsCounts] = await Promise.all([
      this.countBackorderedItems(orderIds),
      this.countCarts(orderIds),
    ]);

    const data = orders.map((order) =>
      this.toListItem(
        order,
        backorderedCounts.get(order.id) ?? 0,
        cartsCounts.get(order.id) ?? 0,
      ),
    );

    return buildPaginatedResponse(data, total, { page, limit });
  }

  async findBackorderedItems(
    query: ListBackorderItemsQueryDto,
  ): Promise<PaginatedResponse<BackorderProductGroupDto>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;
    const search = query.search?.trim();

    // Q1 — count distinct products matching filters + search
    const countBase = this.createBackorderedItemsBaseQuery(query);
    if (search) applyProductSearch(countBase, search);
    const countSubQb = countBase
      .select('item.productId', 'productId')
      .groupBy('item.productId');

    const countRow = await this.dataSource
      .createQueryBuilder()
      .select('COUNT(*)', 'count')
      .from(`(${countSubQb.getQuery()})`, 'sub')
      .setParameters(countSubQb.getParameters())
      .getRawOne<{ count: string }>();
    const total = Number.parseInt(countRow?.count ?? '0', 10);

    // Q2 — paginated product IDs, ordered by score (when search) or sku
    const pageBase = this.createBackorderedItemsBaseQuery(query);
    let scoreExpr: string | null = null;
    if (search) {
      ({ scoreExpr } = applyProductSearch(pageBase, search));
    }

    const productPageQb = pageBase
      .select('item.productId', 'productId')
      .addSelect('product.sku', 'sku')
      .groupBy('item.productId')
      .addGroupBy('product.sku');

    if (scoreExpr) {
      productPageQb
        .addSelect(`MAX(${scoreExpr})`, 'score')
        .orderBy('score', 'DESC', 'NULLS LAST')
        .addOrderBy('product.sku', 'ASC');
    } else {
      productPageQb.orderBy('product.sku', 'ASC');
    }

    const productRows = await productPageQb
      .limit(limit)
      .offset(skip)
      .getRawMany<{ productId: string; sku: string }>();

    const productIds = productRows.map((row) => row.productId);
    if (productIds.length === 0) {
      return buildPaginatedResponse([], total, { page, limit });
    }

    // Q3 — full detail for the product IDs on this page
    const detailBase = this.createBackorderedItemsBaseQuery(query, true);
    if (search) applyProductSearch(detailBase, search);
    const items = await detailBase
      .andWhere('item.productId IN (:...productIds)', { productIds })
      .orderBy('product.sku', 'ASC')
      .addOrderBy('ord.code', 'ASC', 'NULLS LAST')
      .getMany();

    const grouped = new Map<string, OrderItem[]>();
    for (const item of items) {
      const existing = grouped.get(item.productId) ?? [];
      existing.push(item);
      grouped.set(item.productId, existing);
    }

    const data = productRows.map((row) => {
      const productItems = grouped.get(row.productId) ?? [];
      const product = productItems[0].product;

      return {
        product: {
          id: product.id,
          name: product.name,
          sku: product.sku,
          unit: product.unit,
          brand: product.brand,
          barcode: product.barcode,
        },
        totalBackorderedQuantity: productItems.reduce(
          (sum, item) => sum + Number(item.backorderedQuantity),
          0,
        ),
        orders: productItems.map((item) => ({
          itemId: item.id,
          orderId: item.order.id,
          orderCode: item.order.code,
          orderStatus: item.order.status,
          endDate: item.order.endDate,
          branch: {
            id: item.order.branch.id,
            name: item.order.branch.name,
            code: item.order.branch.code,
          },
          customer: {
            id: item.order.customer.id,
            companyName: item.order.customer.companyName,
          },
          quantity: item.quantity,
          backorderedQuantity: item.backorderedQuantity,
          etaAt: item.etaAt,
        })),
      };
    });

    return buildPaginatedResponse(data, total, { page, limit });
  }

  async exportBackorderedItemsToXlsx(
    query: ExportBackorderItemsQueryDto,
  ): Promise<Buffer> {
    const base = this.createBackorderedItemsBaseQuery(query, true);
    if (query.search?.trim()) applyProductSearch(base, query.search.trim());

    const items = await base
      .orderBy('product.sku', 'ASC')
      .addOrderBy('ord.code', 'ASC', 'NULLS LAST')
      .getMany();

    const seen: string[] = [];
    const grouped = new Map<string, OrderItem[]>();
    for (const item of items) {
      if (!grouped.has(item.productId)) {
        seen.push(item.productId);
        grouped.set(item.productId, []);
      }
      grouped.get(item.productId).push(item);
    }

    const lang = query.lang as 'uz' | 'ru';
    const h = {
      name: lang === 'uz' ? 'Nomi' : 'Наименование',
      barcode: lang === 'uz' ? 'Barkod' : 'Баркод',
      qty: lang === 'uz' ? 'Dozakaz miqdori' : 'Кол-во заказа',
    };

    const rows = seen.map((productId) => {
      const group = grouped.get(productId);
      const product = group[0].product;
      const totalQty = group.reduce(
        (sum, item) => sum + Number(item.backorderedQuantity),
        0,
      );
      const unit = UNIT_LABELS[lang][product.unit] ?? product.unit;
      return {
        [h.name]: product.name[lang] ?? '',
        SKU: product.sku,
        [h.barcode]: product.barcode ?? '',
        [h.qty]: `${totalQty} ${unit}`,
      };
    });

    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [
      { wch: 40 }, // name
      { wch: 20 }, // SKU
      { wch: 18 }, // barcode
      { wch: 20 }, // qty
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Backorders');
    return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
  }

  async countBackorderedItems(
    orderIds: string[],
  ): Promise<Map<string, number>> {
    if (orderIds.length === 0) {
      return new Map();
    }
    const rows = await this.dataSource
      .getRepository(OrderItem)
      .createQueryBuilder('item')
      .select('item.orderId', 'orderId')
      .addSelect('COUNT(*)', 'count')
      .where('item.orderId IN (:...orderIds)', { orderIds })
      .andWhere('item.status = :status', {
        status: OrderItemStatusEnum.BACKORDERED,
      })
      .andWhere('item.deletedAt IS NULL')
      .groupBy('item.orderId')
      .getRawMany<{ orderId: string; count: string }>();

    return new Map(rows.map((r) => [r.orderId, Number.parseInt(r.count, 10)]));
  }

  async countCarts(orderIds: string[]): Promise<Map<string, number>> {
    if (orderIds.length === 0) {
      return new Map();
    }
    const rows = await this.dataSource
      .getRepository(Cart)
      .createQueryBuilder('cart')
      .select('cart.orderId', 'orderId')
      .addSelect('COUNT(*)', 'count')
      .where('cart.orderId IN (:...orderIds)', { orderIds })
      .groupBy('cart.orderId')
      .getRawMany<{ orderId: string; count: string }>();

    return new Map(rows.map((r) => [r.orderId, Number.parseInt(r.count, 10)]));
  }

  toListItem(
    order: Order,
    backorderedItemsCount: number,
    cartsCount: number,
  ): OrderListItemDto {
    return {
      id: order.id,
      code: order.code,
      status: order.status,
      customer: {
        id: order.customer.id,
        companyName: order.customer.companyName,
      },
      branch: {
        id: order.branch.id,
        name: order.branch.name,
        code: order.branch.code,
      },
      contract: {
        id: order.contract.id,
        contractNumber: order.contract.contractNumber,
      },
      picker: order.picker
        ? { id: order.picker.id, name: order.picker.name }
        : null,
      endDate: order.endDate,
      completedAt: order.completedAt,
      paymentType: order.paymentType,
      paymentStatus: order.paymentStatus,
      deliveryType: order.deliveryType,
      notes: order.notes,
      createdAt: order.createdAt,
      updatedAt: order.updatedAt,
      totalAmount: order.totalAmount,
      backorderedItemsCount,
      cartsCount,
    };
  }

  async findOneAsListItem(orderId: string): Promise<OrderListItemDto> {
    const order = await this.findOne(orderId);
    const [backorderCounts, cartsCounts] = await Promise.all([
      this.countBackorderedItems([orderId]),
      this.countCarts([orderId]),
    ]);
    return this.toListItem(
      order,
      backorderCounts.get(orderId) ?? 0,
      cartsCounts.get(orderId) ?? 0,
    );
  }

  async findOne(id: string): Promise<Order> {
    const order = await this.ordersRepository
      .createQueryBuilder('order')
      .leftJoinAndSelect('order.customer', 'customer')
      .leftJoinAndSelect('order.contract', 'contract')
      .leftJoinAndSelect('order.branch', 'branch')
      .leftJoinAndSelect('order.salesManager', 'salesManager')
      .leftJoinAndSelect('order.picker', 'picker')
      .leftJoinAndSelect('order.items', 'items', 'items.deletedAt IS NULL')
      .leftJoinAndSelect('items.product', 'product')
      .leftJoinAndSelect('order.carts', 'carts')
      .where('order.id = :id', { id })
      .orderBy('items.createdAt', 'ASC')
      .addOrderBy('carts.cartNumber', 'ASC')
      .getOne();
    if (!order) {
      throw new NotFoundException(`Order ${id} was not found`);
    }
    return order;
  }

  async loadOrderOrFail(id: string): Promise<Order> {
    const order = await this.ordersRepository.findOne({ where: { id } });
    if (!order) {
      throw new NotFoundException(`Order ${id} was not found`);
    }
    return order;
  }

  async findAuditLog(id: string): Promise<AuditLog[]> {
    await this.findOne(id);
    return this.auditService.findForEntity(
      this.dataSource.manager,
      AuditEntityTypeEnum.ORDER,
      id,
    );
  }

  private createBackorderedItemsBaseQuery(
    query: ListBackorderItemsQueryDto,
    selectRelations = false,
  ): SelectQueryBuilder<OrderItem> {
    const qb = this.dataSource
      .getRepository(OrderItem)
      .createQueryBuilder('item');

    if (selectRelations) {
      qb.innerJoinAndSelect('item.order', 'ord')
        .innerJoinAndSelect('item.product', 'product')
        .innerJoinAndSelect('ord.customer', 'customer')
        .innerJoinAndSelect('ord.branch', 'branch');
    } else {
      qb.innerJoin('item.order', 'ord').innerJoin('item.product', 'product');
    }

    qb.where('item.status = :backorderedStatus', {
      backorderedStatus: OrderItemStatusEnum.BACKORDERED,
    })
      .andWhere('item.deletedAt IS NULL')
      .andWhere('ord.status IN (:...liveStatuses)', {
        liveStatuses: LIVE_BACKORDER_ORDER_STATUSES,
      });

    if (query.branchId) {
      qb.andWhere('ord.branchId = :branchId', { branchId: query.branchId });
    }

    return qb;
  }
}
