import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';

import { PaginatedResponse } from '@common/interfaces';
import { buildPaginatedResponse } from '@common/utils/pagination.util';

import { CacheService } from '../../cache';
import {
  AvgCheckDeclineDto,
  ChurnedCustomerDto,
  CustomerRetentionPaginationQueryDto,
  EngagementRankingDto,
  EngagementRankingQueryDto,
} from '../dto';

const CACHE_TTL_SECONDS = 10;
const CACHE_VERSION = 'v1';
const ENGAGEMENT_DEFAULT_WINDOW_DAYS = 90;

type Page = { page: number; limit: number; offset: number };
type EngagementRange = { from: string; to: string | null };

interface ChurnedRow {
  customer_id: string;
  company_name: string;
  tin: string;
  last_order_at: string | null;
  last_month_order_count: string | number;
  total_count: string | number;
}

interface AvgCheckDeclineRow {
  customer_id: string;
  company_name: string;
  tin: string;
  last_month_avg_check: string;
  this_month_avg_check: string;
  delta: string;
  delta_pct: string | null;
  total_count: string | number;
}

interface EngagementRankingRow {
  customer_id: string;
  company_name: string;
  tin: string;
  order_count: string | number;
  avg_categories_per_order: string;
  avg_days_between_orders: string | null;
  total_count: string | number;
}

@Injectable()
export class CustomerRetentionService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly cache: CacheService,
  ) {}

  getChurned(
    query: CustomerRetentionPaginationQueryDto,
  ): Promise<PaginatedResponse<ChurnedCustomerDto>> {
    const page = this.toPage(query);
    return this.cache.getOrCompute(
      this.cacheKey('churned', page),
      CACHE_TTL_SECONDS,
      () => this.computeChurned(page),
    );
  }

  getAvgCheckDecline(
    query: CustomerRetentionPaginationQueryDto,
  ): Promise<PaginatedResponse<AvgCheckDeclineDto>> {
    const page = this.toPage(query);
    return this.cache.getOrCompute(
      this.cacheKey('avg-check-decline', page),
      CACHE_TTL_SECONDS,
      () => this.computeAvgCheckDecline(page),
    );
  }

  getEngagementRanking(
    query: EngagementRankingQueryDto,
  ): Promise<PaginatedResponse<EngagementRankingDto>> {
    const page = this.toPage(query);
    const range = this.resolveEngagementRange(query);
    return this.cache.getOrCompute(
      this.cacheKey('engagement-ranking', page, range),
      CACHE_TTL_SECONDS,
      () => this.computeEngagementRanking(page, range),
    );
  }

  private async computeChurned(
    page: Page,
  ): Promise<PaginatedResponse<ChurnedCustomerDto>> {
    const sql = `
      WITH boundaries AS (
        SELECT
          (date_trunc('month', NOW() AT TIME ZONE 'Asia/Tashkent')) AT TIME ZONE 'Asia/Tashkent' AS this_month_start,
          (date_trunc('month', NOW() AT TIME ZONE 'Asia/Tashkent') - INTERVAL '1 month') AT TIME ZONE 'Asia/Tashkent' AS last_month_start
      ),
      last_month_activity AS (
        SELECT
          o."customerId",
          COUNT(*)::int AS order_count,
          MAX(o."createdAt") AS last_order_at
        FROM orders o, boundaries b
        WHERE o."createdAt" >= b.last_month_start
          AND o."createdAt" < b.this_month_start
          AND o.status NOT IN ('draft','cancelled')
        GROUP BY o."customerId"
      ),
      this_month_customers AS (
        SELECT DISTINCT o."customerId"
        FROM orders o, boundaries b
        WHERE o."createdAt" >= b.this_month_start
          AND o.status NOT IN ('draft','cancelled')
      ),
      churned AS (
        SELECT lma.*
        FROM last_month_activity lma
        WHERE NOT EXISTS (
          SELECT 1 FROM this_month_customers tmc
          WHERE tmc."customerId" = lma."customerId"
        )
      )
      SELECT
        c.id AS customer_id,
        c."companyName" AS company_name,
        c.tin,
        churned.last_order_at,
        churned.order_count AS last_month_order_count,
        COUNT(*) OVER () AS total_count
      FROM churned
      JOIN customers c ON c.id = churned."customerId"
      ORDER BY churned.last_order_at DESC NULLS LAST
      LIMIT $1 OFFSET $2;
    `;

    const rows: ChurnedRow[] = await this.dataSource.query(sql, [
      page.limit,
      page.offset,
    ]);

    const data: ChurnedCustomerDto[] = rows.map((row) => ({
      customerId: row.customer_id,
      companyName: row.company_name,
      tin: row.tin,
      lastOrderAt: row.last_order_at,
      lastMonthOrderCount: this.toInt(row.last_month_order_count),
    }));

    const total = rows.length ? this.toInt(rows[0].total_count) : 0;
    return buildPaginatedResponse(data, total, {
      page: page.page,
      limit: page.limit,
    });
  }

  private async computeAvgCheckDecline(
    page: Page,
  ): Promise<PaginatedResponse<AvgCheckDeclineDto>> {
    const sql = `
      WITH boundaries AS (
        SELECT
          (date_trunc('month', NOW() AT TIME ZONE 'Asia/Tashkent')) AT TIME ZONE 'Asia/Tashkent' AS this_month_start,
          (date_trunc('month', NOW() AT TIME ZONE 'Asia/Tashkent') - INTERVAL '1 month') AT TIME ZONE 'Asia/Tashkent' AS last_month_start
      ),
      last_month AS (
        SELECT o."customerId", AVG(o."totalAmount") AS avg_check
        FROM orders o, boundaries b
        WHERE o."createdAt" >= b.last_month_start
          AND o."createdAt" < b.this_month_start
          AND o.status NOT IN ('draft','cancelled')
        GROUP BY o."customerId"
      ),
      this_month AS (
        SELECT o."customerId", AVG(o."totalAmount") AS avg_check
        FROM orders o, boundaries b
        WHERE o."createdAt" >= b.this_month_start
          AND o.status NOT IN ('draft','cancelled')
        GROUP BY o."customerId"
      ),
      declined AS (
        SELECT
          lm."customerId",
          lm.avg_check AS last_month_avg_check,
          tm.avg_check AS this_month_avg_check,
          (tm.avg_check - lm.avg_check) AS delta
        FROM last_month lm
        JOIN this_month tm ON tm."customerId" = lm."customerId"
        WHERE tm.avg_check < lm.avg_check
      )
      SELECT
        c.id AS customer_id,
        c."companyName" AS company_name,
        c.tin,
        d.last_month_avg_check,
        d.this_month_avg_check,
        d.delta,
        CASE WHEN d.last_month_avg_check > 0
             THEN 100.0 * d.delta / d.last_month_avg_check
             ELSE NULL END AS delta_pct,
        COUNT(*) OVER () AS total_count
      FROM declined d
      JOIN customers c ON c.id = d."customerId"
      ORDER BY d.delta ASC
      LIMIT $1 OFFSET $2;
    `;

    const rows: AvgCheckDeclineRow[] = await this.dataSource.query(sql, [
      page.limit,
      page.offset,
    ]);

    const data: AvgCheckDeclineDto[] = rows.map((row) => ({
      customerId: row.customer_id,
      companyName: row.company_name,
      tin: row.tin,
      lastMonthAvgCheck: this.toNumber(row.last_month_avg_check, 0),
      thisMonthAvgCheck: this.toNumber(row.this_month_avg_check, 0),
      delta: this.toNumber(row.delta, 0),
      deltaPct: this.toNumber(row.delta_pct, 0),
    }));

    const total = rows.length ? this.toInt(rows[0].total_count) : 0;
    return buildPaginatedResponse(data, total, {
      page: page.page,
      limit: page.limit,
    });
  }

  private async computeEngagementRanking(
    page: Page,
    range: EngagementRange,
  ): Promise<PaginatedResponse<EngagementRankingDto>> {
    const sql = `
      WITH scoped AS (
        SELECT o.id, o."customerId", o."createdAt"
        FROM orders o
        WHERE o.status NOT IN ('draft','cancelled')
          AND o."createdAt" >= $1::timestamptz
          AND ($2::timestamptz IS NULL OR o."createdAt" <= $2::timestamptz)
      ),
      order_categories AS (
        SELECT s.id AS order_id, COUNT(DISTINCT p.category) AS categories_in_order
        FROM scoped s
        JOIN order_items i ON i."orderId" = s.id AND i."deletedAt" IS NULL
        JOIN products p ON p.id = i."productId"
        WHERE p.category IS NOT NULL
        GROUP BY s.id
      ),
      customer_stats AS (
        SELECT
          s."customerId",
          COUNT(DISTINCT s.id)::int AS order_count,
          MIN(s."createdAt") AS first_at,
          MAX(s."createdAt") AS last_at,
          AVG(COALESCE(oc.categories_in_order, 0)) AS avg_categories_per_order
        FROM scoped s
        LEFT JOIN order_categories oc ON oc.order_id = s.id
        GROUP BY s."customerId"
      )
      SELECT
        c.id AS customer_id,
        c."companyName" AS company_name,
        c.tin,
        cs.order_count,
        cs.avg_categories_per_order,
        CASE WHEN cs.order_count > 1
             THEN EXTRACT(EPOCH FROM (cs.last_at - cs.first_at)) / (cs.order_count - 1) / 86400
             ELSE NULL END AS avg_days_between_orders,
        COUNT(*) OVER () AS total_count
      FROM customer_stats cs
      JOIN customers c ON c.id = cs."customerId"
      ORDER BY avg_days_between_orders ASC NULLS LAST, cs.order_count DESC
      LIMIT $3 OFFSET $4;
    `;

    const rows: EngagementRankingRow[] = await this.dataSource.query(sql, [
      range.from,
      range.to,
      page.limit,
      page.offset,
    ]);

    const data: EngagementRankingDto[] = rows.map((row) => ({
      customerId: row.customer_id,
      companyName: row.company_name,
      tin: row.tin,
      averageDaysBetweenOrders: this.toNullableNumber(
        row.avg_days_between_orders,
      ),
      orderCount: this.toInt(row.order_count),
      avgCategoriesPerOrder: this.toNumber(row.avg_categories_per_order, 0),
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

  private resolveEngagementRange(
    query: EngagementRankingQueryDto,
  ): EngagementRange {
    if (!query.from && !query.to) {
      const ms = Date.now() - ENGAGEMENT_DEFAULT_WINDOW_DAYS * 86_400_000;
      return { from: new Date(ms).toISOString(), to: null };
    }
    return {
      from: query.from ?? new Date(0).toISOString(),
      to: query.to ?? null,
    };
  }

  private cacheKey(
    endpoint: string,
    page: Page,
    range?: EngagementRange,
  ): string {
    const base = `customer-retention:${CACHE_VERSION}:${endpoint}:${page.page}:${page.limit}`;
    if (!range) return base;
    return `${base}:${range.from}:${range.to ?? 'null'}`;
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

  private toNullableNumber(value: string | null): number | null {
    if (value === null) return null;
    const parsed = Number.parseFloat(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
}
