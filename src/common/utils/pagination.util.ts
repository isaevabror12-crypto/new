import { PaginatedResponse } from '../interfaces';

export function buildPaginatedResponse<T>(
  data: T[],
  total: number,
  { page, limit }: { page: number; limit: number },
): PaginatedResponse<T> {
  return {
    data,
    meta: {
      page,
      limit,
      total,
      totalPages: limit > 0 ? Math.ceil(total / limit) : 0,
    },
  };
}
