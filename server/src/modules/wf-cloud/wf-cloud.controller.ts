import { Router, type Request, type Response } from 'express';
import { requireSupabaseAuth } from '../../middleware/supabaseAuth';
import { prismaClient } from '../../prisma/client';
import { resolveCompanyActor, isCompanyAdmin } from '../../lib/resolve-company-scope';
import { stringifyError, formatPersonName } from '../../lib/utils';

const router = Router();

function buildUserName(user: {
  first_name?: string | null;
  last_name?: string | null;
  email?: string | null;
}): string {
  const full = `${user.first_name ?? ''} ${user.last_name ?? ''}`.trim();
  return full || user.email || 'Unknown user';
}

/** Collect string values that look like storage URLs from task completion JSON. */
function collectFileLikeStrings(value: unknown, out: string[], depth = 0): void {
  if (depth > 12) return;
  if (value == null) return;
  if (typeof value === 'string') {
    const t = value.trim();
    if (
      t.startsWith('http://') ||
      t.startsWith('https://') ||
      t.startsWith('/') ||
      t.startsWith('storage/') ||
      t.includes('.supabase.co')
    ) {
      out.push(t);
    }
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((v) => collectFileLikeStrings(v, out, depth + 1));
    return;
  }
  if (typeof value === 'object') {
    Object.values(value as object).forEach((v) => collectFileLikeStrings(v, out, depth + 1));
  }
}

router.get('/files', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const uid = req.supabaseAuth?.supabaseUserId;
    if (!uid) return res.status(401).json({ success: false, error: 'Unauthorized' });

    const actor = await resolveCompanyActor(req);
    const companyId = actor.companyId;
    const me = { id: actor.userId };

    const admin = await isCompanyAdmin(me.id, companyId);

    const companyUserRows = await prismaClient.user_details.findMany({
      where: { company_id: companyId },
      select: { user_id: true },
    });
    const companyUserIds = companyUserRows.map((r) => r.user_id).filter((id): id is bigint => id != null);
    if (companyUserIds.length === 0) {
      return res.status(200).json({
        success: true,
        data: { isCompanyAdmin: admin, categories: [] },
      });
    }

    const allowedUserIds = admin ? companyUserIds : companyUserIds.filter((id) => id === me.id);

    const userDocs = await prismaClient.user_documents.findMany({
      where: {
        user_id: { in: allowedUserIds },
      },
      include: {
        users: {
          select: { id: true, email: true, first_name: true, last_name: true },
        },
        document_library: { select: { name: true } },
      },
      orderBy: { created_at: 'desc' },
      take: 500,
    });

    const complianceItems = userDocs.map((ud) => {
      const paths = [
        ud.file_path,
        ud.front_image,
        ud.back_image,
        ...(ud.images ?? []),
      ].filter((p): p is string => Boolean(p && String(p).trim()));
      const preview = paths[0] ?? '';
      return {
        id: String(ud.id),
        kind: 'compliance_document' as const,
        title: ud.document_library?.name ? `${ud.document_library.name} (${ud.status ?? 'pending'})` : `Document #${ud.id}`,
        fileUrl: preview,
        fileLabel: paths.length > 1 ? `${paths.length} files` : undefined,
        uploadedAt: formatDate(ud.uploaded_at ?? ud.created_at),
        ownerName: ud.users ? buildUserName(ud.users) : '—',
        ownerUserId: ud.users ? String(ud.users.id) : '',
        meta: paths.join('\n'),
        canDelete: admin || ud.user_id === me.id,
      };
    });

    const taskLogs = await prismaClient.task_completion_logs.findMany({
      where: {
        user_id: { in: allowedUserIds },
        tasks: {
          task_templates: { company_id: companyId },
        },
      },
      include: {
        tasks: { select: { id: true, title: true } },
        users: { select: { id: true, email: true, first_name: true, last_name: true } },
      },
      orderBy: { created_at: 'desc' },
      take: 300,
    });

    const taskItems: {
      id: string;
      kind: 'task_completion';
      title: string;
      fileUrl: string;
      uploadedAt: string | null;
      ownerName: string;
      ownerUserId: string;
      meta?: string;
      canDelete: boolean;
    }[] = [];

    for (const log of taskLogs) {
      const urls: string[] = [];
      collectFileLikeStrings(log.completion_data, urls);
      const unique = Array.from(new Set(urls));
      const taskTitle = log.tasks?.title ?? `Task #${log.task_id ?? ''}`;
      unique.forEach((url, idx) => {
        taskItems.push({
          id: `task:${log.id}:${idx}`,
          kind: 'task_completion',
          title: `${taskTitle} — file ${idx + 1}`,
          fileUrl: url,
          uploadedAt: formatDate(log.completed_at ?? log.created_at),
          ownerName: log.users ? buildUserName(log.users) : '—',
          ownerUserId: log.users ? String(log.users.id) : '',
          meta: 'Task completion upload',
          canDelete: false,
        });
      });
    }

    const chatAttachments = await prismaClient.attachments.findMany({
      where: {
        ...(admin
          ? {}
          : {
              uploaded_by: me.id,
            }),
        messages: {
          chat_rooms: { company_id: companyId },
        },
      },
      include: {
        users: { select: { id: true, email: true, first_name: true, last_name: true } },
        messages: {
          select: {
            id: true,
            chat_id: true,
            created_at: true,
            chat_rooms: { select: { name: true } },
          },
        },
      },
      orderBy: { created_at: 'desc' },
      take: 300,
    });

    const chatItems = chatAttachments.map((a) => {
      const path = a.object_path?.startsWith('http')
        ? a.object_path
        : `/${a.bucket}/${a.object_path}`;
      return {
        id: a.id,
        kind: 'chat_attachment' as const,
        title: a.messages?.chat_rooms?.name
          ? `Chat: ${a.messages.chat_rooms.name}`
          : `Message file`,
        fileUrl: path,
        fileLabel: a.mime_type ?? undefined,
        uploadedAt: formatDate(a.created_at),
        ownerName: a.users ? buildUserName(a.users) : '—',
        ownerUserId: a.users ? String(a.users.id) : '',
        meta: a.size != null ? `${a.size} bytes` : undefined,
        canDelete: admin || a.uploaded_by === me.id,
      };
    });

    return res.status(200).json({
      success: true,
      data: {
        isCompanyAdmin: admin,
        categories: [
          {
            key: 'compliance_document',
            label: 'Documents',
            description:
              'Document library uploads and individual records (licences, forms, and assigned documents for your organisation).',
            items: complianceItems,
          },
          {
            key: 'task_completion',
            label: 'Tasks & individual training',
            description:
              'Files from task completions and training-related work (read-only here; manage tasks under Operations).',
            items: taskItems,
          },
          {
            key: 'chat_attachment',
            label: 'Chat & shared files',
            description: 'Attachments shared in company chats and messages.',
            items: chatItems,
          },
        ],
      },
    });
  } catch (error) {
    const msg = stringifyError(error);
    const status = msg === 'Unauthorized' ? 401 : msg.includes('No company') ? 400 : 400;
    return res.status(status).json({ success: false, error: msg });
  }
});

function formatDate(value: Date | null | undefined): string | null {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
}

router.delete('/files/:kind/:id', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const uid = req.supabaseAuth?.supabaseUserId;
    if (!uid) return res.status(401).json({ success: false, error: 'Unauthorized' });

    const kind = String(req.params.kind ?? '');
    const rawId = req.params.id;
    const id = Array.isArray(rawId) ? rawId[0] : rawId;
    if (!id) return res.status(400).json({ success: false, error: 'Missing id' });
    const actor = await resolveCompanyActor(req);
    const companyId = actor.companyId;
    const me = { id: actor.userId };
    const admin = await isCompanyAdmin(me.id, companyId);

    if (kind === 'compliance_document') {
      const docId = BigInt(id);
      const row = await prismaClient.user_documents.findFirst({
        where: {
          id: docId,
          users: {
            user_details: { some: { company_id: companyId } },
          },
        },
      });
      if (!row) {
        return res.status(404).json({ success: false, error: 'Document not found' });
      }
      if (!admin && row.user_id !== me.id) {
        return res.status(403).json({ success: false, error: 'Forbidden' });
      }
      await prismaClient.user_documents.delete({ where: { id: docId } });
      return res.status(200).json({ success: true });
    }

    if (kind === 'chat_attachment') {
      const att = await prismaClient.attachments.findFirst({
        where: {
          id,
          messages: {
            chat_rooms: { company_id: companyId },
          },
        },
        include: {
          messages: {
            include: { chat_rooms: true },
          },
        },
      });
      if (!att) {
        return res.status(404).json({ success: false, error: 'Attachment not found' });
      }
      if (!admin && att.uploaded_by !== me.id) {
        return res.status(403).json({ success: false, error: 'Forbidden' });
      }
      await prismaClient.attachments.delete({ where: { id } });
      return res.status(200).json({ success: true });
    }

    return res.status(400).json({ success: false, error: 'Unsupported kind for delete' });
  } catch (error) {
    const msg = stringifyError(error);
    return res.status(400).json({ success: false, error: msg });
  }
});

export const wfCloudController = router;
