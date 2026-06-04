import { NotificationEntityTypeEnum, UserRole } from '@common/enums';

export interface NotifyRecipientsRules {
  userIds?: string[];
  roles?: UserRole[];
  branchId?: string;
  includeActor?: boolean;
}

export interface NotifyPayload {
  type: string;
  entityType: NotificationEntityTypeEnum;
  entityId: string;
  title: string;
  body: string;
  data?: Record<string, unknown> | null;
  recipients: NotifyRecipientsRules;
}

export interface NotifyResult {
  notificationId: string;
  recipientUserIds: string[];
}
