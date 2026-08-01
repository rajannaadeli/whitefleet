import { prismaClient } from '../../prisma/client';
import { writePlatformAudit } from './platform.audit';

type RoleTemplateInput = {
  name: string;
  details?: string | null;
  status?: 'start' | 'pause' | 'stop';
  documentIds?: string[];
  trainingIds?: string[];
  otherTags?: string[];
};

async function syncRoleTemplateDetails(roleId: string, input: RoleTemplateInput) {
  const documentIds = (input.documentIds ?? []).map((id) => BigInt(id));
  const trainingIds = (input.trainingIds ?? []).map((id) => BigInt(id));

  const [documents, training] = await Promise.all([
    documentIds.length
      ? prismaClient.document_library.findMany({
          where: { id: { in: documentIds }, global: true },
          select: { id: true, name: true },
        })
      : Promise.resolve([]),
    trainingIds.length
      ? prismaClient.training_library.findMany({
          where: { id: { in: trainingIds }, global: true },
          select: { id: true, name: true },
        })
      : Promise.resolve([]),
  ]);

  await prismaClient.roles_details.deleteMany({ where: { role_id: roleId } });

  const rows = [
    ...documents.map((row) => ({
      role_id: roleId,
      ref_table: 'document_library',
      ref_id: row.id,
      ref_name: row.name ?? '',
    })),
    ...training.map((row) => ({
      role_id: roleId,
      ref_table: 'training_library',
      ref_id: row.id,
      ref_name: row.name ?? '',
    })),
    ...(input.otherTags ?? []).map((tag) => ({
      role_id: roleId,
      ref_table: 'role_other_tag',
      ref_id: null,
      ref_name: tag,
    })),
  ];

  if (rows.length > 0) {
    await prismaClient.roles_details.createMany({ data: rows });
  }
}

export async function listPlatformRoleTemplates() {
  const rows = await prismaClient.roles.findMany({
    where: { company_id: null },
    include: { roles_details: true },
    orderBy: { created_at: 'desc' },
  });

  return {
    items: rows.map((row) => ({
      id: row.id,
      name: row.name,
      details: row.details ?? '',
      status: row.status ?? null,
      documentIds: row.roles_details
        .filter((item) => item.ref_table === 'document_library' && item.ref_id != null)
        .map((item) => String(item.ref_id)),
      trainingIds: row.roles_details
        .filter((item) => item.ref_table === 'training_library' && item.ref_id != null)
        .map((item) => String(item.ref_id)),
      otherTags: row.roles_details
        .filter((item) => item.ref_table === 'role_other_tag' && item.ref_name)
        .map((item) => item.ref_name ?? ''),
      updated_at: (row.updated_at ?? row.created_at ?? new Date()).toISOString(),
    })),
  };
}

export async function createPlatformRoleTemplate(input: RoleTemplateInput, actorUserId: bigint) {
  const created = await prismaClient.roles.create({
    data: {
      company_id: null,
      name: input.name,
      details: input.details ?? null,
      status: input.status ?? 'start',
      updated_at: new Date(),
    },
  });

  await syncRoleTemplateDetails(created.id, input);

  await writePlatformAudit({
    actorUserId,
    action: 'platform.role_template.create',
    resourceType: 'roles',
    resourceId: created.id,
    metadata: { global: true, name: created.name },
  });

  return { id: created.id, name: created.name };
}

export async function updatePlatformRoleTemplate(id: string, input: Partial<RoleTemplateInput>, actorUserId: bigint) {
  const existing = await prismaClient.roles.findFirst({
    where: { id, company_id: null },
    select: { id: true, name: true },
  });
  if (!existing) throw new Error('Role template not found');

  const updated = await prismaClient.roles.update({
    where: { id },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.details !== undefined ? { details: input.details } : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      updated_at: new Date(),
    },
  });

  if (input.documentIds !== undefined || input.trainingIds !== undefined || input.otherTags !== undefined) {
    await syncRoleTemplateDetails(id, {
      name: updated.name,
      details: updated.details ?? null,
      status: (updated.status as 'start' | 'pause' | 'stop' | null) ?? 'start',
      documentIds: input.documentIds ?? [],
      trainingIds: input.trainingIds ?? [],
      otherTags: input.otherTags ?? [],
    });
  }

  await writePlatformAudit({
    actorUserId,
    action: 'platform.role_template.update',
    resourceType: 'roles',
    resourceId: updated.id,
    metadata: { global: true, name: updated.name },
  });

  return { id: updated.id, name: updated.name };
}
