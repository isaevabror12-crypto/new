import { Injectable } from '@nestjs/common';
import { EntityManager } from 'typeorm';

import { AuditEntityTypeEnum } from '@common/enums';
import { AuditWritePayload } from '@common/interfaces';

import { AuditLog } from './entities';

@Injectable()
export class AuditService {
  async write(
    em: EntityManager,
    payload: AuditWritePayload,
  ): Promise<AuditLog> {
    const repo = em.getRepository(AuditLog);
    const entry = repo.create({
      actorUserId: payload.actorUserId,
      entityType: payload.entityType,
      entityId: payload.entityId,
      action: payload.action,
      fromState: payload.fromState ?? null,
      toState: payload.toState ?? null,
      diff: payload.diff ?? null,
      notes: payload.notes ?? null,
    });
    return repo.save(entry);
  }

  async findForEntity(
    em: EntityManager,
    entityType: AuditEntityTypeEnum,
    entityId: string,
  ): Promise<AuditLog[]> {
    return em.getRepository(AuditLog).find({
      where: { entityType, entityId },
      relations: { actor: true },
      order: { createdAt: 'DESC' },
    });
  }
}
