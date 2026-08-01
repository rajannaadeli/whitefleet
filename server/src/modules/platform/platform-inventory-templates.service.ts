import type { Prisma } from '@prisma/client';
import { prismaClient } from '../../prisma/client';
import { writePlatformAudit } from './platform.audit';

export async function listPlatformInventoryTemplates() {
  const rows = await prismaClient.inventory_templates.findMany({
    where: { global: true, company_id: null },
    orderBy: { created_at: 'desc' },
  });

  return {
    items: rows.map((row) => ({
      id: row.id,
      name: row.name,
      status: row.status ?? '',
      is_rentable: Boolean(row.is_rentable),
      data: row.data,
      default_payment: row.default_payment,
      created_at: row.created_at?.toISOString() ?? null,
    })),
  };
}

type UpsertPlatformInventoryInput = {
  name: string;
  status?: string;
  is_rentable?: boolean;
  default_payment?: Record<string, unknown> | null;
  customFields?: unknown[];
};

export async function createPlatformInventoryTemplate(input: UpsertPlatformInventoryInput, actorUserId: bigint) {
  const created = await prismaClient.inventory_templates.create({
    data: {
      company_id: null,
      global: true,
      name: input.name.trim(),
      status: input.status ?? 'start',
      is_rentable: Boolean(input.is_rentable),
      default_payment: (input.default_payment ?? undefined) as Prisma.InputJsonValue | undefined,
      data: {
        fields: Array.isArray(input.customFields) ? input.customFields : [],
      } as Prisma.InputJsonValue,
    },
  });

  await writePlatformAudit({
    actorUserId,
    action: 'platform.inventory_template.create',
    resourceType: 'inventory_templates',
    resourceId: created.id,
    metadata: { global: true, name: created.name },
  });

  return { id: created.id, name: created.name };
}

export async function updatePlatformInventoryTemplate(
  id: string,
  input: Partial<UpsertPlatformInventoryInput>,
  actorUserId: bigint,
) {
  const existing = await prismaClient.inventory_templates.findFirst({
    where: { id, global: true, company_id: null },
    select: { id: true, name: true },
  });

  if (!existing) throw new Error('Inventory template not found');

  const updated = await prismaClient.inventory_templates.update({
    where: { id },
    data: {
      ...(input.name !== undefined ? { name: input.name.trim() } : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(input.is_rentable !== undefined ? { is_rentable: input.is_rentable } : {}),
      ...(input.default_payment !== undefined
        ? { default_payment: input.default_payment as Prisma.InputJsonValue | typeof Prisma.JsonNull }
        : {}),
      ...(input.customFields !== undefined
        ? {
            data: { fields: input.customFields } as Prisma.InputJsonValue,
          }
        : {}),
    },
  });

  await writePlatformAudit({
    actorUserId,
    action: 'platform.inventory_template.update',
    resourceType: 'inventory_templates',
    resourceId: updated.id,
    metadata: { global: true, name: updated.name },
  });

  return { id: updated.id, name: updated.name };
}
