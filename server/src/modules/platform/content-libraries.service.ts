import { prismaClient } from '../../prisma/client';
import { writePlatformAudit } from './platform.audit';

export type PlatformLibraryKind = 'information' | 'training';

type UpsertPlatformLibraryInput = {
  name: string;
  details?: string | null;
  status?: 'start' | 'pause' | 'stop';
};

export async function listPlatformLibrary(kind: PlatformLibraryKind) {
  const rows =
    kind === 'information'
      ? await prismaClient.information_library.findMany({
          where: { global: true },
          orderBy: { created_at: 'desc' },
        })
      : await prismaClient.training_library.findMany({
          where: { global: true },
          orderBy: { created_at: 'desc' },
        });

  return {
    items: rows.map((row) => ({
      id: row.id.toString(),
      name: row.name ?? '',
      details: row.details ?? '',
      status: row.status ?? null,
      created_at: row.created_at.toISOString(),
      updated_at: (row.updated_at ?? row.created_at).toISOString(),
    })),
  };
}

export async function createPlatformLibrary(
  kind: PlatformLibraryKind,
  input: UpsertPlatformLibraryInput,
  actorUserId: bigint,
) {
  const created =
    kind === 'information'
      ? await prismaClient.information_library.create({
          data: {
            company_id: null,
            global: true,
            name: input.name,
            details: input.details ?? null,
            status: input.status ?? 'start',
            updated_at: new Date(),
          },
        })
      : await prismaClient.training_library.create({
          data: {
            company_id: null,
            global: true,
            name: input.name,
            details: input.details ?? null,
            status: input.status ?? 'start',
            updated_at: new Date(),
          },
        });

  await writePlatformAudit({
    actorUserId,
    action: `platform.${kind}.create`,
    resourceType: `${kind}_library`,
    resourceId: created.id.toString(),
    metadata: { global: true, name: created.name },
  });

  return { id: created.id.toString(), name: created.name ?? '' };
}

export async function updatePlatformLibrary(
  kind: PlatformLibraryKind,
  id: bigint,
  input: Partial<UpsertPlatformLibraryInput>,
  actorUserId: bigint,
) {
  const existing =
    kind === 'information'
      ? await prismaClient.information_library.findFirst({
          where: { id, global: true },
          select: { id: true, name: true },
        })
      : await prismaClient.training_library.findFirst({
          where: { id, global: true },
          select: { id: true, name: true },
        });

  if (!existing) throw new Error('Library item not found');

  const updated =
    kind === 'information'
      ? await prismaClient.information_library.update({
          where: { id },
          data: {
            ...(input.name !== undefined ? { name: input.name } : {}),
            ...(input.details !== undefined ? { details: input.details } : {}),
            ...(input.status !== undefined ? { status: input.status } : {}),
            updated_at: new Date(),
          },
        })
      : await prismaClient.training_library.update({
          where: { id },
          data: {
            ...(input.name !== undefined ? { name: input.name } : {}),
            ...(input.details !== undefined ? { details: input.details } : {}),
            ...(input.status !== undefined ? { status: input.status } : {}),
            updated_at: new Date(),
          },
        });

  await writePlatformAudit({
    actorUserId,
    action: `platform.${kind}.update`,
    resourceType: `${kind}_library`,
    resourceId: updated.id.toString(),
    metadata: { global: true, name: updated.name },
  });

  return { id: updated.id.toString(), name: updated.name ?? '' };
}
