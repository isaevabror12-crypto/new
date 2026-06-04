import { SelectQueryBuilder } from 'typeorm';

import {
  PRODUCT_NAME_SEARCH_EXPR,
  SKU_TOKEN_PATTERN,
  WORD_SIMILARITY_THRESHOLD,
} from '@common/constants';
import { transliterationVariants } from '@common/text';

/**
 * Applies the shared product search algorithm to any query builder that has
 * the product table joined under the alias `product`.
 *
 * Tokenizes `search` on whitespace (drops tokens < 2 chars), then for each token:
 * - SKU-shaped tokens (contain a digit, only [A-Za-z0-9-]) → ILIKE on sku, barcode, name
 * - All other tokens → transliterated ILIKE + strict_word_similarity on name
 *
 * Tokens are AND-combined; clauses within a token are OR-combined.
 *
 * Returns `{ scoreExpr }` — a SQL expression summing per-token similarity scores,
 * or `null` when no name tokens were found (all tokens were SKU-shaped).
 * The caller uses it to drive ORDER BY when non-null.
 */
export function applyProductSearch<T>(
  qb: SelectQueryBuilder<T>,
  search: string | undefined,
): { scoreExpr: string | null } {
  const tokens = search ? search.split(/\s+/).filter((t) => t.length >= 2) : [];

  if (tokens.length === 0) {
    return { scoreExpr: null };
  }

  const params: Record<string, string | number> = {
    threshold: WORD_SIMILARITY_THRESHOLD,
  };
  const tokenClauses: string[] = [];
  const tokenScoreExprs: string[] = [];

  tokens.forEach((token, ti) => {
    const variantClauses: string[] = [];
    const variantScoreExprs: string[] = [];

    if (SKU_TOKEN_PATTERN.test(token)) {
      const skuKey = `ps_sku_${ti}`;
      const nameLikeKey = `ps_like_${ti}`;
      params[skuKey] = `%${token}%`;
      params[nameLikeKey] = `%${token}%`;
      variantClauses.push(`product.sku ILIKE :${skuKey}`);
      variantClauses.push(`product.barcode ILIKE :${skuKey}`);
      variantClauses.push(`${PRODUCT_NAME_SEARCH_EXPR} ILIKE :${nameLikeKey}`);
    } else {
      const variants = transliterationVariants(token);
      variants.forEach((v, vi) => {
        const likeKey = `ps_like_${ti}_${vi}`;
        const wordKey = `ps_word_${ti}_${vi}`;
        params[likeKey] = `%${v}%`;
        params[wordKey] = v;
        variantClauses.push(`${PRODUCT_NAME_SEARCH_EXPR} ILIKE :${likeKey}`);
        variantClauses.push(
          `strict_word_similarity(:${wordKey}, ${PRODUCT_NAME_SEARCH_EXPR}) > :threshold`,
        );
        variantScoreExprs.push(
          `strict_word_similarity(:${wordKey}, ${PRODUCT_NAME_SEARCH_EXPR})`,
        );
      });
    }

    tokenClauses.push(`(${variantClauses.join(' OR ')})`);
    if (variantScoreExprs.length > 0) {
      tokenScoreExprs.push(
        variantScoreExprs.length === 1
          ? variantScoreExprs[0]
          : `GREATEST(${variantScoreExprs.join(', ')})`,
      );
    }
  });

  qb.andWhere(tokenClauses.join(' AND '), params);

  return {
    scoreExpr: tokenScoreExprs.length > 0 ? tokenScoreExprs.join(' + ') : null,
  };
}
