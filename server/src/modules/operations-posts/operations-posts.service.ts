import { prismaClient } from '../../prisma/client';
import { assertCompanyAdmin } from '../auth/auth.service';
import { writePlatformAudit } from '../platform/platform.audit';

export const OPERATIONS_POST_CATEGORIES = ['news', 'update', 'celebration', 'general'] as const;
export type OperationsPostCategory = (typeof OPERATIONS_POST_CATEGORIES)[number];

function normalizeCategory(raw: string | undefined | null): OperationsPostCategory {
  const c = String(raw ?? 'general')
    .toLowerCase()
    .trim();
  return (OPERATIONS_POST_CATEGORIES as readonly string[]).includes(c)
    ? (c as OperationsPostCategory)
    : 'general';
}

function formatAuthor(u: { first_name?: string | null; last_name?: string | null; email?: string | null } | null) {
  if (!u) return 'Unknown';
  const n = `${u.first_name ?? ''} ${u.last_name ?? ''}`.trim();
  return n || u.email || 'Unknown';
}

export async function listEmployeeOperationsPosts(input: {
  userId: bigint;
  companyId?: string | null;
  take?: number;
}) {
  const take = Math.min(input.take ?? 50, 100);

  const memberships = await prismaClient.user_company_memberships.findMany({
    where: { user_id: input.userId, status: 'active' },
    select: { company_id: true },
  });
  const companyIds = memberships.map((m) => m.company_id);

  const focus = input.companyId?.trim() || null;
  const allowedCompanyIds = focus
    ? companyIds.includes(focus)
      ? [focus]
      : []
    : companyIds;

  const where = {
    OR: [
      { company_id: null },
      ...(allowedCompanyIds.length > 0 ? [{ company_id: { in: allowedCompanyIds } }] : []),
    ],
  };

  const rows = await prismaClient.operations_posts.findMany({
    where,
    orderBy: { created_at: 'desc' },
    take,
    include: {
      author: {
        select: { id: true, first_name: true, last_name: true, email: true },
      },
      companies: { select: { id: true, name: true } },
    },
  });

  const distinctPostCompanyIds = [...new Set(rows.map((r) => r.company_id).filter((id): id is string => id != null))];
  let adminCompanyIds = new Set<string>();
  if (distinctPostCompanyIds.length > 0) {
    const [adminLinks, adminDetails] = await Promise.all([
      prismaClient.company_admin.findMany({
        where: { user_id: input.userId, company_id: { in: distinctPostCompanyIds }, is_deleted: { not: true } },
        select: { company_id: true },
      }),
      prismaClient.user_details.findMany({
        where: {
          user_id: input.userId,
          company_id: { in: distinctPostCompanyIds },
          systemrole: 'admin',
        },
        select: { company_id: true },
      }),
    ]);
    const detailSet = new Set(adminDetails.map((d) => d.company_id).filter((id): id is string => id != null));
    adminCompanyIds = new Set(
      adminLinks
        .filter((a) => a.company_id != null && detailSet.has(a.company_id))
        .map((a) => a.company_id as string)
    );
  }

  return rows.map((r) => {
    const cid = r.company_id;
    const canDelete = Boolean(
      cid && (r.author_id === input.userId || adminCompanyIds.has(cid))
    );
    return {
      id: r.id,
      title: r.title,
      body: r.body,
      category: r.category,
      createdAt: r.created_at.toISOString(),
      scope: r.company_id ? ('company' as const) : ('global' as const),
      companyId: r.company_id,
      companyName: r.companies?.name ?? null,
      authorName: formatAuthor(r.author),
      authorId: String(r.author_id),
      canDelete,
    };
  });
}

export async function listCompanyOperationsPostsForAdmin(companyId: string, input: { take?: number; skip?: number }) {
  const take = Math.min(input.take ?? 50, 100);
  const skip = Math.max(input.skip ?? 0, 0);

  const [rows, total] = await Promise.all([
    prismaClient.operations_posts.findMany({
      where: { company_id: companyId },
      orderBy: { created_at: 'desc' },
      take,
      skip,
      include: {
        author: { select: { id: true, first_name: true, last_name: true, email: true } },
      },
    }),
    prismaClient.operations_posts.count({ where: { company_id: companyId } }),
  ]);

  const items = rows.map((r) => ({
    id: r.id,
    title: r.title,
    body: r.body,
    category: r.category,
    createdAt: r.created_at.toISOString(),
    authorName: formatAuthor(r.author),
  }));

  return { items, total };
}

export async function createCompanyOperationsPost(input: {
  companyId: string;
  authorId: bigint;
  title: string;
  body: string;
  category?: string | null;
}) {
  const title = input.title.trim();
  const body = input.body.trim();
  if (!title) throw new Error('title is required');
  if (!body) throw new Error('body is required');

  const row = await prismaClient.operations_posts.create({
    data: {
      company_id: input.companyId,
      author_id: input.authorId,
      title: title.slice(0, 500),
      body,
      category: normalizeCategory(input.category),
    },
    include: {
      author: { select: { first_name: true, last_name: true, email: true } },
    },
  });

  return {
    id: row.id,
    title: row.title,
    body: row.body,
    category: row.category,
    createdAt: row.created_at.toISOString(),
    authorName: formatAuthor(row.author),
  };
}

/** Company-scoped post only. Author may delete own post; company admins may delete any company post. */
export async function deleteCompanyOperationsPost(input: {
  postId: string;
  userId: bigint;
  email: string;
}): Promise<void> {
  const post = await prismaClient.operations_posts.findUnique({
    where: { id: input.postId },
    select: { id: true, company_id: true, author_id: true },
  });
  if (!post?.company_id) {
    throw new Error('Post not found or cannot be deleted here');
  }
  if (post.author_id === input.userId) {
    await prismaClient.operations_posts.delete({ where: { id: post.id } });
    return;
  }
  await assertCompanyAdmin(input.email, post.company_id);
  await prismaClient.operations_posts.delete({ where: { id: post.id } });
}

export async function listGlobalOperationsPostsForPlatform(input: { take?: number; skip?: number }) {
  const take = Math.min(input.take ?? 50, 100);
  const skip = Math.max(input.skip ?? 0, 0);

  const [rows, total] = await Promise.all([
    prismaClient.operations_posts.findMany({
      where: { company_id: null },
      orderBy: { created_at: 'desc' },
      take,
      skip,
      include: {
        author: { select: { id: true, first_name: true, last_name: true, email: true } },
      },
    }),
    prismaClient.operations_posts.count({ where: { company_id: null } }),
  ]);

  const items = rows.map((r) => ({
    id: r.id,
    title: r.title,
    body: r.body,
    category: r.category,
    createdAt: r.created_at.toISOString(),
    authorName: formatAuthor(r.author),
  }));

  return { items, total };
}

export async function createGlobalOperationsPost(input: {
  authorUserId: bigint;
  title: string;
  body: string;
  category?: string | null;
}) {
  const title = input.title.trim();
  const body = input.body.trim();
  if (!title) throw new Error('title is required');
  if (!body) throw new Error('body is required');

  const row = await prismaClient.operations_posts.create({
    data: {
      company_id: null,
      author_id: input.authorUserId,
      title: title.slice(0, 500),
      body,
      category: normalizeCategory(input.category),
    },
    include: {
      author: { select: { first_name: true, last_name: true, email: true } },
    },
  });

  await writePlatformAudit({
    actorUserId: input.authorUserId,
    action: 'operations_post.global.create',
    resourceType: 'operations_post',
    resourceId: row.id,
    metadata: { category: row.category },
  });

  return {
    id: row.id,
    title: row.title,
    body: row.body,
    category: row.category,
    createdAt: row.created_at.toISOString(),
    authorName: formatAuthor(row.author),
  };
}
