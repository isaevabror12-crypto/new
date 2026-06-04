import { UserRole } from '../enums';

export const WORD_SIMILARITY_THRESHOLD = 0.4;

export const PRODUCT_IMPORT_AUDIENCE: ReadonlyArray<UserRole> = [
  UserRole.ADMIN,
  UserRole.SCM,
  UserRole.STORE_MANAGER,
  UserRole.ACCOUNTANT,
];

export const PRODUCT_NAME_SEARCH_EXPR =
  "(coalesce(product.name->>'uz','') || ' ' || coalesce(product.name->>'ru',''))";

export const DEFAULT_IMPORT_UNIT = 'piece';

export const SKU_PATTERN = /^[A-Za-z0-9]+-\d+$/;

export const SKU_TOKEN_PATTERN = /^(?=.*\d)[A-Za-z0-9-]+$/;

export const UNIT_TRANSLATIONS: Record<string, string> = {
  шт: 'piece',
  кг: 'kg',
  л: 'liter',
  г: 'gram',
  мл: 'ml',
  уп: 'pack',
};

export const UNIT_LABELS: Record<'uz' | 'ru', Record<string, string>> = {
  uz: {
    piece: 'dona',
    kg: 'kg',
    liter: 'litr',
    gram: 'gram',
    ml: 'ml',
    pack: 'paket',
  },
  ru: { piece: 'шт', kg: 'кг', liter: 'л', gram: 'г', ml: 'мл', pack: 'уп' },
};
