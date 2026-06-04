import { AuditLog } from '../audit/entities';
import { Branch, UserBranch } from '../branches/entities';
import { Cart } from '../carts/entities';
import { Customer, CustomerContract } from '../customers/entities';
import { Notification, NotificationRecipient } from '../notifications/entities';
import { Order, OrderItem } from '../orders/entities';
import { Product, ProductImportRun } from '../products/entities';
import { User } from '../users/entities';

export const entities = [
  Product,
  ProductImportRun,
  User,
  Branch,
  UserBranch,
  Customer,
  CustomerContract,
  Order,
  OrderItem,
  Cart,
  AuditLog,
  Notification,
  NotificationRecipient,
];
