import type { Prisma } from '@prisma/client';
import { prismaClient } from '../../prisma/client';

export async function writePlatformAudit(input: {
  actorUserId: bigint | null;
  action: string;
  resourceType?: string | null;
  resourceId?: string | null;
  metadata?: Record<string, unknown> | null;
}) {
  await prismaClient.platform_audit_log.create({
    data: {
      actor_user_id: input.actorUserId ?? undefined,
      action: input.action,
      resource_type: input.resourceType ?? undefined,
      resource_id: input.resourceId ?? undefined,
      metadata: input.metadata as Prisma.InputJsonValue | undefined,
    },
  });
}
