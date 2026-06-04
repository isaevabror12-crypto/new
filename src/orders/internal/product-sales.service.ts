import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';

import { MultiLanguage } from '@common/dto';
import { PaginatedResponse } from '@common/interfaces';
import { buildPaginatedResponse } from '@common/utils/pagination.util';

import { CacheService } from '../../cache';
import {
  ProductSalesByCategoryDto,
  ProductSalesByCategoryQueryDto,
  ProductSalesByProductDto,
  ProductSalesByProductQueryDto,
} from '../dto';

const CACHE_TTL_SECONDS = 10;
const CACHE_VERSION = 'v1';
const DEFAULT_WINDOW_DAYS = 90;

type Page = { page: number; limit: number; offset: number };
type Range = { from: string | null; to: string | null };

interface ByProductRow {
  product_id: string;
  sku: string;
  barcode: string | null;
  name: MultiLanguage;
  category: string | null;
  unit: string;
  units_sold: string | null;
  revenue_uzs: string | null;
  order_count: string | number;
  total_count: string | number;
}

interface ByCategoryRow {
  category: string | null;
  units_sold: string | null;
  revenue_uzs: string | null;
  product_count: string | number;
  order_count: string | number;
  total_count: string | number;
}

@Injectable()
export class ProductSalesService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly cache: CacheService,
  ) {}

  getByProduct(
    query: ProductSalesByProductQueryDto,
  ): Promise<PaginatedResponse<ProductSalesByProductDto>> {
    if (query.category && query.uncategorized) {
      throw new BadRequestException(
        '`category` and `uncategorized=true` are mutually exclusive',
      );
    }
    const page = this.toPage(query);
    const range = this.resolveRange(query);
    return this.cache.getOrCompute(
      this.byProductCacheKey(page, range, query),
      CACHE_TTL_SECONDS,
      () => this.computeByProduct(page, range, query),
    );
  }

  getByCategory(
    query: ProductSalesByCategoryQueryDto,
  ): Promise<PaginatedResponse<ProductSalesByCategoryDto>> {
    const page = this.toPage(query);
    const range = this.resolveRange(query);
    return this.cache.getOrCompute(
      this.byCategoryCacheKey(page, range, query),
      CACHE_TTL_SECONDS,
      () => this.computeByCategory(page, range, query),
    );
  }

  private async computeByProduct(
    page: Page,
    range: Range,
    query: ProductSalesByProductQueryDto,
  ): Promise<PaginatedResponse<ProductSalesByProductDto>> {
    const sql = `
      SELECT
        p.id        AS product_id,
        p.sku       AS sku,
        p.barcode   AS barcode,
        p.name      AS name,
        p.category  AS category,
        p.unit      AS unit,
        SUM(oi.quantity)                        AS units_sold,
        SUM(oi.quantity * oi."discountedPrice") AS revenue_uzs,
        COUNT(DISTINCT oi."orderId")            AS order_count,
        COUNT(*) OVER ()                        AS total_count
      FROM order_items oi
      JOIN orders   o ON o.id = oi."orderId"
      JOIN products p ON p.id = oi."productId"
      WHERE oi."deletedAt" IS NULL
        AND o.status NOT IN ('draft','cancelled')
        AND ($1::timestamptz IS NULL OR o."createdAt" >= $1::timestamptz)
        AND ($2::timestamptz IS NULL OR o."createdAt" <= $2::timestamptz)
        AND ($3::uuid IS NULL OR o."branchId"   = $3::uuid)
        AND ($4::uuid IS NULL OR o."customerId" = $4::uuid)
        AND ($5::text IS NULL OR p.category     = $5::text)
        AND ($6::bool IS NULL OR ($6 = TRUE AND p.category IS NULL))
      GROUP BY p.id, p.sku, p.barcode, p.name, p.category, p.unit
      ORDER BY units_sold DESC, revenue_uzs DESC, p.id ASC
      LIMIT $7 OFFSET $8;
    `;

    const rows: ByProductRow[] = await this.dataSource.query(sql, [
      range.from,
      range.to,
      query.branchId ?? null,
      query.customerId ?? null,
      query.category ?? null,
      query.uncategorized ?? null,
      page.limit,
      page.offset,
    ]);

    const data: ProductSalesByProductDto[] = rows.map((row) => ({
      productId: row.product_id,
      sku: row.sku,
      barcode: row.barcode,
      name: row.name,
      category: row.category,
      unit: row.unit,
      unitsSold: this.toNumber(row.units_sold, 0),
      revenueUzs: this.toNumber(row.revenue_uzs, 0),
      orderCount: this.toInt(row.order_count),
    }));

    const total = rows.length ? this.toInt(rows[0].total_count) : 0;
    return buildPaginatedResponse(data, total, {
      page: page.page,
      limit: page.limit,
    });
  }

  private async computeByCategory(
    page: Page,
    range: Range,
    query: ProductSalesByCategoryQueryDto,
  ): Promise<PaginatedResponse<ProductSalesByCategoryDto>> {
    const sql = `
      SELECT
        p.category                              AS category,
        SUM(oi.quantity)                        AS units_sold,
        SUM(oi.quantity * oi."discountedPrice") AS revenue_uzs,
        COUNT(DISTINCT oi."productId")          AS product_count,
        COUNT(DISTINCT oi."orderId")            AS order_count,
        COUNT(*) OVER ()                        AS total_count
      FROM order_items oi
      JOIN orders   o ON o.id = oi."orderId"
      JOIN products p ON p.id = oi."productId"
      WHERE oi."deletedAt" IS NULL
        AND o.status NOT IN ('draft','cancelled')
        AND ($1::timestamptz IS NULL OR o."createdAt" >= $1::timestamptz)
        AND ($2::timestamptz IS NULL OR o."createdAt" <= $2::timestamptz)
        AND ($3::uuid IS NULL OR o."branchId"   = $3::uuid)
        AND ($4::uuid IS NULL OR o."customerId" = $4::uuid)
      GROUP BY p.category
      ORDER BY revenue_uzs DESC NULLS LAST, category ASC NULLS LAST
      LIMIT $5 OFFSET $6;
    `;

    const rows: ByCategoryRow[] = await this.dataSource.query(sql, [
      range.from,
      range.to,
      query.branchId ?? null,
      query.customerId ?? null,
      page.limit,
      page.offset,
    ]);

    const data: ProductSalesByCategoryDto[] = rows.map((row) => ({
      category: row.category,
      unitsSold: this.toNumber(row.units_sold, 0),
      revenueUzs: this.toNumber(row.revenue_uzs, 0),
      productCount: this.toInt(row.product_count),
      orderCount: this.toInt(row.order_count),
    }));

    const total = rows.length ? this.toInt(rows[0].total_count) : 0;
    return buildPaginatedResponse(data, total, {
      page: page.page,
      limit: page.limit,
    });
  }

  private toPage(query: { page?: number; limit?: number }): Page {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    return { page, limit, offset: (page - 1) * limit };
  }

  private resolveRange(query: { from?: string; to?: string }): Range {
    if (!query.from && !query.to) {
      const ms = Date.now() - DEFAULT_WINDOW_DAYS * 86_400_000;
      return { from: new Date(ms).toISOString(), to: null };
    }
    return {
      from: query.from ?? null,
      to: query.to ?? null,
    };
  }

  private byProductCacheKey(
    page: Page,
    range: Range,
    query: ProductSalesByProductQueryDto,
  ): string {
    return [
      'product-sales',
      CACHE_VERSION,
      'by-product',
      range.from ?? 'null',
      range.to ?? 'null',
      query.branchId ?? 'null',
      query.customerId ?? 'null',
      query.category ?? 'null',
      query.uncategorized ? '1' : 'null',
      page.page,
      page.limit,
    ].join(':');
  }

  private byCategoryCacheKey(
    page: Page,
    range: Range,
    query: ProductSalesByCategoryQueryDto,
  ): string {
    return [
      'product-sales',
      CACHE_VERSION,
      'by-category',
      range.from ?? 'null',
      range.to ?? 'null',
      query.branchId ?? 'null',
      query.customerId ?? 'null',
      page.page,
      page.limit,
    ].join(':');
  }

  private toInt(value: string | number): number {
    if (typeof value === 'number') return value;
    return Number.parseInt(value, 10);
  }

  private toNumber(value: string | null, fallback: number): number {
    if (value === null) return fallback;
    const parsed = Number.parseFloat(value);
    return Number.isFinite(parsed) ? parsed : fallback;
  }
}
