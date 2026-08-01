/**
 * recurring-task-engine.ts
 *
 * Runs as a daily cron job. For every task that has recurrence configured,
 * it checks whether today matches the schedule and — if so — creates a new 
 * task instance from that parent task's template.
 *
 * Scheduling config is stored inside the task's `scheduling_config` JSON:
 *
 *   {
 *     "recurrence": "daily" | "weekly" | "monthly" | "none",
 *     "daysOfWeek": [1,2,3,4,5],   // 0=Sun … 6=Sat  (weekly only)
 *     "dayOfMonth": 15,             // 1-31            (monthly only)
 *     "time": "06:00",              // preferred start time (HH:mm)
 *     "autoAssignGroupId": "abc"    // optional group to pick first available worker
 *   }
 *
 * The engine runs at 00:05 each day (server local time).
 * It is idempotent: it checks for an existing task created from the same
 * parent task on the same calendar day before creating a new one.
 */

import cron from 'node-cron';
import { prismaClient } from '../../prisma/client';
import { Prisma } from '@prisma/client';


// ─── Types ────────────────────────────────────────────────────────────────────

interface SchedulingConfig {
  recurrence: 'daily' | 'weekly' | 'monthly' | 'none';
  daysOfWeek?: number[];   // 0 = Sunday … 6 = Saturday
  dayOfMonth?: number;     // 1-31
  time?: string;           // "HH:mm"
  autoAssignGroupId?: string;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function parseScheduling(schedulingConfig: unknown): SchedulingConfig | null {
  if (!schedulingConfig || typeof schedulingConfig !== 'object') return null;
  const cfg = schedulingConfig as Record<string, unknown>;
  const recurrence = String(cfg.recurrence ?? 'none');
  if (!['daily', 'weekly', 'monthly'].includes(recurrence)) return null;
  return {
    recurrence: recurrence as SchedulingConfig['recurrence'],
    daysOfWeek: Array.isArray(cfg.daysOfWeek)
      ? (cfg.daysOfWeek as unknown[]).map(Number).filter((n) => n >= 0 && n <= 6)
      : undefined,
    dayOfMonth: typeof cfg.dayOfMonth === 'number' ? cfg.dayOfMonth : undefined,
    time: typeof cfg.time === 'string' ? cfg.time : undefined,
    autoAssignGroupId: typeof cfg.autoAssignGroupId === 'string' ? cfg.autoAssignGroupId : undefined,
  };
}

function scheduledDateFor(cfg: SchedulingConfig, day: Date): Date {
  const d = new Date(day);
  if (cfg.time) {
    const [hh, mm] = cfg.time.split(':').map(Number);
    d.setHours(hh ?? 0, mm ?? 0, 0, 0);
  } else {
    d.setHours(8, 0, 0, 0); // default 08:00
  }
  return d;
}

function matchesSchedule(cfg: SchedulingConfig, today: Date): boolean {
  switch (cfg.recurrence) {
    case 'daily':
      return true;
    case 'weekly': {
      const dow = today.getDay(); // 0-6
      return Array.isArray(cfg.daysOfWeek) && cfg.daysOfWeek.length > 0
        ? cfg.daysOfWeek.includes(dow)
        : true; // default: every day
    }
    case 'monthly': {
      const dom = today.getDate();
      return cfg.dayOfMonth != null ? dom === cfg.dayOfMonth : dom === 1;
    }
    default:
      return false;
  }
}

// Find the first worker in a group (for auto-assignment)
async function resolveAutoAssignee(groupId: string): Promise<bigint | null> {
  const member = await prismaClient.user_group.findFirst({
    where: { group_id: groupId },
    select: { user_id: true },
    orderBy: { id: 'asc' },
  });
  return member?.user_id ?? null;
}

// ─── Core Engine ─────────────────────────────────────────────────────────────

async function runRecurringTaskEngine(): Promise<void> {
  const today = new Date();
  // Start of today (midnight)
  const todayStart = new Date(today);
  todayStart.setHours(0, 0, 0, 0);
  // End of today
  const todayEnd = new Date(today);
  todayEnd.setHours(23, 59, 59, 999);

  console.log(`[RecurringTaskEngine] Running for ${today.toISOString().slice(0, 10)}`);

  // Load all parent tasks that are NOT recurring instances and have scheduling config
  const parentTasks = await prismaClient.tasks.findMany({
    where: {
      is_recurring_instance: false,
      scheduling_config: { not: Prisma.JsonNull },
    },
    include: {
      task_templates: true,
      task_assignments: true,
    },
  });

  let created = 0;
  let skipped = 0;

  for (const parentTask of parentTasks) {
    const template = parentTask.task_templates;
    if (!template) { skipped++; continue; }

    const cfg = parseScheduling(parentTask.scheduling_config);
    if (!cfg) { skipped++; continue; }
    if (!matchesSchedule(cfg, today)) { skipped++; continue; }

    // Idempotency check: was a task already created from this parent task today?
    const existing = await prismaClient.tasks.findFirst({
      where: {
        parent_task_id: parentTask.id,
        is_recurring_instance: true,
        created_at: { gte: todayStart, lte: todayEnd },
      },
      select: { id: true },
    });
    if (existing) {
      console.log(`  [skip] Parent Task "${parentTask.title}" (${parentTask.id}) — task already exists for today`);
      skipped++;
      continue;
    }

    const scheduledAt = scheduledDateFor(cfg, today);

    // Resolve assignee if group auto-assign is configured, otherwise copy from parent task
    let assigneeId: bigint | null = null;
    if (cfg.autoAssignGroupId) {
      assigneeId = await resolveAutoAssignee(cfg.autoAssignGroupId);
    } else if (parentTask.task_assignments && parentTask.task_assignments.length > 0) {
      assigneeId = parentTask.task_assignments[0].user_id;
    }

    // Create task + optional assignment in a transaction
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (prismaClient as any).$transaction(async (tx: any) => {
      const task = await tx.tasks.create({
        data: {
          template_id: template.id,
          parent_task_id: parentTask.id,
          title: parentTask.title ?? template.name,
          description: parentTask.description ?? template.description ?? null,
          status: assigneeId ? 'assigned' : 'pending',
          priority: parentTask.priority ?? 'medium',
          due_date: scheduledAt,
          scheduled_at: scheduledAt,
          is_recurring_instance: true,
          recurrence_sequence: BigInt(Number(parentTask.recurrence_sequence ?? 0) + 1),
          scheduling_config: {
            recurrence: cfg.recurrence,
            daysOfWeek: cfg.daysOfWeek ?? [],
            dayOfMonth: cfg.dayOfMonth ?? null,
            time: cfg.time ?? null,
            generatedAt: today.toISOString(),
          } as Prisma.InputJsonValue,
          payment_info: parentTask.payment_info ?? (template.default_payment as Prisma.InputJsonValue | null) ?? Prisma.JsonNull,
          data: parentTask.data ?? Prisma.JsonNull,
          template_config: {
            templateName: template.name,
            completionRequirements: template.completion_requirements ?? Prisma.JsonNull,
          } as Prisma.InputJsonValue,
        },
      });

      // update sequence on parent task
      await tx.tasks.update({
        where: { id: parentTask.id },
        data: {
          recurrence_sequence: BigInt(Number(parentTask.recurrence_sequence ?? 0) + 1),
        }
      });

      if (assigneeId) {
        await tx.task_assignments.create({
          data: {
            task_id: task.id,
            user_id: assigneeId,
            status: 'assigned',
            updated_at: new Date(),
          },
        });
        await tx.task_assignment_logs.create({
          data: {
            task_id: task.id,
            user_id: assigneeId,
            started_at: scheduledAt,
            ended_at: null,
            notes: `Auto-assigned via recurring schedule (${cfg.recurrence})`,
            assigned_by: null,
          },
        });
      }

      return task;
    });

    console.log(`  [created] Parent Task "${parentTask.title}" (${parentTask.id}) — scheduled ${scheduledAt.toISOString()}`);
    created++;
  }

  console.log(`[RecurringTaskEngine] Done — ${created} created, ${skipped} skipped`);
}

// ─── Cron Schedule ────────────────────────────────────────────────────────────

export function startRecurringTaskEngine(): void {
  // Run at 00:05 every day
  cron.schedule('5 0 * * *', async () => {
    try {
      await runRecurringTaskEngine();
    } catch (err) {
      console.error('[RecurringTaskEngine] Error:', err);
    }
  });

  console.log('✓ Recurring task engine scheduled (daily at 00:05)');
}

// Allow manual trigger via env flag (useful for testing: RUN_TASK_ENGINE_NOW=1)
export async function runNow(): Promise<void> {
  await runRecurringTaskEngine();
}
