import { Router, type Request, type Response } from 'express';
import { requireSupabaseAuth } from '../../middleware/supabaseAuth';
import { prismaClient } from '../../prisma/client';
import { resolveCompanyActor, resolveCompanyAdmin } from '../../lib/resolve-company-scope';
import { stringifyError } from '../../lib/utils';

const router = Router();

function parseDate(value: unknown): Date | null {
  const raw = String(value ?? '').trim();
  if (!raw) return null;
  const d = new Date(raw);
  return isNaN(d.getTime()) ? null : d;
}

function mapEvent(r: {
  id: bigint;
  company_id: string;
  title: string;
  description: string | null;
  start_date: Date;
  end_date: Date | null;
  location: string | null;
  type: string | null;
  all_day: boolean | null;
  created_by: bigint | null;
  created_at: Date;
}) {
  return {
    id: String(r.id),
    title: r.title,
    description: r.description ?? null,
    start_date: r.start_date.toISOString(),
    end_date: r.end_date?.toISOString() ?? null,
    location: r.location ?? null,
    type: r.type ?? 'meeting',
    all_day: r.all_day ?? false,
    created_by: r.created_by ? String(r.created_by) : null,
    created_at: r.created_at.toISOString(),
  };
}

// GET  /api/calendar/events?companyId=&startDate=YYYY-MM-DD&endDate=YYYY-MM-DD
router.get('/events', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolveCompanyActor(req);
    const startDate = parseDate(req.query.startDate);
    const endDate = parseDate(req.query.endDate);

    const rows = await prismaClient.company_events.findMany({
      where: {
        company_id: actor.companyId,
        ...(startDate || endDate
          ? {
              start_date: {
                ...(startDate ? { gte: startDate } : {}),
                ...(endDate ? { lte: endDate } : {}),
              },
            }
          : {}),
      },
      orderBy: { start_date: 'asc' },
    });

    return res.status(200).json({ success: true, data: rows.map(mapEvent) });
  } catch (e) {
    return res.status(400).json({ success: false, error: stringifyError(e) });
  }
});

// POST /api/calendar/events
router.post('/events', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolveCompanyAdmin(req);
    const body = req.body as {
      title?: string;
      description?: string;
      startDate?: string;
      endDate?: string;
      location?: string;
      type?: string;
      allDay?: boolean;
    };

    const title = String(body.title ?? '').trim();
    if (!title) return res.status(400).json({ success: false, error: 'title is required' });

    const startDate = parseDate(body.startDate);
    if (!startDate) return res.status(400).json({ success: false, error: 'startDate is required and must be a valid date' });

    // Resolve the author's user ID
    const user = await prismaClient.users.findFirst({
      where: { supabase_auth_id: req.supabaseAuth?.supabaseUserId },
      select: { id: true },
    });

    const row = await prismaClient.company_events.create({
      data: {
        company_id: actor.companyId,
        title,
        description: body.description?.trim() || null,
        start_date: startDate,
        end_date: parseDate(body.endDate),
        location: body.location?.trim() || null,
        type: body.type || 'meeting',
        all_day: body.allDay ?? false,
        created_by: user?.id ?? null,
        updated_at: new Date(),
      },
    });

    return res.status(201).json({ success: true, data: mapEvent(row) });
  } catch (e) {
    return res.status(400).json({ success: false, error: stringifyError(e) });
  }
});

// PATCH /api/calendar/events/:id
router.patch('/events/:id', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolveCompanyAdmin(req);
    const id = BigInt(String(req.params.id));
    const existing = await prismaClient.company_events.findFirst({ where: { id, company_id: actor.companyId } });
    if (!existing) return res.status(404).json({ success: false, error: 'Event not found' });

    const body = req.body as {
      title?: string;
      description?: string;
      startDate?: string;
      endDate?: string;
      location?: string;
      type?: string;
      allDay?: boolean;
    };

    const updated = await prismaClient.company_events.update({
      where: { id },
      data: {
        title: body.title?.trim() ?? existing.title,
        description: body.description !== undefined ? (body.description.trim() || null) : existing.description,
        start_date: parseDate(body.startDate) ?? existing.start_date,
        end_date: body.endDate !== undefined ? parseDate(body.endDate) : existing.end_date,
        location: body.location !== undefined ? (body.location.trim() || null) : existing.location,
        type: body.type ?? existing.type,
        all_day: body.allDay ?? existing.all_day,
        updated_at: new Date(),
      },
    });

    return res.status(200).json({ success: true, data: mapEvent(updated) });
  } catch (e) {
    return res.status(400).json({ success: false, error: stringifyError(e) });
  }
});

// DELETE /api/calendar/events/:id
router.delete('/events/:id', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolveCompanyAdmin(req);
    const id = BigInt(String(req.params.id));
    const existing = await prismaClient.company_events.findFirst({ where: { id, company_id: actor.companyId } });
    if (!existing) return res.status(404).json({ success: false, error: 'Event not found' });
    await prismaClient.company_events.delete({ where: { id } });
    return res.status(204).send();
  } catch (e) {
    return res.status(400).json({ success: false, error: stringifyError(e) });
  }
});

export const calendarController = router;
