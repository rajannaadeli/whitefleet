import { Router, type Request, type Response } from 'express';
import { randomUUID } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { requireSupabaseAuth } from '../../middleware/supabaseAuth';
import { prismaClient } from '../../prisma/client';
import { resolveCompanyActor } from '../../lib/resolve-company-scope';
import { stringifyError } from '../../lib/utils';

const router = Router();

function formatIso(d: Date): string {
  return d.toISOString();
}

type FlowBody = {
  id?: unknown;
  name?: unknown;
  workflowKey?: unknown;
  details?: unknown;
  execution?: unknown;
  durationDays?: unknown;
  lifecycleStatus?: unknown;
  steps?: unknown;
  updatedAt?: unknown;
};

function parseLifecycle(s: unknown): 'draft' | 'production' | 'paused' {
  if (s === 'production') return 'production';
  if (s === 'paused') return 'paused';
  return 'draft';
}

function parseSteps(raw: unknown): Prisma.InputJsonValue {
  if (!Array.isArray(raw)) return [];
  return raw as Prisma.InputJsonValue;
}

function rowToDto(row: {
  id: string;
  name: string;
  workflow_key: string;
  details: string;
  execution: string;
  duration_days: number;
  lifecycle_status: string;
  steps_json: Prisma.JsonValue;
  updated_at: Date;
}) {
  const steps = Array.isArray(row.steps_json) ? row.steps_json : [];
  return {
    id: row.id,
    name: row.name,
    workflowKey: row.workflow_key,
    details: row.details ?? '',
    execution: row.execution === 'parallel' ? 'parallel' : 'sequential',
    durationDays: row.duration_days,
    lifecycleStatus: parseLifecycle(row.lifecycle_status),
    steps,
    updatedAt: formatIso(row.updated_at),
  };
}

/** List flows for the signed-in user's company. */
router.get('/', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const uid = req.supabaseAuth?.supabaseUserId;
    if (!uid) return res.status(401).json({ success: false, error: 'Unauthorized' });

    const { companyId } = await resolveCompanyActor(req);
    const rows = await prismaClient.compliance_automation_flows.findMany({
      where: { company_id: companyId },
      orderBy: { updated_at: 'desc' },
    });

    return res.status(200).json({
      success: true,
      data: rows.map(rowToDto),
    });
  } catch (error) {
    const msg = stringifyError(error);
    const status = msg === 'Unauthorized' ? 401 : 400;
    return res.status(status).json({ success: false, error: msg });
  }
});

/** Create a new compliance automation flow. */
router.post('/', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const uid = req.supabaseAuth?.supabaseUserId;
    if (!uid) return res.status(401).json({ success: false, error: 'Unauthorized' });

    const { companyId } = await resolveCompanyActor(req);
    const body = req.body as FlowBody;

    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!name) return res.status(400).json({ success: false, error: 'name is required' });

    const workflowKey = typeof body.workflowKey === 'string' ? body.workflowKey.trim().slice(0, 120) : name.toLowerCase().replace(/\s+/g, '-');
    const details = typeof body.details === 'string' ? body.details : '';
    const execution = body.execution === 'parallel' ? 'parallel' : 'sequential';
    let durationDays = typeof body.durationDays === 'number' && Number.isFinite(body.durationDays) ? Math.floor(body.durationDays) : 14;
    if (durationDays < 1) durationDays = 1;
    if (durationDays > 3650) durationDays = 3650;
    const lifecycleStatus = parseLifecycle(body.lifecycleStatus);
    const stepsJson = parseSteps(body.steps);

    const created = await prismaClient.compliance_automation_flows.create({
      data: {
        id: randomUUID(),
        company_id: companyId,
        name: name.slice(0, 512),
        workflow_key: workflowKey || 'compliance-flow',
        details,
        execution,
        duration_days: durationDays,
        lifecycle_status: lifecycleStatus,
        steps_json: stepsJson,
      },
    });

    return res.status(201).json({ success: true, data: rowToDto(created) });
  } catch (error) {
    const msg = stringifyError(error);
    const status = msg === 'Unauthorized' ? 401 : 400;
    return res.status(status).json({ success: false, error: msg });
  }
});

/** Update a flow (full body). */
router.put('/:id', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const uid = req.supabaseAuth?.supabaseUserId;
    if (!uid) return res.status(401).json({ success: false, error: 'Unauthorized' });

    const { companyId } = await resolveCompanyActor(req);
    const id = String(req.params.id ?? '').trim();
    if (!id) {
      return res.status(400).json({ success: false, error: 'Missing id' });
    }

    const body = req.body as FlowBody;
    if (body.id != null && String(body.id) !== id) {
      return res.status(400).json({ success: false, error: 'Body id must match URL id' });
    }

    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!name) {
      return res.status(400).json({ success: false, error: 'name is required' });
    }

    const workflowKey =
      typeof body.workflowKey === 'string' ? body.workflowKey.trim().slice(0, 120) : '';
    const details = typeof body.details === 'string' ? body.details : '';
    const execution = body.execution === 'parallel' ? 'parallel' : 'sequential';
    let durationDays = typeof body.durationDays === 'number' && Number.isFinite(body.durationDays) ? Math.floor(body.durationDays) : 14;
    if (durationDays < 1) durationDays = 1;
    if (durationDays > 3650) durationDays = 3650;
    const lifecycleStatus = parseLifecycle(body.lifecycleStatus);
    const stepsJson = parseSteps(body.steps);

    const existing = await prismaClient.compliance_automation_flows.findUnique({
      where: { id },
    });

    if (existing && existing.company_id !== companyId) {
      return res.status(403).json({ success: false, error: 'Forbidden' });
    }

    if (!existing) {
      const created = await prismaClient.compliance_automation_flows.create({
        data: {
          id,
          company_id: companyId,
          name: name.slice(0, 512),
          workflow_key: workflowKey || 'compliance-flow',
          details,
          execution,
          duration_days: durationDays,
          lifecycle_status: lifecycleStatus,
          steps_json: stepsJson,
        },
      });
      return res.status(201).json({ success: true, data: rowToDto(created) });
    }

    const updated = await prismaClient.compliance_automation_flows.update({
      where: { id },
      data: {
        name: name.slice(0, 512),
        workflow_key: workflowKey || existing.workflow_key,
        details,
        execution,
        duration_days: durationDays,
        lifecycle_status: lifecycleStatus,
        steps_json: stepsJson,
      },
    });

    return res.status(200).json({ success: true, data: rowToDto(updated) });
  } catch (error) {
    const msg = stringifyError(error);
    const status = msg === 'Unauthorized' ? 401 : msg === 'Forbidden' ? 403 : 400;
    return res.status(status).json({ success: false, error: msg });
  }
});

router.delete('/:id', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const uid = req.supabaseAuth?.supabaseUserId;
    if (!uid) return res.status(401).json({ success: false, error: 'Unauthorized' });

    const { companyId } = await resolveCompanyActor(req);
    const id = String(req.params.id ?? '').trim();
    if (!id) {
      return res.status(400).json({ success: false, error: 'Missing id' });
    }

    const existing = await prismaClient.compliance_automation_flows.findUnique({
      where: { id },
    });
    if (!existing) {
      return res.status(404).json({ success: false, error: 'Not found' });
    }
    if (existing.company_id !== companyId) {
      return res.status(403).json({ success: false, error: 'Forbidden' });
    }

    await prismaClient.compliance_automation_flows.delete({ where: { id } });
    return res.status(200).json({ success: true });
  } catch (error) {
    const msg = stringifyError(error);
    const status = msg === 'Unauthorized' ? 401 : 400;
    return res.status(status).json({ success: false, error: msg });
  }
});

export const complianceAutomationController = router;
