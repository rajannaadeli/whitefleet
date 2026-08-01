import { Router, type Request, type Response } from 'express';
import { requireSupabaseAuth } from '../../middleware/supabaseAuth';
import { prismaClient } from '../../prisma/client';
import { resolveCompanyAdmin, resolveCompanyActor } from '../../lib/resolve-company-scope';
import { stringifyError, formatDate } from '../../lib/utils';

const router = Router();

type LibraryKind = 'information' | 'training';

type CreateLibraryBody = {
  sourceType?: 'custom' | 'whitefleet';
  name?: string;
  details?: string | null;
  status?: 'start' | 'pause' | 'stop';
  template?: {
    id?: string;
    name?: string;
    details?: string | null;
    status?: 'start' | 'pause' | 'stop' | null;
  };
};

type LibraryStatus = 'start' | 'pause' | 'stop';

function parseKind(value: string): LibraryKind {
  if (value === 'information' || value === 'training') return value;
  throw new Error('Unsupported library kind');
}

async function listCompanyLibrary(kind: LibraryKind, companyId: string) {
  const rows =
    kind === 'information'
      ? await prismaClient.information_library.findMany({
          where: { company_id: companyId },
          orderBy: { created_at: 'desc' },
        })
      : await prismaClient.training_library.findMany({
          where: { company_id: companyId },
          orderBy: { created_at: 'desc' },
        });

  return rows.map((row) => ({
    id: String(row.id),
    name: row.name ?? '',
    details: row.details ?? '',
    status: row.status ?? null,
    createdAt: formatDate(row.created_at),
    updatedAt: formatDate(row.updated_at ?? row.created_at),
  }));
}

async function listGlobalTemplates(kind: LibraryKind) {
  const rows =
    kind === 'information'
      ? await prismaClient.information_library.findMany({
          where: { global: true, OR: [{ status: 'start' }, { status: 'active' }] },
          orderBy: { created_at: 'desc' },
        })
      : await prismaClient.training_library.findMany({
          where: { global: true, OR: [{ status: 'start' }, { status: 'active' }] },
          orderBy: { created_at: 'desc' },
        });

  return rows.map((row) => ({
    id: String(row.id),
    name: row.name ?? '',
    details: row.details ?? '',
    status: row.status ?? null,
    createdAt: formatDate(row.created_at),
    updatedAt: formatDate(row.updated_at ?? row.created_at),
  }));
}

async function createCompanyLibraryItem(kind: LibraryKind, companyId: string, body: CreateLibraryBody) {
  const normalizeStatus = (value?: string | null): LibraryStatus => {
    if (value === 'start' || value === 'active') return 'start';
    if (value === 'pause' || value === 'inactive') return 'pause';
    return 'stop';
  };

  const payload =
    body.sourceType === 'whitefleet' && body.template
      ? {
          name: String(body.template.name ?? '').trim(),
          details: body.template.details ?? null,
          status: normalizeStatus(body.template.status),
        }
      : {
          name: String(body.name ?? '').trim(),
          details: body.details ?? null,
          status: (body.status ?? 'start') as LibraryStatus,
        };

  if (!payload.name) throw new Error('Name is required');

  const created =
    kind === 'information'
      ? await prismaClient.information_library.create({
          data: {
            company_id: companyId,
            global: false,
            name: payload.name,
            details: payload.details,
            status: payload.status,
            updated_at: new Date(),
          },
        })
      : await prismaClient.training_library.create({
          data: {
            company_id: companyId,
            global: false,
            name: payload.name,
            details: payload.details,
            status: payload.status,
            updated_at: new Date(),
          },
        });

  return { id: String(created.id), name: created.name ?? '' };
}

router.get('/:kind', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const kind = parseKind(String(req.params.kind));
    const actor = await resolveCompanyActor(req);
    const data = await listCompanyLibrary(kind, actor.companyId);
    return res.status(200).json({ success: true, data });
  } catch (error) {
    const msg = stringifyError(error);
    return res.status(msg === 'Unauthorized' ? 401 : 400).json({ success: false, error: msg });
  }
});

router.get('/templates/:kind', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const kind = parseKind(String(req.params.kind));
    const data = await listGlobalTemplates(kind);
    return res.status(200).json({ success: true, data });
  } catch (error) {
    const msg = stringifyError(error);
    return res.status(400).json({ success: false, error: msg });
  }
});

router.post('/:kind', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const kind = parseKind(String(req.params.kind));
    const actor = await resolveCompanyAdmin(req);
    const data = await createCompanyLibraryItem(kind, actor.companyId, req.body as CreateLibraryBody);
    return res.status(201).json({ success: true, data });
  } catch (error) {
    const msg = stringifyError(error);
    const status = msg.startsWith('Forbidden') ? 403 : msg === 'Unauthorized' ? 401 : 400;
    return res.status(status).json({ success: false, error: msg });
  }
});

router.patch('/:kind/:id', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const kind = parseKind(String(req.params.kind));
    const actor = await resolveCompanyAdmin(req);
    const id = BigInt(String(req.params.id));
    const body = req.body as { name?: string; details?: string | null; status?: LibraryStatus };

    if (kind === 'information') {
      const row = await prismaClient.information_library.findFirst({ where: { id, company_id: actor.companyId } });
      if (!row) return res.status(404).json({ success: false, error: 'Item not found' });
      await prismaClient.information_library.update({
        where: { id },
        data: { name: body.name?.trim() ?? row.name, details: body.details !== undefined ? body.details : row.details, status: body.status ?? row.status, updated_at: new Date() },
      });
    } else {
      const row = await prismaClient.training_library.findFirst({ where: { id, company_id: actor.companyId } });
      if (!row) return res.status(404).json({ success: false, error: 'Item not found' });
      await prismaClient.training_library.update({
        where: { id },
        data: { name: body.name?.trim() ?? row.name, details: body.details !== undefined ? body.details : row.details, status: body.status ?? row.status, updated_at: new Date() },
      });
    }
    return res.status(200).json({ success: true });
  } catch (error) {
    const msg = stringifyError(error);
    return res.status(msg.startsWith('Forbidden') ? 403 : 400).json({ success: false, error: msg });
  }
});

router.delete('/:kind/:id', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const kind = parseKind(String(req.params.kind));
    const actor = await resolveCompanyAdmin(req);
    const id = BigInt(String(req.params.id));

    if (kind === 'information') {
      const row = await prismaClient.information_library.findFirst({ where: { id, company_id: actor.companyId } });
      if (!row) return res.status(404).json({ success: false, error: 'Item not found' });
      await prismaClient.information_library.delete({ where: { id } });
    } else {
      const row = await prismaClient.training_library.findFirst({ where: { id, company_id: actor.companyId } });
      if (!row) return res.status(404).json({ success: false, error: 'Item not found' });
      await prismaClient.training_library.delete({ where: { id } });
    }
    return res.status(204).send();
  } catch (error) {
    const msg = stringifyError(error);
    return res.status(msg.startsWith('Forbidden') ? 403 : 400).json({ success: false, error: msg });
  }
});

export const contentLibrariesController = router;

