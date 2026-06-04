import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';

import { CacheService } from '../../cache';
import { StatsQueryDto } from '../dto';
import {
  AverageSecondsPerStatusDto,
  StatsLateResponseDto,
  StatsPerStatusDurationsResponseDto,
  StatsTotalsResponseDto,
} from '../dto/order-stats.response.dto';

const CACHE_TTL_SECONDS = 10;
const CACHE_VERSION = 'v2';

type ScopeParams = [string | null, string | null];

interface HeadlineAggregatesRow {
  total_orders: string | number;
  avg_paid_amount: string | null;
  avg_completion_seconds: string | null;
  completed_late_pct: string | null;
  avg_items_per_paid_order: string | null;
}

interface CompletedLateRow {
  late_count: string | number;
  total_count: string | number;
}

interface CurrentlyOverdueRow {
  overdue_count: string | number;
  active_count: string | number;
}

interface PerStatusRow {
  state: string;
  avg_seconds: string | null;
}

@Injectable()
export class OrderStatsService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly cache: CacheService,
  ) {}

  async getTotals(query: StatsQueryDto): Promise<StatsTotalsResponseDto> {
    const params = this.toScopeParams(query);
    return this.cache.getOrCompute(
      this.cacheKey('totals', params),
      CACHE_TTL_SECONDS,
      () => this.computeTotals(params),
    );
  }

  async getPerStatusDurations(
    query: StatsQueryDto,
  ): Promise<StatsPerStatusDurationsResponseDto> {
    const params = this.toScopeParams(query);
    return this.cache.getOrCompute(
      this.cacheKey('per-status-durations', params),
      CACHE_TTL_SECONDS,
      () => this.computePerStatusDurations(params),
    );
  }

  async getLate(query: StatsQueryDto): Promise<StatsLateResponseDto> {
    const params = this.toScopeParams(query);
    return this.cache.getOrCompute(
      this.cacheKey('late', params),
      CACHE_TTL_SECONDS,
      () => this.computeLate(params),
    );
  }

  private async computeTotals(
    params: ScopeParams,
  ): Promise<StatsTotalsResponseDto> {
    const sql = `
      WITH scoped AS (
        SELECT o.id, o.status, o."paymentStatus", o."totalAmount",
               o."createdAt", o."completedAt", o."endDate"
        FROM orders o
        WHERE o.status NOT IN ('draft','cancelled')
          AND ($1::timestamptz IS NULL OR o."createdAt" >= $1)
          AND ($2::timestamptz IS NULL OR o."createdAt" <= $2)
      ),
      paid_item_counts AS (
        SELECT s.id, COUNT(i.id)::numeric AS c
        FROM scoped s
        LEFT JOIN order_items i
          ON i."orderId" = s.id AND i."deletedAt" IS NULL
        WHERE s."paymentStatus" = 'paid'
        GROUP BY s.id
      )
      SELECT
        COUNT(*)::int AS total_orders,
        COALESCE(AVG("totalAmount") FILTER (WHERE "paymentStatus" = 'paid'), 0) AS avg_paid_amount,
        AVG(EXTRACT(EPOCH FROM ("completedAt" - "createdAt"))) FILTER (WHERE status = 'completed') AS avg_completion_seconds,
        COALESCE(
          100.0 * COUNT(*) FILTER (WHERE status='completed' AND "completedAt" > "endDate")
               / NULLIF(COUNT(*) FILTER (WHERE status='completed'), 0),
          0
        ) AS completed_late_pct,
        COALESCE((SELECT AVG(c) FROM paid_item_counts), 0) AS avg_items_per_paid_order
      FROM scoped;
    `;

    const rows: HeadlineAggregatesRow[] = await this.dataSource.query(
      sql,
      params,
    );
    const row = rows[0];

    return {
      totalOrders: this.toInt(row.total_orders),
      averagePaidOrderAmount: this.toNumber(row.avg_paid_amount, 0),
      averageItemsPerPaidOrder: this.toNumber(row.avg_items_per_paid_order, 0),
      averageCompletionSeconds: this.toNullableNumber(
        row.avg_completion_seconds,
      ),
      from: params[0],
      to: params[1],
    };
  }

  private async computePerStatusDurations(
    params: ScopeParams,
  ): Promise<StatsPerStatusDurationsResponseDto> {
    const sql = `
      WITH scoped AS (
        SELECT id, "createdAt", status
        FROM orders
        WHERE status NOT IN ('draft','cancelled')
          AND ($1::timestamptz IS NULL OR "createdAt" >= $1)
          AND ($2::timestamptz IS NULL OR "createdAt" <= $2)
      ),
      events AS (
        SELECT s.id AS order_id, 'draft'::text AS state, s."createdAt" AS started_at
        FROM scoped s
        UNION ALL
        SELECT a."entityId", a."toState", a."createdAt"
        FROM audit_logs a
        JOIN scoped s ON s.id = a."entityId"
        WHERE a."entityType" = 'order' AND a.action = 'status_change'
      ),
      spans AS (
        SELECT order_id, state, started_at,
               LEAD(started_at) OVER (PARTITION BY order_id ORDER BY started_at) AS next_at
        FROM events
      )
      SELECT state,
             AVG(EXTRACT(EPOCH FROM (COALESCE(next_at, NOW()) - started_at))) AS avg_seconds
      FROM spans
      WHERE state IN ('draft','confirmed','in_collection','partial','ready')
      GROUP BY state;
    `;

    const rows: PerStatusRow[] = await this.dataSource.query(sql, params);

    const map: AverageSecondsPerStatusDto = {
      DRAFT: null,
      CONFIRMED: null,
      IN_COLLECTION: null,
      PARTIAL: null,
      READY: null,
    };
    for (const row of rows) {
      const key = this.stateToKey(row.state);
      if (key) {
        map[key] = this.toNullableNumber(row.avg_seconds);
      }
    }

    return {
      averageSecondsPerStatus: map,
      from: params[0],
      to: params[1],
    };
  }

  private async computeLate(
    params: ScopeParams,
  ): Promise<StatsLateResponseDto> {
    const completedLateSql = `
      WITH scoped AS (
        SELECT o."completedAt", o."endDate"
        FROM orders o
        WHERE o.status = 'completed'
          AND ($1::timestamptz IS NULL OR o."createdAt" >= $1)
          AND ($2::timestamptz IS NULL OR o."createdAt" <= $2)
      )
      SELECT
        COUNT(*) FILTER (WHERE "completedAt" > "endDate") AS late_count,
        COUNT(*) AS total_count
      FROM scoped;
    `;

    const currentlyOverdueSql = `
      SELECT
        COUNT(*) FILTER (WHERE "endDate" < NOW()) AS overdue_count,
        COUNT(*) AS active_count
      FROM orders
      WHERE status NOT IN ('completed','cancelled');
    `;

    const [completedRows, overdueRows] = (await Promise.all([
      this.dataSource.query(completedLateSql, params),
      this.dataSource.query(currentlyOverdueSql),
    ])) as [CompletedLateRow[], CurrentlyOverdueRow[]];

    return {
      completedLateCount: this.toInt(completedRows[0].late_count),
      completedTotalCount: this.toInt(completedRows[0].total_count),
      currentlyOverdueCount: this.toInt(overdueRows[0].overdue_count),
      currentlyActiveCount: this.toInt(overdueRows[0].active_count),
      from: params[0],
      to: params[1],
    };
  }

  private toScopeParams(query: StatsQueryDto): ScopeParams {
    return [query.from ?? null, query.to ?? null];
  }

  private cacheKey(endpoint: string, [from, to]: ScopeParams): string {
    return `order-stats:${CACHE_VERSION}:${endpoint}:${from ?? 'null'}:${
      to ?? 'null'
    }`;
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

  private stateToKey(state: string): keyof AverageSecondsPerStatusDto | null {
    switch (state) {
      case 'draft':
        return 'DRAFT';
      case 'confirmed':
        return 'CONFIRMED';
      case 'in_collection':
        return 'IN_COLLECTION';
      case 'partial':
        return 'PARTIAL';
      case 'ready':
        return 'READY';
      default:
        return null;
    }
  }
}
