import { Injectable } from '@nestjs/common';

import { AuthenticatedUser, PaginatedResponse } from '@common/interfaces';

import { AuditLog } from '../audit/entities';

import {
  AvgCheckDeclineDto,
  BackorderProductGroupDto,
  ChurnedCustomerDto,
  CreateOrderDto,
  CreateOrderItemDto,
  CustomerRetentionPaginationQueryDto,
  EngagementRankingDto,
  EngagementRankingQueryDto,
  ExportBackorderItemsQueryDto,
  ListBackorderItemsQueryDto,
  ListOrdersQueryDto,
  OrderListItemDto,
  ProductSalesByCategoryDto,
  ProductSalesByCategoryQueryDto,
  ProductSalesByProductDto,
  ProductSalesByProductQueryDto,
  StatsLateResponseDto,
  StatsPerStatusDurationsResponseDto,
  StatsQueryDto,
  StatsTotalsResponseDto,
  TransitionOrderDto,
  UpdateOrderDetailsDto,
  UpdateOrderItemDto,
} from './dto';
import { AttachCartDto } from '../carts/dto';

import { Order } from './entities';
import {
  CustomerRetentionService,
  OrderCartsMutationService,
  OrderCreationService,
  OrderDetailsMutationService,
  OrderMutationResult,
  OrderNotificationsService,
  OrderPaymentService,
  OrderRealtimeService,
  OrderStatsService,
  OrderTransitionService,
  OrdersQueryService,
  ProductSalesService,
} from './internal';

@Injectable()
export class OrdersService {
  constructor(
    private readonly queryService: OrdersQueryService,
    private readonly creationService: OrderCreationService,
    private readonly detailsMutationService: OrderDetailsMutationService,
    private readonly transitionService: OrderTransitionService,
    private readonly paymentService: OrderPaymentService,
    private readonly cartsMutationService: OrderCartsMutationService,
    private readonly realtimeService: OrderRealtimeService,
    private readonly notificationsService: OrderNotificationsService,
    private readonly statsService: OrderStatsService,
    private readonly customerRetentionService: CustomerRetentionService,
    private readonly productSalesService: ProductSalesService,
  ) {}

  async create(dto: CreateOrderDto, actor: AuthenticatedUser): Promise<Order> {
    const result = await this.creationService.create(dto, actor);
    await this.completeMutation(result, actor);
    return this.queryService.findOne(result.orderId);
  }

  findAll(
    query: ListOrdersQueryDto,
  ): Promise<PaginatedResponse<OrderListItemDto>> {
    return this.queryService.findAll(query);
  }

  findBackorderedItems(
    query: ListBackorderItemsQueryDto,
  ): Promise<PaginatedResponse<BackorderProductGroupDto>> {
    return this.queryService.findBackorderedItems(query);
  }

  exportBackorderedItems(query: ExportBackorderItemsQueryDto): Promise<Buffer> {
    return this.queryService.exportBackorderedItemsToXlsx(query);
  }

  findOne(id: string): Promise<Order> {
    return this.queryService.findOne(id);
  }

  findAuditLog(id: string): Promise<AuditLog[]> {
    return this.queryService.findAuditLog(id);
  }

  getStatsTotals(query: StatsQueryDto): Promise<StatsTotalsResponseDto> {
    return this.statsService.getTotals(query);
  }

  getStatsPerStatusDurations(
    query: StatsQueryDto,
  ): Promise<StatsPerStatusDurationsResponseDto> {
    return this.statsService.getPerStatusDurations(query);
  }

  getStatsLate(query: StatsQueryDto): Promise<StatsLateResponseDto> {
    return this.statsService.getLate(query);
  }

  getChurnedCustomers(
    query: CustomerRetentionPaginationQueryDto,
  ): Promise<PaginatedResponse<ChurnedCustomerDto>> {
    return this.customerRetentionService.getChurned(query);
  }

  getAvgCheckDecline(
    query: CustomerRetentionPaginationQueryDto,
  ): Promise<PaginatedResponse<AvgCheckDeclineDto>> {
    return this.customerRetentionService.getAvgCheckDecline(query);
  }

  getEngagementRanking(
    query: EngagementRankingQueryDto,
  ): Promise<PaginatedResponse<EngagementRankingDto>> {
    return this.customerRetentionService.getEngagementRanking(query);
  }

  getProductSalesByProduct(
    query: ProductSalesByProductQueryDto,
  ): Promise<PaginatedResponse<ProductSalesByProductDto>> {
    return this.productSalesService.getByProduct(query);
  }

  getProductSalesByCategory(
    query: ProductSalesByCategoryQueryDto,
  ): Promise<PaginatedResponse<ProductSalesByCategoryDto>> {
    return this.productSalesService.getByCategory(query);
  }

  async updateDetails(
    id: string,
    dto: UpdateOrderDetailsDto,
    actor: AuthenticatedUser,
  ): Promise<Order> {
    const result = await this.detailsMutationService.updateDetails(
      id,
      dto,
      actor,
    );
    await this.completeMutation(result, actor);
    return this.queryService.findOne(id);
  }

  async addItem(
    id: string,
    dto: CreateOrderItemDto,
    actor: AuthenticatedUser,
  ): Promise<Order> {
    const result = await this.detailsMutationService.addItem(id, dto, actor);
    await this.completeMutation(result, actor);
    return this.queryService.findOne(id);
  }

  async transition(
    id: string,
    dto: TransitionOrderDto,
    actor: AuthenticatedUser,
  ): Promise<Order> {
    const result = await this.transitionService.transition(id, dto, actor);
    await this.completeMutation(result, actor);
    return this.queryService.findOne(id);
  }

  async markPaid(id: string, actor: AuthenticatedUser): Promise<Order> {
    const result = await this.paymentService.markPaid(id, actor);
    await this.completeMutation(result, actor);
    return this.queryService.findOne(id);
  }

  async unmarkPaid(id: string, actor: AuthenticatedUser): Promise<Order> {
    const result = await this.paymentService.unmarkPaid(id, actor);
    await this.completeMutation(result, actor);
    return this.queryService.findOne(id);
  }

  async updateItem(
    orderId: string,
    itemId: string,
    dto: UpdateOrderItemDto,
    actor: AuthenticatedUser,
  ): Promise<Order> {
    const result = await this.detailsMutationService.updateItem(
      orderId,
      itemId,
      dto,
      actor,
    );
    await this.completeMutation(result, actor);
    return this.queryService.findOne(orderId);
  }

  async deleteItem(
    orderId: string,
    itemId: string,
    actor: AuthenticatedUser,
  ): Promise<Order> {
    const result = await this.detailsMutationService.deleteItem(
      orderId,
      itemId,
      actor,
    );
    await this.completeMutation(result, actor);
    return this.queryService.findOne(orderId);
  }

  async attachCart(
    orderId: string,
    dto: AttachCartDto,
    actor: AuthenticatedUser,
  ): Promise<Order> {
    const result = await this.cartsMutationService.attach(orderId, dto, actor);
    await this.completeMutation(result, actor);
    return this.queryService.findOne(orderId);
  }

  async detachCart(
    orderId: string,
    cartId: string,
    actor: AuthenticatedUser,
  ): Promise<Order> {
    const result = await this.cartsMutationService.detach(
      orderId,
      cartId,
      actor,
    );
    await this.completeMutation(result, actor);
    return this.queryService.findOne(orderId);
  }

  private async completeMutation(
    result: OrderMutationResult,
    actor: AuthenticatedUser,
  ): Promise<void> {
    if (!result.changed) {
      return;
    }

    if (result.socketAction) {
      await this.realtimeService.emitOrderChange(
        result.orderId,
        result.socketAction,
        actor,
        result.socketMeta,
      );
    }

    await this.notificationsService.dispatch(result.notifyResults);
  }
}
