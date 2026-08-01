import { Prisma } from '@prisma/client';
import { prismaClient } from '../../prisma/client';
import { writePlatformAudit } from './platform.audit';

export type CollectionMode = 'manual' | 'automatic';
export type DocumentJurisdiction = 'australian' | 'international';

export function parseCollectionMode(v: unknown): CollectionMode {
  const s = String(v ?? 'manual').toLowerCase();
  return s === 'automatic' ? 'automatic' : 'manual';
}

export function parseJurisdiction(v: unknown): DocumentJurisdiction {
  const s = String(v ?? 'international').toLowerCase();
  return s === 'australian' || s === 'au' ? 'australian' : 'international';
}

type UpsertPlatformDocumentInput = {
  name: string;
  type: 'upload' | 'attachment';
  details?: string | null;
  expiry_required?: boolean;
  frontside?: boolean;
  backside?: boolean;
  file?: boolean;
  file_length?: number;
  required?: boolean;
  attachment?: string | null;
  status?: 'start' | 'pause' | 'stop';
  collection_mode?: unknown;
  jurisdiction?: unknown;
  // Worker Wallet catalogue (global rows only) — see docs §10.6.
  wallet_eligible?: boolean;
  wallet_category?: string | null;
  wallet_fields?: unknown; // CatalogueField[]
};

function mapGlobalDocumentRow(row: {
  id: bigint;
  name: string | null;
  type: string | null;
  details: string | null;
  expiry_required: boolean | null;
  frontside: boolean | null;
  backside: boolean | null;
  file: boolean | null;
  file_length: unknown;
  required: boolean | null;
  attachment: string | null;
  status: unknown;
  document_version: number;
  collection_mode: string | null;
  jurisdiction: string | null;
  created_at: Date;
  updated_at: Date | null;
}) {
  return {
    id: row.id.toString(),
    name: row.name ?? '',
    type: row.type ?? 'upload',
    details: row.details ?? '',
    expiry_required: Boolean(row.expiry_required),
    frontside: Boolean(row.frontside),
    backside: Boolean(row.backside),
    file: Boolean(row.file),
    file_length: row.file_length != null ? Number(row.file_length) : 0,
    required: Boolean(row.required),
    attachment: row.attachment ?? null,
    status: row.status ?? null,
    document_version: row.document_version ?? 1,
    collection_mode: parseCollectionMode(row.collection_mode),
    jurisdiction: parseJurisdiction(row.jurisdiction),
    created_at: row.created_at.toISOString(),
    updated_at: (row.updated_at ?? row.created_at).toISOString(),
  };
}

export async function listPlatformDocuments(search?: string) {
  const q = search?.trim();
  const rows = await prismaClient.document_library.findMany({
    where: {
      global: true,
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: 'insensitive' } },
              { type: { contains: q, mode: 'insensitive' } },
            ],
          }
        : {}),
    },
    orderBy: { created_at: 'desc' },
  });

  return {
    items: rows.map((row) => mapGlobalDocumentRow(row)),
  };
}

export async function getPlatformDocumentById(id: bigint) {
  const row = await prismaClient.document_library.findFirst({
    where: { id, global: true },
  });
  if (!row) return null;
  return mapGlobalDocumentRow(row);
}

export async function createPlatformDocument(input: UpsertPlatformDocumentInput, actorUserId: bigint) {
  const created = await prismaClient.document_library.create({
    data: {
      company_id: null,
      global: true,
      name: input.name,
      type: input.type,
      details: input.details ?? null,
      expiry_required: Boolean(input.expiry_required),
      frontside: Boolean(input.frontside),
      backside: Boolean(input.backside),
      file: Boolean(input.file),
      file_length: Number(input.file_length ?? 0),
      required: Boolean(input.required),
      attachment: input.attachment ?? null,
      status: input.status ?? 'start',
      document_version: 1,
      collection_mode: parseCollectionMode(input.collection_mode),
      jurisdiction: parseJurisdiction(input.jurisdiction),
      wallet_eligible: Boolean(input.wallet_eligible),
      wallet_category: input.wallet_category ?? null,
      wallet_fields: (input.wallet_fields ?? undefined) as Prisma.InputJsonValue | undefined,
      updated_at: new Date(),
    },
  });

  await writePlatformAudit({
    actorUserId,
    action: 'platform.document.create',
    resourceType: 'document_library',
    resourceId: created.id.toString(),
    metadata: { global: true, name: created.name },
  });

  return {
    id: created.id.toString(),
    name: created.name ?? '',
    document_version: created.document_version ?? 1,
  };
}

export async function updatePlatformDocument(
  id: bigint,
  input: Partial<UpsertPlatformDocumentInput>,
  actorUserId: bigint,
) {
  const existing = await prismaClient.document_library.findFirst({
    where: { id, global: true },
    select: { id: true, name: true },
  });

  if (!existing) throw new Error('Document not found');

  const updated = await prismaClient.document_library.update({
    where: { id },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.type !== undefined ? { type: input.type } : {}),
      ...(input.details !== undefined ? { details: input.details } : {}),
      ...(input.expiry_required !== undefined ? { expiry_required: input.expiry_required } : {}),
      ...(input.frontside !== undefined ? { frontside: input.frontside } : {}),
      ...(input.backside !== undefined ? { backside: input.backside } : {}),
      ...(input.file !== undefined ? { file: input.file } : {}),
      ...(input.file_length !== undefined ? { file_length: input.file_length } : {}),
      ...(input.required !== undefined ? { required: input.required } : {}),
      ...(input.attachment !== undefined ? { attachment: input.attachment } : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(input.collection_mode !== undefined
        ? { collection_mode: parseCollectionMode(input.collection_mode) }
        : {}),
      ...(input.jurisdiction !== undefined ? { jurisdiction: parseJurisdiction(input.jurisdiction) } : {}),
      ...(input.wallet_eligible !== undefined ? { wallet_eligible: input.wallet_eligible } : {}),
      ...(input.wallet_category !== undefined ? { wallet_category: input.wallet_category } : {}),
      ...(input.wallet_fields !== undefined
        ? { wallet_fields: input.wallet_fields as Prisma.InputJsonValue }
        : {}),
      document_version: { increment: 1 },
      updated_at: new Date(),
    },
  });

  await writePlatformAudit({
    actorUserId,
    action: 'platform.document.update',
    resourceType: 'document_library',
    resourceId: updated.id.toString(),
    metadata: { global: true, name: updated.name },
  });

  return {
    id: updated.id.toString(),
    name: updated.name ?? '',
    document_version: updated.document_version ?? 1,
  };
}

export async function deletePlatformDocument(id: bigint, actorUserId: bigint) {
  const existing = await prismaClient.document_library.findFirst({
    where: { id, global: true },
    select: { id: true, name: true },
  });

  if (!existing) throw new Error('Document not found');

  const [submissionCount, roleRefCount] = await Promise.all([
    prismaClient.user_documents.count({ where: { document_library_id: id } }),
    prismaClient.roles_details.count({
      where: { ref_table: 'document_library', ref_id: id },
    }),
  ]);

  if (submissionCount > 0) {
    throw new Error(
      `Cannot delete: ${submissionCount} user submission(s) reference this template. Archive it instead (set status to Draft).`,
    );
  }
  if (roleRefCount > 0) {
    throw new Error(
      `Cannot delete: ${roleRefCount} role requirement(s) still reference this document. Remove it from roles first.`,
    );
  }

  await prismaClient.document_library.delete({ where: { id } });

  await writePlatformAudit({
    actorUserId,
    action: 'platform.document.delete',
    resourceType: 'document_library',
    resourceId: id.toString(),
    metadata: { global: true, name: existing.name },
  });

  return { ok: true as const };
}
