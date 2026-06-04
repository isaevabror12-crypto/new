import { OrderStatusEnum, UserRole } from '@common/enums';

export const ALLOWED_ORDER_TRANSITIONS: Record<
  OrderStatusEnum,
  OrderStatusEnum[]
> = {
  [OrderStatusEnum.DRAFT]: [
    OrderStatusEnum.CONFIRMED,
    OrderStatusEnum.CANCELLED,
  ],
  [OrderStatusEnum.CONFIRMED]: [
    OrderStatusEnum.IN_COLLECTION,
    OrderStatusEnum.CANCELLED,
  ],
  [OrderStatusEnum.IN_COLLECTION]: [
    OrderStatusEnum.READY,
    OrderStatusEnum.PARTIAL,
    OrderStatusEnum.CANCELLED,
  ],
  [OrderStatusEnum.PARTIAL]: [
    OrderStatusEnum.READY,
    OrderStatusEnum.IN_COLLECTION,
    OrderStatusEnum.CANCELLED,
  ],
  [OrderStatusEnum.READY]: [
    OrderStatusEnum.COMPLETED,
    OrderStatusEnum.IN_COLLECTION,
    OrderStatusEnum.PARTIAL,
  ],
  [OrderStatusEnum.COMPLETED]: [],
  [OrderStatusEnum.CANCELLED]: [],
};

export const ORDER_TRANSITION_ROLES: Record<string, UserRole[]> = {
  [`${OrderStatusEnum.DRAFT}->${OrderStatusEnum.CONFIRMED}`]: [
    UserRole.ADMIN,
    UserRole.SCM,
  ],
  [`${OrderStatusEnum.CONFIRMED}->${OrderStatusEnum.IN_COLLECTION}`]: [
    UserRole.ADMIN,
    UserRole.STORE_MANAGER,
  ],
  [`${OrderStatusEnum.IN_COLLECTION}->${OrderStatusEnum.READY}`]: [
    UserRole.ADMIN,
    UserRole.STORE_MANAGER,
    UserRole.PICKER,
  ],
  [`${OrderStatusEnum.IN_COLLECTION}->${OrderStatusEnum.PARTIAL}`]: [
    UserRole.ADMIN,
    UserRole.STORE_MANAGER,
    UserRole.PICKER,
  ],
  [`${OrderStatusEnum.PARTIAL}->${OrderStatusEnum.READY}`]: [
    UserRole.ADMIN,
    UserRole.STORE_MANAGER,
    UserRole.SALES_MANAGER,
    UserRole.PICKER,
  ],
  [`${OrderStatusEnum.PARTIAL}->${OrderStatusEnum.IN_COLLECTION}`]: [
    UserRole.ADMIN,
    UserRole.STORE_MANAGER,
    UserRole.SALES_MANAGER,
  ],
  [`${OrderStatusEnum.READY}->${OrderStatusEnum.COMPLETED}`]: [
    UserRole.ADMIN,
    UserRole.STORE_MANAGER,
  ],
  [`${OrderStatusEnum.READY}->${OrderStatusEnum.IN_COLLECTION}`]: [
    UserRole.ADMIN,
    UserRole.STORE_MANAGER,
    UserRole.SALES_MANAGER,
  ],
  [`${OrderStatusEnum.READY}->${OrderStatusEnum.PARTIAL}`]: [
    UserRole.ADMIN,
    UserRole.STORE_MANAGER,
    UserRole.SALES_MANAGER,
  ],
  [`${OrderStatusEnum.DRAFT}->${OrderStatusEnum.CANCELLED}`]: [
    UserRole.ADMIN,
    UserRole.SALES_MANAGER,
  ],
  [`${OrderStatusEnum.CONFIRMED}->${OrderStatusEnum.CANCELLED}`]: [
    UserRole.ADMIN,
    UserRole.SALES_MANAGER,
  ],
  [`${OrderStatusEnum.IN_COLLECTION}->${OrderStatusEnum.CANCELLED}`]: [
    UserRole.ADMIN,
    UserRole.SALES_MANAGER,
  ],
  [`${OrderStatusEnum.PARTIAL}->${OrderStatusEnum.CANCELLED}`]: [
    UserRole.ADMIN,
    UserRole.SALES_MANAGER,
  ],
};

export const EDITABLE_ORDER_DETAIL_STATUSES: readonly OrderStatusEnum[] = [
  OrderStatusEnum.DRAFT,
  OrderStatusEnum.CONFIRMED,
  OrderStatusEnum.IN_COLLECTION,
  OrderStatusEnum.PARTIAL,
  OrderStatusEnum.READY,
];

export const EDITABLE_ORDER_BACKORDER_STATUSES: readonly OrderStatusEnum[] = [
  OrderStatusEnum.CONFIRMED,
  OrderStatusEnum.IN_COLLECTION,
  OrderStatusEnum.PARTIAL,
];
