import { AuditActionEnum, AuditEntityTypeEnum } from '@common/enums';

export interface AuditWritePayload {
  actorUserId: string | null;
  entityType: AuditEntityTypeEnum;
  entityId: string;
  action: AuditActionEnum;
  fromState?: string | null;
  toState?: string | null;
  diff?: Record<string, unknown> | null;
  notes?: string | null;
}
