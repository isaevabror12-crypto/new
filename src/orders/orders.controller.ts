import {
  Get,
  Body,
  Post,
  Param,
  Patch,
  Query,
  Delete,
  HttpStatus,
  Controller,
  ParseUUIDPipe,
  Res,
  StreamableFile,
} from '@nestjs/common';
import {
  ApiTags,
  ApiParam,
  ApiOperation,
  ApiBearerAuth,
  ApiProduces,
} from '@nestjs/swagger';
import type { Response } from 'express';

import { CurrentUser } from '../auth/decorators';
import { Roles } from '../auth/decorators';
import { AuthenticatedUser } from '@common/interfaces';
import { UserRole } from '@common/enums';
import { ApiCustomResponse } from '../common/decorators';

import { AttachCartDto } from '../carts/dto';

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
import { Order } from './entities';
import { OrdersService } from './orders.service';

@ApiTags('Orders')
@ApiBearerAuth()
@Controller('orders')
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Roles(
    UserRole.ADMIN,
    UserRole.SALES_MANAGER,
    UserRole.STORE_MANAGER,
    UserRole.SCM,
    UserRole.ACCOUNTANT,
  )
  @ApiOperation({
    summary: 'Create an order (any role except picker and basic)',
  })
  @ApiCustomResponse({
    model: Order,
    status: HttpStatus.CREATED,
    badRequest: true,
    unauthorized: true,
    forbidden: true,
    notFound: 'Customer, branch, or product not found',
  })
  @Post()
  create(
    @Body() createOrderDto: CreateOrderDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.ordersService.create(createOrderDto, user);
  }

  @ApiOperation({ summary: 'List orders (Kanban feed)' })
  @ApiCustomResponse({
    model: OrderListItemDto,
    isPaginated: true,
    unauthorized: true,
  })
  @Get()
  findAll(@Query() query: ListOrdersQueryDto) {
    return this.ordersService.findAll(query);
  }

  @Roles(UserRole.ADMIN, UserRole.SCM)
  @ApiOperation({ summary: 'Backordered items grouped by product (SCM queue)' })
  @ApiCustomResponse({
    model: BackorderProductGroupDto,
    isPaginated: true,
    unauthorized: true,
    forbidden: true,
  })
  @Get('backorder-items')
  findBackorderedItems(@Query() query: ListBackorderItemsQueryDto) {
    return this.ordersService.findBackorderedItems(query);
  }

  @Roles(UserRole.ADMIN, UserRole.SCM)
  @ApiOperation({
    summary:
      'Export backorder queue as XLSX. One row per product: Nomi, SKU, Barkod, Dozakaz miqdori, Buyurtmalar (order codes).',
  })
  @ApiProduces(
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  )
  @ApiCustomResponse({ unauthorized: true, forbidden: true })
  @Get('backorder-items/export')
  async exportBackorderedItems(
    @Query() query: ExportBackorderItemsQueryDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const buffer = await this.ordersService.exportBackorderedItems(query);
    res.set({
      'Content-Type':
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': 'attachment; filename="backorders.xlsx"',
    });
    return new StreamableFile(buffer);
  }

  @Roles(UserRole.ADMIN, UserRole.SALES_MANAGER, UserRole.ACCOUNTANT)
  @ApiOperation({
    summary:
      'Order statistics — headline totals (count, average paid amount, items/order, completion time). createdAt-windowed.',
  })
  @ApiCustomResponse({
    model: StatsTotalsResponseDto,
    unauthorized: true,
    forbidden: true,
  })
  @Get('stats/totals')
  getStatsTotals(@Query() query: StatsQueryDto) {
    return this.ordersService.getStatsTotals(query);
  }

  @Roles(UserRole.ADMIN, UserRole.SALES_MANAGER, UserRole.ACCOUNTANT)
  @ApiOperation({
    summary:
      'Order statistics — average seconds spent in each non-terminal status (DRAFT/CONFIRMED/IN_COLLECTION/PARTIAL/READY).',
  })
  @ApiCustomResponse({
    model: StatsPerStatusDurationsResponseDto,
    unauthorized: true,
    forbidden: true,
  })
  @Get('stats/per-status-durations')
  getStatsPerStatusDurations(@Query() query: StatsQueryDto) {
    return this.ordersService.getStatsPerStatusDurations(query);
  }

  @Roles(UserRole.ADMIN, UserRole.SALES_MANAGER, UserRole.ACCOUNTANT)
  @ApiOperation({
    summary:
      'Order statistics — completedLateCount + completedTotalCount (period-scoped) and currentlyOverdueCount + currentlyActiveCount (live snapshot, ignores range).',
  })
  @ApiCustomResponse({
    model: StatsLateResponseDto,
    unauthorized: true,
    forbidden: true,
  })
  @Get('stats/late')
  getStatsLate(@Query() query: StatsQueryDto) {
    return this.ordersService.getStatsLate(query);
  }

  @Roles(UserRole.ADMIN, UserRole.SALES_MANAGER, UserRole.SCM)
  @ApiOperation({
    summary:
      'Customer retention — customers who placed at least one non-cancelled order last calendar month (Asia/Tashkent) and zero this month so far.',
  })
  @ApiCustomResponse({
    model: ChurnedCustomerDto,
    isPaginated: true,
    unauthorized: true,
    forbidden: true,
  })
  @Get('stats/customer-retention/churned')
  getChurnedCustomers(@Query() query: CustomerRetentionPaginationQueryDto) {
    return this.ordersService.getChurnedCustomers(query);
  }

  @Roles(UserRole.ADMIN, UserRole.SALES_MANAGER, UserRole.SCM)
  @ApiOperation({
    summary:
      'Customer retention — customers whose average order amount this calendar month is lower than last (Asia/Tashkent). Sorted by largest drop first.',
  })
  @ApiCustomResponse({
    model: AvgCheckDeclineDto,
    isPaginated: true,
    unauthorized: true,
    forbidden: true,
  })
  @Get('stats/customer-retention/avg-check-decline')
  getAvgCheckDecline(@Query() query: CustomerRetentionPaginationQueryDto) {
    return this.ordersService.getAvgCheckDecline(query);
  }

  @Roles(UserRole.ADMIN, UserRole.SALES_MANAGER, UserRole.SCM)
  @ApiOperation({
    summary:
      'Customer retention — engagement ranking by averageDaysBetweenOrders (lower = more frequent). Defaults to last 90 days when from/to are omitted.',
  })
  @ApiCustomResponse({
    model: EngagementRankingDto,
    isPaginated: true,
    unauthorized: true,
    forbidden: true,
  })
  @Get('stats/customer-retention/engagement-ranking')
  getEngagementRanking(@Query() query: EngagementRankingQueryDto) {
    return this.ordersService.getEngagementRanking(query);
  }

  @Roles(UserRole.ADMIN, UserRole.SALES_MANAGER, UserRole.SCM)
  @ApiOperation({
    summary:
      'Product sales — paginated product ranking by unitsSold (then revenueUzs). Scope: non-draft, non-cancelled orders. Filters: from/to (createdAt), branchId, customerId, category, uncategorized. Defaults to last 90 days when from/to are omitted. Includes BACKORDERED units (demand view).',
  })
  @ApiCustomResponse({
    model: ProductSalesByProductDto,
    isPaginated: true,
    badRequest: '`category` and `uncategorized=true` are mutually exclusive',
    unauthorized: true,
    forbidden: true,
  })
  @Get('stats/product-sales/by-product')
  getProductSalesByProduct(@Query() query: ProductSalesByProductQueryDto) {
    return this.ordersService.getProductSalesByProduct(query);
  }

  @Roles(UserRole.ADMIN, UserRole.SALES_MANAGER, UserRole.SCM)
  @ApiOperation({
    summary:
      'Product sales — paginated category ranking by revenueUzs (units are heterogeneous across categories). Scope: non-draft, non-cancelled orders. Filters: from/to, branchId, customerId. Defaults to last 90 days. Categories with NULL value surface as a row with category=null ("Uncategorized").',
  })
  @ApiCustomResponse({
    model: ProductSalesByCategoryDto,
    isPaginated: true,
    unauthorized: true,
    forbidden: true,
  })
  @Get('stats/product-sales/by-category')
  getProductSalesByCategory(@Query() query: ProductSalesByCategoryQueryDto) {
    return this.ordersService.getProductSalesByCategory(query);
  }

  @ApiOperation({ summary: 'Get order detail (Kanban order detail pane)' })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiCustomResponse({
    model: Order,
    badRequest: 'Invalid id format',
    unauthorized: true,
    notFound: true,
  })
  @Get(':id')
  findOne(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.ordersService.findOne(id);
  }

  @ApiOperation({
    summary: 'Get the audit log for a single order (status-change timeline)',
  })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiCustomResponse({
    badRequest: 'Invalid id format',
    unauthorized: true,
    notFound: true,
  })
  @Get(':id/logs')
  findLogs(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.ordersService.findAuditLog(id);
  }

  @Roles(UserRole.ADMIN, UserRole.SALES_MANAGER, UserRole.STORE_MANAGER)
  @ApiOperation({
    summary:
      'Edit order details (DRAFT / CONFIRMED / IN_COLLECTION / PARTIAL / READY)',
  })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiCustomResponse({
    model: Order,
    badRequest: true,
    unauthorized: true,
    forbidden: true,
    notFound: true,
  })
  @Patch(':id/details')
  updateDetails(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateOrderDetailsDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.ordersService.updateDetails(id, dto, user);
  }

  @ApiOperation({
    summary: 'Transition an order to the next status (Kanban drag)',
  })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiCustomResponse({
    model: Order,
    status: HttpStatus.CREATED,
    badRequest: 'Illegal transition or missing side-effect payload',
    unauthorized: true,
    forbidden: 'Role is not allowed to perform this transition',
    notFound: true,
  })
  @Post(':id/transitions')
  transition(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() transitionDto: TransitionOrderDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.ordersService.transition(id, transitionDto, user);
  }

  @Roles(
    UserRole.ADMIN,
    UserRole.SALES_MANAGER,
    UserRole.STORE_MANAGER,
    UserRole.SCM,
    UserRole.ACCOUNTANT,
  )
  @ApiOperation({
    summary:
      'Mark an order as PAID. Required before READY → COMPLETED for every order. ' +
      'Bank-paid orders (BANK_PREPAYMENT / BANK_POST_PAYMENT) can only be marked PAID by ADMIN or ACCOUNTANT; ' +
      'cash/card orders can be marked PAID by any role except PICKER and BASIC.',
  })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiCustomResponse({
    model: Order,
    status: HttpStatus.CREATED,
    badRequest: 'Order is already marked PAID',
    unauthorized: true,
    forbidden:
      'Role is not allowed to mark this paymentType PAID (e.g. STORE_MANAGER cannot mark a bank-paid order PAID)',
    notFound: true,
  })
  @Post(':id/mark-paid')
  markPaid(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.ordersService.markPaid(id, user);
  }

  @Roles(UserRole.ADMIN)
  @ApiOperation({
    summary:
      'Unmark a PAID order back to UNPAID (admin only). Use to reopen a paid order for item edits; the accountant is notified.',
  })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiCustomResponse({
    model: Order,
    status: HttpStatus.CREATED,
    badRequest: 'Order is not marked PAID',
    unauthorized: true,
    forbidden: 'Only ADMIN can unmark a paid order',
    notFound: true,
  })
  @Post(':id/unmark-paid')
  unmarkPaid(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.ordersService.unmarkPaid(id, user);
  }

  @Roles(UserRole.ADMIN, UserRole.SALES_MANAGER, UserRole.STORE_MANAGER)
  @ApiOperation({
    summary: 'Add an item to an order',
  })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiCustomResponse({
    model: Order,
    badRequest: true,
    unauthorized: true,
    forbidden: true,
    notFound: 'Order or product not found',
  })
  @Post(':id/items')
  addItem(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: CreateOrderItemDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.ordersService.addItem(id, dto, user);
  }

  @Roles(
    UserRole.ADMIN,
    UserRole.SALES_MANAGER,
    UserRole.STORE_MANAGER,
    UserRole.PICKER,
  )
  @ApiOperation({
    summary: 'Edit an order item quantity or backorder state',
  })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiParam({ name: 'itemId', format: 'uuid' })
  @ApiCustomResponse({
    model: Order,
    badRequest: true,
    unauthorized: true,
    forbidden: true,
    notFound: 'Order or item not found',
  })
  @Patch(':id/items/:itemId')
  updateItem(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('itemId', new ParseUUIDPipe()) itemId: string,
    @Body() dto: UpdateOrderItemDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.ordersService.updateItem(id, itemId, dto, user);
  }

  @Roles(UserRole.ADMIN, UserRole.SALES_MANAGER, UserRole.STORE_MANAGER)
  @ApiOperation({
    summary: 'Soft-delete an order item',
  })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiParam({ name: 'itemId', format: 'uuid' })
  @ApiCustomResponse({
    model: Order,
    badRequest: true,
    unauthorized: true,
    forbidden: true,
    notFound: 'Order or item not found',
  })
  @Delete(':id/items/:itemId')
  deleteItem(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('itemId', new ParseUUIDPipe()) itemId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.ordersService.deleteItem(id, itemId, user);
  }

  @Roles(UserRole.ADMIN, UserRole.PICKER)
  @ApiOperation({
    summary:
      'Attach a cart to an order. Allowed only while the order is IN_COLLECTION. Picker scope: own assigned order only.',
  })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiCustomResponse({
    model: Order,
    status: HttpStatus.CREATED,
    badRequest:
      'Order not in IN_COLLECTION, cart inactive, or cross-branch attach',
    unauthorized: true,
    forbidden: 'Picker can only manage carts on their own assigned order',
    notFound: 'Order or cart not found',
    conflict: 'Cart is already attached to another order',
  })
  @Post(':id/carts')
  attachCart(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: AttachCartDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.ordersService.attachCart(id, dto, user);
  }

  @Roles(UserRole.ADMIN, UserRole.PICKER)
  @ApiOperation({
    summary:
      'Detach a cart from an order. Allowed only while the order is IN_COLLECTION. Picker scope: own assigned order only.',
  })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiParam({ name: 'cartId', format: 'uuid' })
  @ApiCustomResponse({
    model: Order,
    badRequest: 'Order not in IN_COLLECTION',
    unauthorized: true,
    forbidden: 'Picker can only manage carts on their own assigned order',
    notFound: 'Order or cart not found, or cart not attached to this order',
  })
  @Delete(':id/carts/:cartId')
  detachCart(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('cartId', new ParseUUIDPipe()) cartId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.ordersService.detachCart(id, cartId, user);
  }
}
