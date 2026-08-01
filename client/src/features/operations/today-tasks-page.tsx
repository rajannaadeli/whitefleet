import { useState, useCallback, useMemo } from 'react';
import {
  DndContext, DragOverlay, PointerSensor, useSensor, useSensors,
  pointerWithin, type DragStartEvent, type DragEndEvent,
} from '@dnd-kit/core';
import { useDroppable, useDraggable } from '@dnd-kit/core';
import {
  CheckSquare, Plus, Trash2, Flag, Clock,
  Search, Loader2, CalendarDays, DollarSign, GripVertical,
  List, LayoutGrid,
  RepeatIcon,
} from 'lucide-react';
import { format, startOfDay, endOfDay, startOfWeek, endOfWeek, startOfMonth, endOfMonth } from 'date-fns';
import { toast } from 'sonner';
import { PageHeader } from '@/components/shared/page-header';
import { EmptyState } from '@/components/shared/empty-state';
import { StepWizard } from '@/components/shared/step-wizard';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { IconButton } from '@/components/shared/icon-button';
import { TaskDetailDrawer } from './task-detail-drawer';
import { useApiQuery } from '@/hooks/use-api';
import { useAuth } from '@/hooks/use-auth';
import { useCompany } from '@/hooks/use-company';
import { useDepartmentScope } from '@/hooks/use-department-scope';
import { DepartmentFilter } from '@/components/shared/department-filter';
import { invalidateCache } from '@/lib/api-cache';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Skeleton } from '@/components/ui/skeleton';
import { EmployeeSelect } from '@/components/shared/employee-select';
import type { TaskTemplate, TaskInstance } from '@/types';

// ─── Today's Shift Banner ─────────────────────────────────────────────────────

interface ScheduleWorker {
  userId: string;
  shifts: (string | null)[];
  shiftTimes: { dayStart: string | null; dayEnd: string | null; nightStart: string | null; nightEnd: string | null };
}

interface ScheduleData {
  days: string[];
  workers: ScheduleWorker[];
}

const SHIFT_BANNER: Record<string, { icon: string; label: string; colorClass: string }> = {
  D: { icon: '☀️', label: 'Day Shift', colorClass: 'bg-emerald-50 border-emerald-200 text-emerald-800' },
  N: { icon: '🌙', label: 'Night Shift', colorClass: 'bg-indigo-50 border-indigo-200 text-indigo-800' },
  S: { icon: '🔄', label: 'Split Shift', colorClass: 'bg-amber-50 border-amber-200 text-amber-800' },
  O: { icon: '💤', label: 'Off today', colorClass: 'bg-muted border-border text-muted-foreground' },
};

function TodayShiftBanner() {
  const { api } = useAuth();
  const { companyId } = useCompany();
  const today = format(new Date(), 'yyyy-MM-dd');
  const url = `/api/resource-center/roster-schedule?companyId=${companyId}&dateFrom=${today}&dateTo=${today}&userId=me`;
  const { data, loading } = useApiQuery<ScheduleData>(api, url);

  if (loading) return null;
  if (!data?.workers?.length) return null;

  const worker = data.workers[0];
  const shift = worker.shifts[0];
  if (!shift) return null;

  const config = SHIFT_BANNER[shift];
  if (!config) return null;

  // Show time range for day/night shifts
  const timeRange =
    shift === 'D' && worker.shiftTimes.dayStart && worker.shiftTimes.dayEnd
      ? `${worker.shiftTimes.dayStart} – ${worker.shiftTimes.dayEnd}`
      : shift === 'N' && worker.shiftTimes.nightStart && worker.shiftTimes.nightEnd
      ? `${worker.shiftTimes.nightStart} – ${worker.shiftTimes.nightEnd}`
      : null;

  return (
    <div className={`flex items-center gap-2 rounded-lg border px-3.5 py-2 text-sm ${config.colorClass}`}>
      <span className="text-base">{config.icon}</span>
      <span className="font-medium">{config.label}</span>
      {timeRange && (
        <span className="text-xs opacity-75">— {timeRange}</span>
      )}
    </div>
  );
}

// ─── Date filter helpers ──────────────────────────────────────────────────────

type DatePreset = 'today' | 'week' | 'month' | 'all';

const DATE_PRESETS: { id: DatePreset; label: string }[] = [
  { id: 'today', label: 'Today' },
  { id: 'week', label: 'This Week' },
  { id: 'month', label: 'This Month' },
  { id: 'all', label: 'All' },
];

function applyDateFilter(tasks: TaskInstance[], preset: DatePreset): TaskInstance[] {
  if (preset === 'all') return tasks;
  const now = new Date();
  const [start, end] =
    preset === 'today'
      ? [startOfDay(now), endOfDay(now)]
      : preset === 'week'
        ? [startOfWeek(now, { weekStartsOn: 1 }), endOfWeek(now, { weekStartsOn: 1 })]
        : [startOfMonth(now), endOfMonth(now)];
  return tasks.filter((t) => {
    const raw = t.dueDate ?? t.scheduledAt;
    if (!raw) return false;
    const d = new Date(raw);
    return d >= start && d <= end;
  });
}

// ─── Table view ───────────────────────────────────────────────────────────────

const STATUS_DOT: Record<string, string> = {
  pending: 'bg-slate-400', assigned: 'bg-slate-400',
  in_progress: 'bg-blue-500', completed: 'bg-amber-500',
  done: 'bg-amber-500', verified: 'bg-emerald-500',
};

function TaskTableView({
  tasks,
  loading,
  onRowClick,
  onDelete,
}: {
  tasks: TaskInstance[];
  loading: boolean;
  onRowClick: (t: TaskInstance) => void;
  onDelete: (t: TaskInstance) => void;
}) {
  if (loading) {
    return (
      <div className="rounded-xl border bg-card overflow-hidden">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="h-14 border-b last:border-0 px-4 flex items-center gap-3">
            <Skeleton className="size-2 rounded-full" />
            <Skeleton className="h-4 w-48" />
            <Skeleton className="h-4 w-24 ml-auto" />
          </div>
        ))}
      </div>
    );
  }
  if (tasks.length === 0) {
    return (
      <EmptyState
        icon={<CheckSquare className="size-6" />}
        title="No tasks"
        description="No tasks match the current filters."
      />
    );
  }
  return (
    <div className="rounded-xl border bg-card overflow-hidden">
      {/* Header */}
      <div className="grid grid-cols-[1fr_120px_100px_100px_90px_36px] gap-3 px-4 py-2.5 border-b bg-muted/20 text-xs font-medium text-muted-foreground">
        <span>Task</span>
        <span>Assignee</span>
        <span>Priority</span>
        <span>Due Date</span>
        <span>Status</span>
        <span />
      </div>
      {/* Rows */}
      {tasks.map((t) => {
        const assignee = t.assignees[0];
        const p = (t.priority ?? 'medium').toLowerCase();
        const dotCls = STATUS_DOT[t.status] ?? 'bg-slate-400';
        const priCls = PRIORITY_CLS[p] ?? PRIORITY_CLS.medium;
        return (
          <div
            key={t.id}
            className="grid grid-cols-[1fr_120px_100px_100px_90px_36px] gap-3 px-4 py-3 border-b last:border-0 hover:bg-muted/30 transition-colors cursor-pointer items-center"
            onClick={() => onRowClick(t)}
          >
            <div className="min-w-0">
              <p className="text-sm font-medium truncate">{t.name || 'Untitled'}</p>
              {t.templateName && <p className="text-[10px] text-muted-foreground truncate">{t.templateName}</p>}
            </div>
            <div className="text-xs text-muted-foreground truncate">{assignee?.name ?? '—'}</div>
            <span className={`inline-flex items-center gap-1 rounded border px-1.5 py-px text-[10px] font-medium w-fit ${priCls}`}>
              <Flag className="size-2.5" />{p.charAt(0).toUpperCase() + p.slice(1)}
            </span>
            <span className="text-xs text-muted-foreground">
              {t.dueDate ? format(new Date(t.dueDate), 'd MMM') : '—'}
            </span>
            <div className="flex items-center gap-1.5">
              <span className={`size-2 rounded-full ${dotCls}`} />
              <span className="text-xs capitalize">{t.status.replace('_', ' ')}</span>
            </div>
            <IconButton
              tooltip="Delete"
              className="text-destructive size-7"
              onClick={(e) => { e.stopPropagation(); onDelete(t); }}
            >
              <Trash2 className="size-3" />
            </IconButton>
          </div>
        );
      })}
    </div>
  );
}

// ─── Types & Constants ────────────────────────────────────────────────────────


const COLUMNS = [
  { id: 'todo', statuses: ['pending', 'assigned'], label: 'To Do', dot: 'bg-slate-400', ring: 'border-slate-200', bg: 'bg-slate-50/40' },
  { id: 'in_progress', statuses: ['in_progress'], label: 'In Progress', dot: 'bg-blue-500', ring: 'border-blue-200', bg: 'bg-blue-50/40' },
  { id: 'done', statuses: ['completed', 'done'], label: 'Done', dot: 'bg-amber-500', ring: 'border-amber-200', bg: 'bg-amber-50/40' },
  { id: 'verified', statuses: ['verified'], label: 'Verified', dot: 'bg-emerald-500', ring: 'border-emerald-200', bg: 'bg-emerald-50/40' },
] as const;

type ColumnId = typeof COLUMNS[number]['id'];

const COL_TO_STATUS: Record<ColumnId, string> = {
  todo: 'assigned', in_progress: 'in_progress', done: 'completed', verified: 'verified',
};

const PRIORITY_CLS: Record<string, string> = {
  urgent: 'bg-red-100 text-red-700 border-red-200',
  high: 'bg-orange-100 text-orange-700 border-orange-200',
  medium: 'bg-amber-100 text-amber-700 border-amber-200',
  low: 'bg-green-100 text-green-700 border-green-200',
};

const INACTIVE = new Set(['inactive', 'stop', 'pause', 'draft']);

function statusToCol(status: string): ColumnId {
  for (const col of COLUMNS) {
    if ((col.statuses as readonly string[]).includes(status)) return col.id;
  }
  return 'todo';
}

// ─── Card Visual (NO DnD hooks — safe to render in DragOverlay) ──────────────

function CardVisual({
  task, onDelete, isDragging, isOverlay,
  dragHandleListeners, dragHandleAttributes,
}: {
  task: TaskInstance;
  onDelete?: (t: TaskInstance) => void;
  isDragging?: boolean;
  isOverlay?: boolean;
  dragHandleListeners?: Record<string, unknown>;
  dragHandleAttributes?: Record<string, unknown>;
}) {
  const p = (task.priority ?? 'medium').toLowerCase();
  const priCls = PRIORITY_CLS[p] ?? PRIORITY_CLS.medium;
  const assignee = task.assignees[0];
  const initials = assignee?.name.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase() ?? '?';

  return (
    <div
      className={[
        'rounded-lg border bg-card p-3 space-y-2 group select-none',
        isOverlay ? 'shadow-2xl ring-2 ring-primary/30 rotate-[1.5deg] scale-105 cursor-grabbing' : 'shadow-sm hover:shadow-md transition-shadow',
        isDragging ? 'opacity-30 pointer-events-none' : '',
      ].join(' ')}
    >
      <div className="flex items-start gap-1.5">
        {/* Drag handle */}
        <button
          className="mt-0.5 shrink-0 text-muted-foreground/30 hover:text-muted-foreground cursor-grab active:cursor-grabbing touch-none"
          {...(dragHandleListeners ?? {})}
          {...(dragHandleAttributes ?? {})}
        >
          <GripVertical className="size-3.5" />
        </button>

        <p className="text-sm font-medium leading-snug flex-1 line-clamp-2 min-w-0">{task.name || 'Untitled'}</p>

        {onDelete && !isOverlay && (
          <IconButton
            tooltip="Delete"
            className="text-destructive opacity-0 group-hover:opacity-100 transition-opacity shrink-0 -mr-1 -mt-0.5"
            onClick={(e) => { e.stopPropagation(); onDelete(task); }}
          >
            <Trash2 className="size-3" />
          </IconButton>
        )}
      </div>

      {task.templateName && (
        <p className="text-[10px] text-muted-foreground pl-5 truncate">{task.templateName}</p>
      )}

      <div className="flex flex-wrap items-center gap-1.5 pl-5">
        <span className={`inline-flex items-center gap-1 rounded border px-1.5 py-px text-[10px] font-medium ${priCls}`}>
          <Flag className="size-2.5" />{p.charAt(0).toUpperCase() + p.slice(1)}
        </span>
        {task.dueDate && (
          <span className="inline-flex items-center gap-0.5 text-[10px] text-muted-foreground">
            <Clock className="size-2.5" />{format(new Date(task.dueDate), 'd MMM')}
          </span>
        )}
      </div>

      <div className="pl-5 pt-0.5 border-t flex items-center gap-1.5">
        {assignee ? (
          <>
            <Avatar className="size-4">
              <AvatarImage src={assignee.profilePhoto ?? undefined} />
              <AvatarFallback className="text-[8px] bg-primary/10 text-primary">{initials}</AvatarFallback>
            </Avatar>
            <span className="text-[10px] text-muted-foreground truncate">{assignee.name}</span>
          </>
        ) : (
          <span className="text-[10px] text-muted-foreground">Unassigned</span>
        )}
      </div>
    </div>
  );
}

// ─── Draggable Card (wraps CardVisual, adds dnd) ──────────────────────────────

function DraggableCard({ task, onDelete, onClick }: { task: TaskInstance; onDelete: (t: TaskInstance) => void; onClick: (t: TaskInstance) => void }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: task.id });
  return (
    <div ref={setNodeRef} onClick={() => !isDragging && onClick(task)} className="cursor-pointer">
      <CardVisual
        task={task}
        onDelete={onDelete}
        isDragging={isDragging}
        dragHandleListeners={listeners as Record<string, unknown>}
        dragHandleAttributes={attributes as any}
      />
    </div>
  );
}

// ─── Droppable Column ─────────────────────────────────────────────────────────

function KanbanColumn({
  col, tasks, loading, onDelete, onCardClick,
}: {
  col: typeof COLUMNS[number];
  tasks: TaskInstance[];
  loading: boolean;
  onDelete: (t: TaskInstance) => void;
  onCardClick: (t: TaskInstance) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: col.id });

  return (
    <div
      className={[
        'flex flex-col rounded-xl border transition-all duration-150',
        col.ring, col.bg,
        isOver ? 'ring-2 ring-primary/50 ring-offset-1 scale-[1.01]' : '',
      ].join(' ')}
    >
      {/* Header */}
      <div className="flex items-center gap-2 px-3 py-2.5 border-b border-inherit">
        <span className={`size-2 rounded-full ${col.dot}`} />
        <span className="text-sm font-semibold">{col.label}</span>
        <Badge variant="secondary" className="ml-auto h-5 px-1.5 text-xs">{tasks.length}</Badge>
      </div>

      {/* Drop zone */}
      <div
        ref={setNodeRef}
        className={[
          'flex-1 p-2 space-y-2 min-h-[140px] overflow-y-auto max-h-[calc(100vh-350px)] transition-colors duration-150',
          isOver ? 'bg-primary/5' : '',
        ].join(' ')}
      >
        {loading
          ? Array.from({ length: 2 }).map((_, i) => <Skeleton key={i} className="h-24 rounded-lg" />)
          : tasks.length === 0
            ? (
              <div className={[
                'flex items-center justify-center h-24 rounded-lg border-2 border-dashed text-xs text-muted-foreground transition-colors duration-150',
                isOver ? 'border-primary/50 text-primary bg-primary/5' : 'border-muted/40',
              ].join(' ')}>
                {isOver ? '↓ Drop here' : 'No tasks'}
              </div>
            )
            : tasks.map((t) => <DraggableCard key={t.id} task={t} onDelete={onDelete} onClick={onCardClick} />)
        }
      </div>
    </div>
  );
}

// ─── Create Task Sheet ────────────────────────────────────────────────────────

interface SchedulingConfig {
  recurrence: 'none' | 'daily' | 'weekly' | 'monthly';
  daysOfWeek: number[];
  dayOfMonth: number;
  time: string;
}

const DEFAULT_SCHEDULING: SchedulingConfig = {
  recurrence: 'none', daysOfWeek: [1, 2, 3, 4, 5], dayOfMonth: 1, time: '',
};

interface CreateForm {
  templateId: string; title: string; priority: string;
  assigneeId: string; dueDate: string; dueTime: string;
  assignmentNotes: string; paymentUnit: string; paymentAmount: string;
  scheduling: SchedulingConfig;
  customFields: Record<string, string>;
}

// Smart defaults: tomorrow's date, 09:00 time
function getTomorrow() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d.toISOString().split('T')[0];
}

const EMPTY: CreateForm = {
  templateId: '', title: '', priority: 'medium', assigneeId: '', dueDate: getTomorrow(), dueTime: '09:00',
  assignmentNotes: '', paymentUnit: '', paymentAmount: '',
  scheduling: { ...DEFAULT_SCHEDULING },
  customFields: {},
};

function CreateTaskSheet({ open, onOpenChange, templates, onCreated, companyId }: {
  open: boolean; onOpenChange: (v: boolean) => void;
  templates: TaskTemplate[];
  onCreated: () => void; companyId: string;
}) {
  const { api } = useAuth();
  const [form, setForm] = useState<CreateForm>(EMPTY);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [wizardStep, setWizardStep] = useState(0);
  const up = useCallback((patch: Partial<CreateForm>) => setForm((f) => ({ ...f, ...patch })), []);

  const active = templates.filter((t) => !t.status || !INACTIVE.has(t.status));
  const filtered = active.filter((t) => !search || t.name.toLowerCase().includes(search.toLowerCase()));
  const tpl = templates.find((t) => t.id === form.templateId);
  const creationFields = (tpl?.customFields as any[] | undefined)?.filter(f => !f.phase || f.phase === 'creation') ?? [];

  const reset = () => { setForm(EMPTY); setSearch(''); setWizardStep(0); };
  const handleOpen = (v: boolean) => { if (!v) reset(); onOpenChange(v); };

  const handleSave = async () => {
    if (!form.templateId) { toast.error('Select a template first'); return; }
    if (!form.assigneeId) { toast.error('Assignee is required'); return; }
    setSaving(true);
    const scheduling: Record<string, unknown> = {};
    if (form.dueDate) scheduling.startDate = form.dueDate;
    if (form.dueTime) scheduling.time = form.dueTime;

    if (form.scheduling.recurrence !== 'none') {
      scheduling.recurrence = form.scheduling.recurrence;
      if (form.scheduling.recurrence === 'weekly') scheduling.daysOfWeek = form.scheduling.daysOfWeek;
      if (form.scheduling.recurrence === 'monthly') scheduling.dayOfMonth = form.scheduling.dayOfMonth;
      if (form.scheduling.time) scheduling.time = form.scheduling.time;
    }

    const payUnit = form.paymentUnit || tpl?.defaultPayment?.unit || '';
    const payAmt = parseFloat(form.paymentAmount) || tpl?.defaultPayment?.amount || 0;

    const payload: Record<string, unknown> = {
      assigneeId: form.assigneeId,
      priority: form.priority,
      status: 'assigned',
      data: form.customFields,
    };
    if (form.title.trim()) payload.title = form.title.trim();
    if (Object.keys(scheduling).length) payload.scheduling = scheduling;
    if (payUnit && payUnit !== 'no_pay') payload.payment = { unit: payUnit, amount: payAmt };
    if (form.assignmentNotes.trim()) payload.assignmentNotes = form.assignmentNotes.trim();

    const r = await api.post(`/api/resource-center/tasks/${form.templateId}/instances?companyId=${companyId}`, payload);
    setSaving(false);
    if (r.ok) { toast.success('Task created'); onCreated(); handleOpen(false); }
    else toast.error((r as any).error ?? 'Failed to create task');
  };

  const wizardSteps = [
    {
      id: 'template',
      title: 'Pick Template',
      description: 'Choose a task blueprint to base this assignment on.',
      validate: () => {
        if (!form.templateId) return 'Please select a template to continue.';
        return true;
      },
    },
    {
      id: 'assignment',
      title: 'Assignment',
      description: 'Assign the task to a worker and set the priority and due date.',
      validate: () => {
        if (!form.assigneeId) return 'Please assign a worker to continue.';
        return true;
      },
    },
    {
      id: 'schedule',
      title: 'Schedule & Pay',
      description: 'Set payment, recurrence and any additional notes.',
    },
  ];

  return (
    <StepWizard
      open={open}
      onOpenChange={handleOpen}
      title="Create Task"
      steps={wizardSteps}
      currentStep={wizardStep}
      onStepChange={setWizardStep}
      onComplete={handleSave}
      saving={saving}
      saveLabel="Create & Assign"
    >
      {/* ── Step 1: Template selection ── */}
      <div className="space-y-3">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
          <Input className="pl-9" placeholder="Search templates…" value={search} onChange={(e) => setSearch(e.target.value)} autoFocus />
        </div>
        {active.length === 0 ? (
          <div className="py-12 text-center text-sm text-muted-foreground space-y-1">
            <p className="font-medium">No templates found</p>
            <p className="text-xs">Go to <strong>Resource Center → Task Templates</strong> to create one first.</p>
          </div>
        ) : filtered.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">No templates match "{search}"</p>
        ) : (
          <div className="space-y-1.5 max-h-[60vh] overflow-y-auto pr-0.5">
            {filtered.map((t) => (
              <button key={t.id} type="button"
                onClick={() => up({ templateId: t.id, paymentUnit: t.defaultPayment?.unit ?? '', paymentAmount: String(t.defaultPayment?.amount ?? '') })}
                className={`w-full text-left rounded-lg border p-3 transition-all ${form.templateId === t.id ? 'border-primary bg-primary/5 ring-1 ring-primary/20' : 'hover:border-primary/30 hover:bg-muted/30'}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-medium">{t.name}</p>
                  {form.templateId === t.id && <span className="text-[10px] text-primary font-bold">✓ Selected</span>}
                </div>
                <p className="text-[10px] text-muted-foreground mt-0.5 capitalize">{t.type ?? 'general'} · {t.taskCount ?? 0} tasks created</p>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* ── Step 2: Assignment ── */}
      <div className="space-y-4">
        {/* Template badge */}
        {tpl && (
          <div className="flex items-center justify-between rounded-lg bg-muted/50 border px-3 py-2">
            <div>
              <p className="text-[10px] text-muted-foreground uppercase tracking-wide">Template</p>
              <p className="text-sm font-medium">{tpl.name}</p>
            </div>
            <button type="button" onClick={() => setWizardStep(0)} className="text-xs text-primary hover:underline">Change</button>
          </div>
        )}

        <div className="space-y-1.5">
          <Label>Task Title <span className="text-muted-foreground text-xs">(optional)</span></Label>
          <Input value={form.title} onChange={(e) => up({ title: e.target.value })} placeholder={tpl?.name ?? 'Task title…'} />
        </div>

        <div className="space-y-1.5">
          <Label>Assign to Worker <span className="text-destructive">*</span></Label>
          <EmployeeSelect
            value={form.assigneeId ?? null}
            onChange={(id) => up({ assigneeId: id ?? undefined })}
            placeholder="Search and select worker…"
          />
        </div>

        <div className="space-y-1.5">
          <Label>Priority</Label>
          <Select value={form.priority ?? undefined} onValueChange={(v) => up({ priority: v as string })}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="urgent">🔴 Urgent</SelectItem>
              <SelectItem value="high">🟠 High</SelectItem>
              <SelectItem value="medium">🟡 Medium</SelectItem>
              <SelectItem value="low">🟢 Low</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label className="flex items-center gap-1 text-xs"><CalendarDays className="size-3" />Due Date</Label>
            <Input type="date" value={form.dueDate} onChange={(e) => up({ dueDate: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label className="flex items-center gap-1 text-xs"><Clock className="size-3" />Time</Label>
            <Input type="time" value={form.dueTime} onChange={(e) => up({ dueTime: e.target.value })} />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label className="text-xs">Notes <span className="text-muted-foreground">(optional)</span></Label>
          <Textarea value={form.assignmentNotes} onChange={(e) => up({ assignmentNotes: e.target.value })} placeholder="Instructions for the worker…" rows={3} />
        </div>

        {/* Creation Phase Custom Fields */}
        {creationFields.length > 0 && (
          <div className="space-y-3 border-t pt-4">
            <p className="text-xs font-semibold text-primary uppercase tracking-wide flex items-center gap-1.5">
              <List className="size-3.5" /> Template Fields
            </p>
            {creationFields.map((field: any) => (
              <div key={field.id} className="space-y-1.5">
                <Label className="text-xs">{field.name} {field.required && <span className="text-destructive">*</span>}</Label>
                {field.fieldType === 'textarea' ? (
                  <Textarea value={form.customFields[field.id] || ''} onChange={(e) => up({ customFields: { ...form.customFields, [field.id]: e.target.value } })} />
                ) : field.fieldType === 'select' ? (
                  <Select value={form.customFields[field.id] || ''} onValueChange={(v) => up({ customFields: { ...form.customFields, [field.id]: v } })}>
                    <SelectTrigger><SelectValue placeholder={`Select ${field.name.toLowerCase()}...`} /></SelectTrigger>
                    <SelectContent>{field.options?.map((opt: string) => <SelectItem key={opt} value={opt}>{opt}</SelectItem>)}</SelectContent>
                  </Select>
                ) : (
                  <Input type={field.fieldType === 'number' ? 'number' : field.fieldType === 'date' ? 'date' : 'text'} value={form.customFields[field.id] || ''} onChange={(e) => up({ customFields: { ...form.customFields, [field.id]: e.target.value } })} />
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ── Step 3: Schedule & Pay ── */}
      <div className="space-y-5">
        {/* Payment */}
        <div className="space-y-3">
          <p className="text-sm font-semibold flex items-center gap-1.5">
            <DollarSign className="size-4" /> Payment
          </p>
          <div className="grid grid-cols-2 gap-3">
            <Select value={form.paymentUnit ?? undefined} onValueChange={(v) => up({ paymentUnit: v as string })}>
              <SelectTrigger><SelectValue placeholder="Pay type…" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="no_pay">No Payment</SelectItem>
                <SelectItem value="per_unit">Per Unit</SelectItem>
                <SelectItem value="per_hour">Per Hour</SelectItem>
                <SelectItem value="fixed">Fixed</SelectItem>
              </SelectContent>
            </Select>
            {form.paymentUnit && form.paymentUnit !== 'no_pay' && (
              <Input type="number" min={0} step={0.01} placeholder="Amount ($)" value={form.paymentAmount} onChange={(e) => up({ paymentAmount: e.target.value })} />
            )}
          </div>
        </div>

        {/* Recurring Schedule */}
        <div className="space-y-3 border-t pt-4">
          <div>
            <p className="text-sm font-semibold flex items-center gap-1.5 text-indigo-600">
              <RepeatIcon className="size-4" /> Recurring Schedule
            </p>
            <p className="text-xs text-muted-foreground mt-0.5">Automatically recreate this task on a schedule.</p>
          </div>
          <div className="grid grid-cols-4 gap-2">
            {(['none', 'daily', 'weekly', 'monthly'] as const).map((r) => (
              <button key={r} type="button"
                onClick={() => up({ scheduling: { ...form.scheduling, recurrence: r } })}
                className={['rounded-lg border px-2 py-1.5 text-[11px] font-medium capitalize transition-all', form.scheduling.recurrence === r ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-background hover:bg-muted border-input'].join(' ')}
              >
                {r === 'none' ? 'One-time' : r}
              </button>
            ))}
          </div>
          {form.scheduling.recurrence !== 'none' && (
            <div className="p-3 bg-muted/30 rounded-lg border space-y-3">
              <div className="space-y-1.5">
                <Label className="text-xs flex items-center gap-1"><Clock className="size-3" /> Preferred Start Time</Label>
                <Input type="time" value={form.scheduling.time} onChange={(e) => up({ scheduling: { ...form.scheduling, time: e.target.value } })} />
              </div>
              {form.scheduling.recurrence === 'weekly' && (
                <div className="space-y-1.5">
                  <Label className="text-xs">Days of Week</Label>
                  <div className="flex gap-1.5 flex-wrap">
                    {[{ short: 'Sun', value: 0 }, { short: 'Mon', value: 1 }, { short: 'Tue', value: 2 }, { short: 'Wed', value: 3 }, { short: 'Thu', value: 4 }, { short: 'Fri', value: 5 }, { short: 'Sat', value: 6 }].map((d) => (
                      <button key={d.value} type="button"
                        onClick={() => { const days = form.scheduling.daysOfWeek.includes(d.value) ? form.scheduling.daysOfWeek.filter((x) => x !== d.value) : [...form.scheduling.daysOfWeek, d.value].sort(); up({ scheduling: { ...form.scheduling, daysOfWeek: days } }); }}
                        className={['rounded-md px-2 py-1 text-[10px] font-medium border transition-all', form.scheduling.daysOfWeek.includes(d.value) ? 'bg-indigo-100 text-indigo-700 border-indigo-300' : 'bg-background hover:bg-muted border-input text-muted-foreground'].join(' ')}
                      >{d.short}</button>
                    ))}
                  </div>
                </div>
              )}
              {form.scheduling.recurrence === 'monthly' && (
                <div className="space-y-1.5">
                  <Label className="text-xs">Day of Month (1–31)</Label>
                  <Input type="number" min={1} max={31} value={form.scheduling.dayOfMonth} onChange={(e) => up({ scheduling: { ...form.scheduling, dayOfMonth: parseInt(e.target.value) || 1 } })} />
                </div>
              )}
            </div>
          )}
        </div>

        {/* Summary */}
        <div className="rounded-xl border bg-muted/30 p-4 space-y-2 text-sm">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Task Summary</p>
          <div className="flex justify-between"><span className="text-muted-foreground">Template</span><span className="font-medium">{tpl?.name ?? '—'}</span></div>
          <div className="flex justify-between"><span className="text-muted-foreground">Due</span><span className="font-medium">{form.dueDate || '—'} {form.dueTime}</span></div>
          <div className="flex justify-between"><span className="text-muted-foreground">Priority</span><span className="font-medium capitalize">{form.priority}</span></div>
          <div className="flex justify-between"><span className="text-muted-foreground">Recurrence</span><span className="font-medium capitalize">{form.scheduling.recurrence === 'none' ? 'One-time' : form.scheduling.recurrence}</span></div>
        </div>
      </div>
    </StepWizard>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────


export function TodayTasksPage() {
  const { api } = useAuth();
  const { companyId } = useCompany();

  // Department scope (WP 1.4)
  const deptScope = useDepartmentScope();

  const instancesKey = `/api/resource-center/tasks/instances/all?companyId=${companyId}${deptScope.deptQueryParam}`;

  const { data: rawInst, loading, refetch } = useApiQuery<TaskInstance[]>(api, instancesKey);
  const { data: rawTpl } = useApiQuery<TaskTemplate[]>(api, `/api/resource-center/tasks?companyId=${companyId}`);

  const instances = useMemo(() => (Array.isArray(rawInst) ? rawInst : []), [rawInst]);
  const templates = useMemo(() => {
    const all = Array.isArray(rawTpl) ? rawTpl : (rawTpl as any)?.items ?? [];
    return all.filter((t: any) => !t.isGlobal || !!t.sourceGlobalTemplateId);
  }, [rawTpl]);

  // View + filter state (WP 1.5)
  const [viewMode, setViewMode] = useState<'kanban' | 'table'>('kanban');
  const [datePreset, setDatePreset] = useState<DatePreset>('today');
  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<TaskInstance | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [updating, setUpdating] = useState(false);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);

  const selectedTask = useMemo(
    () => (selectedTaskId ? instances.find((t) => t.id === selectedTaskId) ?? null : null),
    [selectedTaskId, instances],
  );

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

  // Apply search → date filter → pass to board
  const searched = useMemo(() => instances.filter((t) =>
    !search || t.name?.toLowerCase().includes(search.toLowerCase()) ||
    t.assigneeNames?.some((n) => n.toLowerCase().includes(search.toLowerCase())),
  ), [instances, search]);

  const filtered = useMemo(() => applyDateFilter(searched, datePreset), [searched, datePreset]);

  const colData = useMemo(() => {
    const counts: Record<string, number> = {};
    const tasksByCol: Record<string, TaskInstance[]> = {};
    COLUMNS.forEach((col) => {
      const colTasks = filtered.filter((t) => (col.statuses as readonly string[]).includes(t.status));
      tasksByCol[col.id] = colTasks;
      counts[col.id] = colTasks.length;
    });
    return { counts, tasksByCol };
  }, [filtered]);

  const activeTask = useMemo(
    () => (activeId ? instances.find((t) => t.id === activeId) ?? null : null),
    [activeId, instances],
  );

  const onDragStart = (e: DragStartEvent) => setActiveId(String(e.active.id));

  const onDragEnd = async (e: DragEndEvent) => {
    setActiveId(null);
    const { active, over } = e;
    if (!over) return;

    const taskId = String(active.id);
    const targetColId = String(over.id) as ColumnId;
    const targetStatus = COL_TO_STATUS[targetColId];
    if (!targetStatus) return;

    const task = instances.find((t) => t.id === taskId);
    if (!task || statusToCol(task.status) === targetColId) return;

    setUpdating(true);
    const r = await api.patch(
      `/api/resource-center/tasks/instances/${taskId}?companyId=${companyId}`,
      { status: targetStatus },
    );
    setUpdating(false);
    if (r.ok) { invalidateCache(instancesKey); refetch(); }
    else toast.error((r as any).error ?? 'Failed to update status');
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    const r = await api.delete(`/api/resource-center/tasks/instances/${deleteTarget.id}?companyId=${companyId}`);
    setDeleting(false);
    if (r.ok) { toast.success('Task deleted'); invalidateCache(instancesKey); refetch(); setDeleteTarget(null); }
    else toast.error((r as any).error ?? 'Delete failed');
  };

  return (
    <div className="space-y-5">
      <PageHeader title="Tasks" description="Drag cards between columns to update status. Drop to reassign." />

      {/* Today's roster shift banner */}
      <TodayShiftBanner />

      {/* Stats strip */}


      {/* Date range filter (WP 1.5) */}
      <div className='flex justify-between'>
        <div className="flex items-center gap-1.5 rounded-lg border bg-muted/30 p-1 w-fit">
          {DATE_PRESETS.map((p) => (
            <button
              key={p.id}
              onClick={() => setDatePreset(p.id)}
              className={[
                'rounded-md px-3 py-1 text-xs font-medium transition-all',
                datePreset === p.id
                  ? 'bg-background shadow-sm text-foreground'
                  : 'text-muted-foreground hover:text-foreground',
              ].join(' ')}
            >
              {p.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2.5 rounded-xl border bg-card px-3 py-1">
          {COLUMNS.map((col) => {
            const count = colData.counts[col.id] ?? 0;
            return (
              <div key={col.id} className="flex items-center gap-1 border-r border-black/20 pr-2">
                <span className="text-xs text-muted-foreground">{col.label}</span>
                <span className="text-xs font-semibold tabular-nums">{count}</span>
              </div>
            );
          })}
          <div className="ml-auto text-xs text-muted-foreground">task{filtered.length !== 1 ? 's' : ''} <span className='text-xs font-semibold'>
            {filtered.length}</span></div>
        </div>

      </div>
      {/* Toolbar */}
      <div className="flex items-center gap-3 flex-wrap">
        <div className="relative max-w-xs flex-1 min-w-[180px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
          <Input className="pl-9" placeholder="Search tasks or worker…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>

        {/* Department filter (WP 1.4) */}
        <DepartmentFilter
          departments={deptScope.departments}
          value={deptScope.selectedDeptId}
          onChange={deptScope.setSelectedDeptId}
          show={deptScope.showDeptFilter}
        />

        {updating && (
          <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Loader2 className="size-3.5 animate-spin" />Saving…
          </span>
        )}

        <div className="ml-auto flex items-center gap-2">
          {/* View mode toggle (WP 1.5) */}
          <div className="flex items-center rounded-lg border overflow-hidden bg-background">
            <button
              onClick={() => setViewMode('kanban')}
              title="Kanban view"
              className={[
                'px-2.5 py-1.5 transition-colors',
                viewMode === 'kanban' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted',
              ].join(' ')}
            >
              <LayoutGrid className="size-3.5" />
            </button>
            <button
              onClick={() => setViewMode('table')}
              title="Table view"
              className={[
                'px-2.5 py-1.5 transition-colors',
                viewMode === 'table' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted',
              ].join(' ')}
            >
              <List className="size-3.5" />
            </button>
          </div>

          <Button onClick={() => setCreateOpen(true)} id="create-task-btn">
            <Plus className="mr-2 size-4" />Create Task
          </Button>
        </div>
      </div>

      {/* Board / Table */}
      {instances.length === 0 && !loading ? (
        <EmptyState icon={<CheckSquare className="size-6" />} title="No tasks yet"
          description="Create a task from a template and assign it to a worker."
          action={{ label: 'Create Task', onClick: () => setCreateOpen(true) }} />
      ) : viewMode === 'table' ? (
        <TaskTableView
          tasks={filtered}
          loading={loading}
          onRowClick={(t) => setSelectedTaskId(t.id)}
          onDelete={setDeleteTarget}
        />
      ) : (
        <DndContext sensors={sensors} collisionDetection={pointerWithin} onDragStart={onDragStart} onDragEnd={onDragEnd}>
          <div className="grid grid-cols-4 gap-3">
            {COLUMNS.map((col) => (
              <KanbanColumn key={col.id} col={col} tasks={colData.tasksByCol[col.id] || []} loading={loading} onDelete={setDeleteTarget} onCardClick={(t) => setSelectedTaskId(t.id)} />
            ))}
          </div>
          <DragOverlay dropAnimation={{ duration: 180, easing: 'cubic-bezier(0.18,0.67,0.6,1.22)' }}>
            {activeTask ? <CardVisual task={activeTask} isOverlay /> : null}
          </DragOverlay>
        </DndContext>
      )}

      <CreateTaskSheet open={createOpen} onOpenChange={setCreateOpen} templates={templates} companyId={companyId} onCreated={() => { invalidateCache(instancesKey); refetch(); }} />
      <ConfirmDialog open={!!deleteTarget} onOpenChange={(v) => !v && setDeleteTarget(null)}
        title="Delete Task" description={`Delete "${deleteTarget?.name}"? This cannot be undone.`}
        confirmLabel="Delete" destructive loading={deleting} onConfirm={handleDelete} />

      <TaskDetailDrawer
        task={selectedTask}
        cacheKey={instancesKey}
        onClose={() => setSelectedTaskId(null)}
        onRefetch={() => { invalidateCache(instancesKey); refetch(); }}
      />
    </div>
  );
}
