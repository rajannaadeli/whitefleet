import { Prisma } from '@prisma/client';
import { prismaClient } from '../../prisma/client';
import { writePlatformAudit } from './platform.audit';

function parseJsonObject(value: unknown): Prisma.InputJsonValue | typeof Prisma.JsonNull {
  if (value === null || value === undefined) return Prisma.JsonNull;
  if (typeof value === 'object') return value as Prisma.InputJsonValue;
  return Prisma.JsonNull;
}

function parseJsonArray(value: unknown): Prisma.InputJsonValue {
  if (Array.isArray(value)) return value as Prisma.InputJsonValue;
  return [] as unknown as Prisma.InputJsonValue;
}

export async function listPlatformTaskTemplates() {
  const rows = await prismaClient.task_templates.findMany({
    where: { global: true, company_id: null },
    orderBy: { created_at: 'desc' },
    include: { task_template_items: true },
  });

  return {
    items: rows.map((row) => ({
      id: row.id,
      name: row.name,
      description: row.description ?? '',
      status: row.status ?? null,
      type: row.type ?? 'general',
      completion_requirements: row.completion_requirements,
      custom_fields: row.custom_fields,
      default_payment: row.default_payment,
      created_at: row.created_at?.toISOString() ?? null,
      items: row.task_template_items.map((it) => ({
        id: it.id,
        item_type: it.item_type,
        status: it.status,
        item_id: it.item_id != null ? String(it.item_id) : null,
      })),
    })),
  };
}

type UpsertPlatformTaskTemplateInput = {
  name: string;
  description?: string | null;
  status?: string | null;
  type?: string;
  completion?: Record<string, unknown> | null;
  customFields?: unknown[];
  defaultPayment?: Record<string, unknown> | null;
  templateItems?: Array<{ item_type: string; status?: string }>;
};

export async function createPlatformTaskTemplate(input: UpsertPlatformTaskTemplateInput, actorUserId: bigint) {
  const created = await prismaClient.task_templates.create({
    data: {
      company_id: null,
      global: true,
      name: input.name.trim(),
      description: input.description ?? null,
      status: input.status ?? 'start',
      type: String(input.type ?? 'general'),
      completion_requirements: parseJsonObject(input.completion ?? null),
      custom_fields: parseJsonArray(input.customFields),
      default_payment: parseJsonObject(input.defaultPayment ?? null),
      updated_at: new Date(),
      ...(Array.isArray(input.templateItems) && input.templateItems.length > 0
        ? {
            task_template_items: {
              create: input.templateItems.map((it) => ({
                item_type: it.item_type,
                status: it.status ?? 'pending',
                updated_at: new Date(),
              })),
            },
          }
        : {}),
    },
    include: { task_template_items: true },
  });

  await writePlatformAudit({
    actorUserId,
    action: 'platform.task_template.create',
    resourceType: 'task_templates',
    resourceId: String(created.id),
    metadata: { global: true, name: created.name },
  });

  return { id: created.id, name: created.name };
}

export async function updatePlatformTaskTemplate(
  id: number,
  input: Partial<UpsertPlatformTaskTemplateInput>,
  actorUserId: bigint,
) {
  const existing = await prismaClient.task_templates.findFirst({
    where: { id, global: true, company_id: null },
    select: { id: true, name: true },
  });

  if (!existing) throw new Error('Task template not found');

  const updated = await prismaClient.task_templates.update({
    where: { id },
    data: {
      ...(input.name !== undefined ? { name: input.name.trim() } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(input.type !== undefined ? { type: String(input.type) } : {}),
      ...(input.completion !== undefined ? { completion_requirements: parseJsonObject(input.completion) } : {}),
      ...(input.customFields !== undefined ? { custom_fields: parseJsonArray(input.customFields) } : {}),
      ...(input.defaultPayment !== undefined ? { default_payment: parseJsonObject(input.defaultPayment) } : {}),
      updated_at: new Date(),
    },
  });

  if (input.templateItems !== undefined) {
    await prismaClient.task_template_items.deleteMany({ where: { template_id: id } });
    if (input.templateItems.length > 0) {
      await prismaClient.task_template_items.createMany({
        data: input.templateItems.map((it) => ({
          template_id: id,
          item_type: it.item_type,
          status: it.status ?? 'pending',
          updated_at: new Date(),
        })),
      });
    }
  }

  await writePlatformAudit({
    actorUserId,
    action: 'platform.task_template.update',
    resourceType: 'task_templates',
    resourceId: String(updated.id),
    metadata: { global: true, name: updated.name },
  });

  return { id: updated.id, name: updated.name };
}
