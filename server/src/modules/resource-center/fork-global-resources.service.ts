import type { Prisma } from '@prisma/client';
import { prismaClient } from '../../prisma/client';

export class ForkGlobalResourceError extends Error {
  constructor(message: string, readonly code: 'NOT_FOUND' | 'NOT_GLOBAL' | 'DUPLICATE') {
    super(message);
    this.name = 'ForkGlobalResourceError';
  }
}

export async function forkGlobalDocument(sourceGlobalId: bigint, companyId: string) {
  const source = await prismaClient.document_library.findFirst({
    where: { id: sourceGlobalId, global: true, company_id: null },
  });
  if (!source) throw new ForkGlobalResourceError('Global document not found', 'NOT_FOUND');

  const existingFork = await prismaClient.document_library.findFirst({
    where: { company_id: companyId, source_global_document_id: sourceGlobalId },
    select: { id: true, name: true },
  });
  if (existingFork) {
    return {
      id: existingFork.id.toString(),
      name: existingFork.name ?? '',
      alreadyForked: true as const,
    };
  }

  const created = await prismaClient.document_library.create({
    data: {
      company_id: companyId,
      global: false,
      source_global_document_id: sourceGlobalId,
      name: source.name,
      type: source.type,
      details: source.details,
      expiry_required: source.expiry_required,
      frontside: source.frontside,
      backside: source.backside,
      file: source.file,
      file_length: source.file_length,
      required: source.required,
      attachment: source.attachment,
      status: source.status,
      collection_mode: source.collection_mode ?? 'manual',
      jurisdiction: source.jurisdiction ?? 'international',
      updated_at: new Date(),
    },
  });

  return {
    id: created.id.toString(),
    name: created.name ?? '',
    alreadyForked: false as const,
  };
}

export async function forkGlobalInventoryTemplate(sourceGlobalId: string, companyId: string) {
  const source = await prismaClient.inventory_templates.findFirst({
    where: { id: sourceGlobalId, global: true, company_id: null },
  });
  if (!source) throw new ForkGlobalResourceError('Global inventory template not found', 'NOT_FOUND');

  const dup = await prismaClient.inventory_templates.findFirst({
    where: { company_id: companyId, source_global_template_id: sourceGlobalId },
    select: { id: true },
  });
  if (dup) {
    throw new ForkGlobalResourceError('Already forked for this company', 'DUPLICATE');
  }

  const created = await prismaClient.inventory_templates.create({
    data: {
      company_id: companyId,
      global: false,
      source_global_template_id: sourceGlobalId,
      name: source.name,
      status: source.status,
      is_rentable: source.is_rentable,
      data: source.data as Prisma.InputJsonValue | undefined,
      default_payment: source.default_payment as Prisma.InputJsonValue | undefined,
    },
  });

  return { id: created.id, name: created.name };
}

export async function forkGlobalTaskTemplate(sourceGlobalId: number, companyId: string) {
  const source = await prismaClient.task_templates.findFirst({
    where: { id: sourceGlobalId, global: true, company_id: null },
    include: { task_template_items: true },
  });
  if (!source) throw new ForkGlobalResourceError('Global task template not found', 'NOT_FOUND');

  const dup = await prismaClient.task_templates.findFirst({
    where: { company_id: companyId, source_global_template_id: sourceGlobalId },
    select: { id: true },
  });
  if (dup) {
    throw new ForkGlobalResourceError('Already forked for this company', 'DUPLICATE');
  }

  const created = await prismaClient.task_templates.create({
    data: {
      company_id: companyId,
      global: false,
      source_global_template_id: sourceGlobalId,
      name: source.name,
      description: source.description,
      completion_requirements: source.completion_requirements as Prisma.InputJsonValue | undefined,
      custom_fields: source.custom_fields as Prisma.InputJsonValue | undefined,
      status: source.status,
      type: source.type,
      default_payment: source.default_payment as Prisma.InputJsonValue | undefined,
      updated_at: new Date(),
      task_template_items:
        source.task_template_items.length > 0
          ? {
              create: source.task_template_items.map((it) => ({
                item_type: it.item_type,
                status: it.status,
                item_id: it.item_id,
                updated_at: new Date(),
              })),
            }
          : undefined,
    },
  });

  return { id: created.id, name: created.name };
}
