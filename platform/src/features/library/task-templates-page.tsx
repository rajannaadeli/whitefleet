import { useState, useId, useRef, useMemo, useEffect, useCallback } from 'react';
import {
  ClipboardList, Plus, Pencil, Trash2,
  CheckSquare, Tag, Users, RepeatIcon, Clock,
  GripVertical, X, Settings2, DownloadCloud, CheckCircle2, Cloud,
  ChevronDown, ChevronUp, ChevronsUpDown, Filter, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, Search,
  Type,
  AlignLeft,
  Hash,
  Calendar,
  List,
} from 'lucide-react';
import {
  useReactTable,
  getCoreRowModel,

  getSortedRowModel,
  getPaginationRowModel,
  flexRender,
  type ColumnDef,
  type SortingState,
  type VisibilityState,
} from '@tanstack/react-table';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { toast } from 'sonner';
import { PageHeader } from '@/components/shared/page-header';
import { EmptyState } from '@/components/shared/empty-state';

import { FormSheet } from '@/components/shared/form-sheet';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { IconButton } from '@/components/shared/icon-button';
import { useApiQuery, useApiMutation } from '@/hooks/use-api';
import { useAuth } from '@/hooks/use-auth';
import { invalidateCache } from '@/lib/api-cache';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import type {
  TaskTemplate,
  TaskCustomField,
  TaskCompletionRequirements,
  TaskDefaultPayment,
} from '@/types';

// ─── Constants ────────────────────────────────────────────────────────────────

const TASK_TYPES = [
  { value: 'general', label: 'General' },
  { value: 'inspection', label: 'Inspection' },
  { value: 'maintenance', label: 'Maintenance' },
  { value: 'installation', label: 'Installation' },
] as const;

function SortIcon({ direction }: { direction: 'asc' | 'desc' | false }) {
  if (direction === 'asc') return <ChevronUp className="ml-1 size-3.5 text-primary" />;
  if (direction === 'desc') return <ChevronDown className="ml-1 size-3.5 text-primary" />;
  return <ChevronsUpDown className="ml-1 size-3.5 opacity-30" />;
}

// const FIELD_TYPES = [
//   { value: 'text', label: 'Text' },
//   { value: 'textarea', label: 'Long Text' },
//   { value: 'number', label: 'Number' },
//   { value: 'select', label: 'Dropdown' },
//   { value: 'checkbox', label: 'Checkbox' },
//   { value: 'date', label: 'Date' },
//   { value: 'image', label: 'Photo Upload' },
//   { value: 'signature', label: 'Signature' },
//   { value: 'location', label: 'Location' },
// ] as const;

const COMPLETION_LABELS: Record<keyof TaskCompletionRequirements, string> = {
  image: 'Photo required',
  signature: 'Signature required',
  number: 'Number entry required',
  location: 'GPS location required',
  description: 'Description required',
  checklist: 'All checklist items must be checked',
};

const PAY_UNITS = [
  { value: 'no_pay', label: 'No Payment' },
  { value: 'per_unit', label: 'Per Unit' },
  { value: 'per_hour', label: 'Per Hour' },
  { value: 'fixed', label: 'Fixed Amount' },
] as const;

const DAYS_OF_WEEK = [
  { value: 0, short: 'Sun', label: 'Sunday' },
  { value: 1, short: 'Mon', label: 'Monday' },
  { value: 2, short: 'Tue', label: 'Tuesday' },
  { value: 3, short: 'Wed', label: 'Wednesday' },
  { value: 4, short: 'Thu', label: 'Thursday' },
  { value: 5, short: 'Fri', label: 'Friday' },
  { value: 6, short: 'Sat', label: 'Saturday' },
] as const;

// ─── Form state ───────────────────────────────────────────────────────────────

// NOTE: SchedulingConfig removed from templates (Feature 1).
// Recurring schedule now lives on the task INSTANCE, set at task creation time.

interface TemplateForm {
  name: string;
  type: string;
  status: string;
  details: string;
  /** Creation-phase fields (shown when worker fills in a task from this template) */
  creationFields: TaskCustomField[];
  /** Completion-phase fields (shown when worker/admin marks the task done) */
  completionFields: TaskCustomField[];
  completion: TaskCompletionRequirements;
  defaultPayment: TaskDefaultPayment;
}

const EMPTY_FORM: TemplateForm = {
  name: '',
  type: 'general',
  status: 'active',
  details: '',
  creationFields: [],
  completionFields: [],
  completion: { image: true },
  defaultPayment: { unit: 'no_pay', amount: 0 },
};

// function newField(): TaskCustomField {
//   return { id: crypto.randomUUID(), name: '', fieldType: 'text', required: false };
// }

// ─── Custom Fields Builder ────────────────────────────────────────────────────


const FIELD_TYPES = [
  { value: "text", label: "Short text", Icon: Type },
  { value: "textarea", label: "Long text", Icon: AlignLeft },
  { value: "number", label: "Number", Icon: Hash },
  { value: "date", label: "Date", Icon: Calendar },
  { value: "select", label: "Dropdown", Icon: List },
  { value: "checkbox", label: "Yes / No", Icon: CheckSquare },
];

let _id = 0;
const newField = (phase: 'creation' | 'completion' = 'creation') => ({
  id: `field_${++_id}_${Date.now()}`,
  name: "",
  fieldType: "text" as const,
  required: false,
  options: [] as string[],
  phase,
});

// ─── OptionsEditor ────────────────────────────────────────────────────────────

function OptionsEditor({ options = [], onChange }: { options?: string[]; onChange: (v: string[]) => void }) {
  const [draft, setDraft] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const commit = () => {
    const trimmed = draft.trim().replace(/,$/, "").trim();
    if (!trimmed) return;
    const newOptions = trimmed
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .filter((s) => !options.includes(s));
    if (newOptions.length) onChange([...options, ...newOptions]);
    setDraft("");
  };

  const removeOption = (opt: string) => onChange(options.filter((o) => o !== opt));

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === ",") { e.preventDefault(); commit(); }
    if (e.key === "Backspace" && draft === "" && options.length) {
      onChange(options.slice(0, -1));
    }
  };

  return (
    <div className="mt-2">
      <p className="text-xs font-medium text-muted-foreground mb-1.5">
        Dropdown options
      </p>
      <div
        className="flex flex-wrap gap-1.5 p-2 min-h-9 rounded-md border bg-background
                   focus-within:ring-1 focus-within:ring-ring cursor-text"
        onClick={() => inputRef.current?.focus()}
      >
        {options.map((opt) => (
          <span
            key={opt}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md
                       bg-secondary text-secondary-foreground text-xs font-medium"
          >
            {opt}
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); removeOption(opt); }}
              className="text-muted-foreground hover:text-foreground transition-colors"
              aria-label={`Remove option ${opt}`}
            >
              <X className="size-3" />
            </button>
          </span>
        ))}
        <input
          ref={inputRef}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={handleKeyDown}
          onBlur={commit}
          placeholder={options.length === 0 ? "Type an option, press Enter…" : "Add another…"}
          className="flex-1 min-w-24 text-xs bg-transparent outline-none placeholder:text-muted-foreground/60"
        />
      </div>
      {options.length === 0 && (
        <p className="text-[11px] text-muted-foreground/60 mt-1">
          Separate multiple options with a comma or Enter
        </p>
      )}
    </div>
  );
}

// ─── FieldRow ─────────────────────────────────────────────────────────────────

function FieldRow({ field, onUpdate, onRemove }: { field: any; onUpdate: (patch: any) => void; onRemove: () => void }) {
  const reqId = useId();
  const activeType = FIELD_TYPES.find((f) => f.value === field.fieldType);

  return (
    <div
      className="group rounded-xl border bg-card transition-shadow
                 hover:shadow-sm focus-within:shadow-sm"
    >
      {/* ── Header row ── */}
      <div className="flex items-center gap-2 px-3 pt-3 pb-2.5">
        {/* Drag handle */}
        <button
          type="button"
          className="cursor-grab text-muted-foreground/30 group-hover:text-muted-foreground/60
                     hover:!text-muted-foreground transition-colors shrink-0 touch-none"
          aria-label="Drag to reorder"
        >
          <GripVertical className="size-4" />
        </button>

        {/* Field name */}
        <input
          value={field.name}
          onChange={(e) => onUpdate({ name: e.target.value })}
          placeholder="Field label  e.g. Vehicle Rego"
          className="flex-1 h-8 px-2.5 rounded-md text-sm bg-transparent border
                     border-transparent hover:border-input focus:border-input
                     focus:outline-none focus:ring-1 focus:ring-ring
                     placeholder:text-muted-foreground/50 transition-colors"
        />

        {/* Remove */}
        <button
          type="button"
          onClick={onRemove}
          className="shrink-0 size-7 flex items-center justify-center rounded-md
                     text-muted-foreground/30 hover:text-destructive hover:bg-destructive/8
                     opacity-0 group-hover:opacity-100 focus:opacity-100
                     transition-all duration-150"
          aria-label="Remove field"
        >
          <X className="size-3.5" />
        </button>
      </div>

      {/* ── Controls row ── */}
      <div className="flex items-center gap-3 px-3 pb-3 pl-9">
        {/* Type select */}
        <div className="relative flex-1 max-w-44">
          <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none">
            {activeType && <activeType.Icon className="size-3.5" />}
          </span>
          <select
            value={field.fieldType}
            onChange={(e) => onUpdate({ fieldType: e.target.value, options: [] })}
            className="w-full h-8 pl-7 pr-7 rounded-md border bg-background text-xs
                       text-foreground appearance-none cursor-pointer
                       focus:outline-none focus:ring-1 focus:ring-ring"
          >
            {FIELD_TYPES.map((ft) => (
              <option key={ft.value} value={ft.value}>{ft.label}</option>
            ))}
          </select>
          <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 size-3 text-muted-foreground pointer-events-none" />
        </div>

        {/* Required toggle */}
        <label
          htmlFor={reqId}
          className="flex items-center gap-2 cursor-pointer select-none ml-auto"
        >
          <div className="relative">
            <input
              type="checkbox"
              id={reqId}
              checked={field.required}
              onChange={(e) => onUpdate({ required: e.target.checked })}
              className="sr-only peer"
            />
            <div
              className="w-7 h-4 rounded-full border-2 border-muted-foreground/25 bg-muted
                         peer-checked:bg-primary peer-checked:border-primary
                         peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-1
                         transition-all duration-200"
            />
            <div
              className="absolute top-0.5 left-0.5 size-3 rounded-full bg-muted-foreground/40
                         peer-checked:translate-x-3 peer-checked:bg-primary-foreground
                         transition-all duration-200 shadow-sm"
            />
          </div>
          <span className="text-xs text-muted-foreground">Required</span>
        </label>
      </div>

      {/* ── Options editor (select type only) ── */}
      {field.fieldType === "select" && (
        <div className="px-3 pb-3 pl-9 border-t pt-2.5 mt-0">
          <OptionsEditor
            options={field.options ?? []}
            onChange={(options: string[]) => onUpdate({ options })}
          />
        </div>
      )}
    </div>
  );
}

// ─── CustomFieldsBuilder ──────────────────────────────────────────────────────

export function CustomFieldsBuilder({
  fields, onChange, phase, emptyLabel,
}: {
  fields: any[];
  onChange: (f: any[]) => void;
  phase: 'creation' | 'completion';
  emptyLabel?: string;
}) {
  const update = (id: string, patch: any) =>
    onChange(fields.map((f) => (f.id === id ? { ...f, ...patch } : f)));
  const remove = (id: string) => onChange(fields.filter((f) => f.id !== id));
  const add = () => onChange([...fields, newField(phase)]);

  return (
    <div className="space-y-2">
      {fields.length === 0 ? (
        <div className="flex flex-col items-center gap-1 py-6 rounded-xl border border-dashed">
          <p className="text-sm font-medium text-muted-foreground">No fields yet</p>
          <p className="text-xs text-muted-foreground/60">
            {emptyLabel ?? 'Add fields below.'}
          </p>
        </div>
      ) : (
        fields.map((field) => (
          <FieldRow
            key={field.id}
            field={field}
            onUpdate={(patch: any) => update(field.id, patch)}
            onRemove={() => remove(field.id)}
          />
        ))
      )}

      <button
        type="button"
        onClick={add}
        className="w-full h-9 flex items-center justify-center gap-1.5
                   rounded-lg border border-dashed text-sm text-muted-foreground
                   hover:border-primary/50 hover:text-primary hover:bg-primary/4
                   transition-all duration-150 mt-1"
      >
        <Plus className="size-4" />
        Add field
      </button>
    </div>
  );
}



// ─── Template Form Sheet ──────────────────────────────────────────────────────

function TemplateSheet({
  open, onOpenChange, editingId, form, setForm, onSave, saving,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  editingId: string | null;
  form: TemplateForm;
  setForm: (f: TemplateForm) => void;
  onSave: () => void;
  saving: boolean;
}) {
  const baseId = useId();

  const toggleCompletion = (key: keyof TaskCompletionRequirements) => {
    setForm({ ...form, completion: { ...form.completion, [key]: !form.completion[key] } });
  };

  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title={editingId ? 'Edit Task Template' : 'New Task Template'}
      description="Define a reusable task blueprint. Workers will use this as their guide."
      onSave={onSave}
      saving={saving}
    >
      <div className="space-y-5">
        {/* Basic info */}
        <div className="space-y-1.5">
          <Label htmlFor={`${baseId}-name`}>Template Name <span className="text-destructive">*</span></Label>
          <Input id={`${baseId}-name`} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. End of Shift Checklist" />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label htmlFor={`${baseId}-type`}>Type</Label>
            <Select value={form.type} onValueChange={(v) => v && setForm({ ...form, type: v })}>
              <SelectTrigger id={`${baseId}-type`}><SelectValue /></SelectTrigger>
              <SelectContent>{TASK_TYPES.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={`${baseId}-status`}>Status</Label>
            <Select value={form.status} onValueChange={(v) => v && setForm({ ...form, status: v })}>
              <SelectTrigger id={`${baseId}-status`}><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="draft">Draft</SelectItem>
                <SelectItem value="inactive">Inactive</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={`${baseId}-desc`}>Description / Instructions</Label>
          <Textarea id={`${baseId}-desc`} value={form.details} onChange={(e) => setForm({ ...form, details: e.target.value })} placeholder="Describe what the worker needs to do…" rows={3} />
        </div>

        <Separator />

        {/* Section A — Task Creation Fields */}
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <div className="flex size-5 items-center justify-center rounded bg-blue-100 text-blue-700 text-[10px] font-bold shrink-0">A</div>
            <div>
              <p className="text-sm font-medium">Task Creation Fields</p>
              <p className="text-xs text-muted-foreground">Supervisors fill these in when a task is created from this template.</p>
            </div>
          </div>
          <CustomFieldsBuilder
            fields={form.creationFields}
            onChange={(creationFields: any[]) => setForm({ ...form, creationFields })}
            phase="creation"
            emptyLabel="Workers will fill in standard information only."
          />
        </div>

        <Separator />

        {/* Section B — Task Completion Fields */}
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <div className="flex size-5 items-center justify-center rounded bg-emerald-100 text-emerald-700 text-[10px] font-bold shrink-0">B</div>
            <div>
              <p className="text-sm font-medium">Task Completion Fields</p>
              <p className="text-xs text-muted-foreground">Workers fill these in only when marking the task as complete. Hidden during task creation.</p>
            </div>
          </div>
          <CustomFieldsBuilder
            fields={form.completionFields}
            onChange={(completionFields: any[]) => setForm({ ...form, completionFields })}
            phase="completion"
            emptyLabel="No completion-specific fields. Workers submit proof only."
          />
        </div>

        <Separator />

        {/* Completion Requirements */}
        <div className="space-y-2">
          <div>
            <p className="text-sm font-medium">Proof of Completion</p>
            <p className="text-xs text-muted-foreground">Proof needed before a worker can mark this task done.</p>
          </div>
          <div className="space-y-2">
            {(Object.keys(COMPLETION_LABELS) as Array<keyof TaskCompletionRequirements>).map((key) => (
              <div key={key} className="flex items-center gap-2">
                <Switch id={`${baseId}-cr-${key}`} checked={!!form.completion[key]} onCheckedChange={() => toggleCompletion(key)} />
                <Label htmlFor={`${baseId}-cr-${key}`} className="text-sm cursor-pointer">{COMPLETION_LABELS[key]}</Label>
              </div>
            ))}
          </div>
        </div>

        <Separator />

        {/* Default Payment */}
        <div className="space-y-2">
          <div>
            <p className="text-sm font-medium">Default Payment</p>
            <p className="text-xs text-muted-foreground">Can be overridden per task instance.</p>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label>Pay Type</Label>
              <Select value={form.defaultPayment.unit} onValueChange={(v) => setForm({ ...form, defaultPayment: { ...form.defaultPayment, unit: v as TaskDefaultPayment['unit'] } })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{PAY_UNITS.map((p) => <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            {form.defaultPayment.unit !== 'no_pay' && (
              <div className="space-y-1.5">
                <Label>Amount ($)</Label>
                <Input type="number" min={0} step={0.01} value={form.defaultPayment.amount}
                  onChange={(e) => setForm({ ...form, defaultPayment: { ...form.defaultPayment, amount: parseFloat(e.target.value) || 0 } })}
                  placeholder="0.00" />
              </div>
            )}
          </div>
        </div>

        {/* NOTE — Recurring Schedule removed from templates (Feature 1).
            Recurrence is now set per task instance at task creation time.
            See CreateTaskSheet in today-tasks-page.tsx for the scheduling controls. */}
      </div>
    </FormSheet>
  );
}





// ─── Type badge ───────────────────────────────────────────────────────────────

function TypeBadge({ type }: { type?: string | null }) {
  const colors: Record<string, string> = {
    general: 'bg-slate-100 text-slate-700',
    inspection: 'bg-blue-50 text-blue-700',
    maintenance: 'bg-amber-50 text-amber-700',
    installation: 'bg-emerald-50 text-emerald-700',
  };
  const label = TASK_TYPES.find((t) => t.value === type)?.label ?? type ?? 'General';
  const cls = colors[type ?? ''] ?? colors.general;
  return (
    <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ${cls}`}>
      {label}
    </span>
  );
}

// ─── Completion summary ───────────────────────────────────────────────────────

function CompletionSummary({ completion }: { completion?: TaskCompletionRequirements }) {
  if (!completion) return <span className="text-xs text-muted-foreground">—</span>;
  const active = Object.entries(completion)
    .filter(([, v]) => v)
    .map(([k]) => k);
  if (active.length === 0) return <span className="text-xs text-muted-foreground">None</span>;
  return (
    <div className="flex flex-wrap gap-1">
      {active.map((k) => (
        <span key={k} className="text-[10px] rounded bg-primary/10 text-primary px-1.5 py-0.5 font-medium capitalize">
          {k}
        </span>
      ))}
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export function TaskTemplatesPage() {
  const { api } = useAuth();
  const cacheKey = `/api/platform/task-templates`;

  const { data, loading, refetch } = useApiQuery<TaskTemplate[]>(api, cacheKey);
  const templates: TaskTemplate[] = Array.isArray(data) ? data : (data as any)?.items ?? [];

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [form, setForm] = useState<TemplateForm>(EMPTY_FORM);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<TaskTemplate | null>(null);

  // TanStack Table state
  const [sorting, setSorting] = useState<SortingState>([]);
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>({});

  const { mutate: save, loading: saving } = useApiMutation((body: any) =>
    editingId
      ? api.patch(`/api/platform/task-templates/${editingId}`, body)
      : api.post(`/api/platform/task-templates`, body)
  );
  const { mutate: del, loading: deleting } = useApiMutation(() =>
    deleteTarget ? api.delete(`/api/platform/task-templates/${deleteTarget.id}`) : Promise.resolve({ ok: false, error: 'No target' }),
  );

  const filtered = useMemo(() => templates.filter((t) => {
    const matchSearch = !search || t.name.toLowerCase().includes(search.toLowerCase());
    const matchType = typeFilter === 'all' || t.type === typeFilter;
    return matchSearch && matchType;
  }), [templates, search, typeFilter]);

  const stats = {
    total: templates.length,
    active: templates.filter((t) => t.status === 'active').length,
    totalTasks: templates.reduce((s, t) => s + (t.taskCount ?? 0), 0),
  };

  const openCreate = useCallback(() => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setSheetOpen(true);
  }, []);

  const openEdit = useCallback((t: any) => {
    setEditingId(t.id);
    const rawFields = (t.custom_fields || t.customFields || []) as TaskCustomField[];

    // Split custom fields into creation vs completion based on phase
    const creationFields = rawFields.filter((f) => !f.phase || f.phase === 'creation');
    const completionFields = rawFields.filter((f) => f.phase === 'completion');

    setForm({
      name: t.name,
      type: t.type ?? 'general',
      status: t.status ?? 'active',
      details: t.description || t.details || '',
      creationFields,
      completionFields,
      completion: (t.completion_requirements || t.completion) ?? { image: true },
      defaultPayment: (t.default_payment || t.defaultPayment) ?? { unit: 'no_pay', amount: 0 },
    });
    setSheetOpen(true);
  }, []);

  const handleSave = async () => {
    if (!form.name.trim()) { toast.error('Template name is required'); return; }

    // Combine both phases into a single customFields array for storage
    const allCustomFields = [
      ...form.creationFields.map((f) => ({ ...f, phase: 'creation' })),
      ...form.completionFields.map((f) => ({ ...f, phase: 'completion' }))
    ];

    await save(
      {
        name: form.name.trim(),
        description: form.details,
        status: form.status,
        type: form.type,
        customFields: allCustomFields,
        completion: form.completion,
        defaultPayment: form.defaultPayment,
      },
      {
        successMessage: editingId ? 'Template updated' : 'Template created',
        onSuccess: () => {
          invalidateCache(cacheKey);
          refetch();
          setSheetOpen(false);
        },
      },
    );
  };

  const handleDelete = async () => {
    await del(undefined, {
      successMessage: 'Template deleted',
      onSuccess: () => {
        invalidateCache(cacheKey);
        refetch();
        setDeleteTarget(null);
      },
    });
  };

  const columns: ColumnDef<TaskTemplate>[] = useMemo(() => [
    {
      id: 'name',
      accessorFn: (t) => t.name,
      header: ({ column }) => (
        <button
          className="flex items-center text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
          onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')}
        >
          Template Name
          <SortIcon direction={column.getIsSorted()} />
        </button>
      ),
      cell: ({ row }) => {
        const t = row.original;
        return (
          <div className="flex items-center gap-3">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-indigo-50">
              <ClipboardList className="size-4 text-indigo-600" />
            </div>
            <div className="min-w-0">
              <p className="font-medium text-sm flex items-center gap-1.5">
                <span className="truncate">{t.name}</span>
              </p>
              {(t.description || t.details) && (
                <p className="text-xs text-muted-foreground truncate max-w-64">{t.description || t.details}</p>
              )}
            </div>
          </div>
        );
      },
    },
    {
      id: 'type',
      accessorFn: (t) => t.type,
      header: ({ column }) => (
        <button
          className="flex items-center text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
          onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')}
        >
          Type
          <SortIcon direction={column.getIsSorted()} />
        </button>
      ),
      cell: ({ row }) => <TypeBadge type={row.original.type} />,
    },
    {
      id: 'completion',
      header: 'Proof Required',
      cell: ({ row }) => <CompletionSummary completion={(row.original as any).completion_requirements || row.original.completion} />,
    },
    {
      id: 'actions',
      header: '',
      cell: ({ row }) => {
        const t = row.original;
        return (
          <div className="flex items-center justify-end gap-1">
            <IconButton tooltip="Edit template" onClick={() => openEdit(t)}>
              <Pencil className="size-4" />
            </IconButton>
            <IconButton tooltip="Delete template" className="text-destructive" onClick={() => setDeleteTarget(t)}>
              <Trash2 className="size-4" />
            </IconButton>
          </div>
        );
      },
    },
  ], [openEdit]);

  const table = useReactTable({
    data: filtered,
    columns,
    state: {
      sorting,
      columnVisibility,
    },
    onSortingChange: setSorting,
    onColumnVisibilityChange: setColumnVisibility,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: { pagination: { pageSize: 15 } },
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Global Task Templates"
        description="Task templates available to all companies in the WhiteFleet resource centre. Companies can fork these."
      />

      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {[
          { label: 'Total Templates', value: stats.total, icon: <ClipboardList className="size-4 text-indigo-600" />, bg: 'bg-indigo-50' },
          { label: 'Active Templates', value: stats.active, icon: <CheckSquare className="size-4 text-emerald-600" />, bg: 'bg-emerald-50' },
        ].map((s) => (
          <div key={s.label} className="rounded-xl border bg-card p-4 flex items-center gap-3">
            <div className={`flex size-9 items-center justify-center rounded-lg ${s.bg}`}>{s.icon}</div>
            <div>
              <p className="text-xs text-muted-foreground">{s.label}</p>
              <p className="text-2xl font-bold tabular-nums">{s.value}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="rounded-xl border bg-card overflow-hidden">
        {/* Toolbar */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 px-4 py-3 border-b bg-muted/20">
          {/* Search */}
          <div className="relative flex-1 min-w-0 w-full sm:max-w-xs">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground pointer-events-none" />
            <Input
              placeholder="Search templates…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-8 h-8 text-sm bg-background"
            />
            {search && (
              <button
                onClick={() => setSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>

          <Select value={typeFilter} onValueChange={(v) => v && setTypeFilter(v)}>
            <SelectTrigger className="h-8 text-xs w-[140px] bg-background">
              <Settings2 className="size-3.5 mr-1.5 text-muted-foreground" />
              <SelectValue placeholder="All types" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Types</SelectItem>
              {TASK_TYPES.map((t) => (
                <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="h-8 text-xs gap-1.5 bg-background">
                <Filter className="size-3.5" />
                Columns
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-44">
              <DropdownMenuGroup>
                <DropdownMenuLabel className="text-xs">Toggle columns</DropdownMenuLabel>
                <DropdownMenuSeparator />
                {table
                  .getAllColumns()
                  .filter((col) => col.getCanHide())
                  .map((col) => (
                    <DropdownMenuCheckboxItem
                      key={col.id}
                      className="capitalize text-xs"
                      checked={col.getIsVisible()}
                      onCheckedChange={(v) => col.toggleVisibility(v)}
                    >
                      {col.id === 'name' ? 'Template' :
                        col.id === 'type' ? 'Type' :
                          col.id === 'completion' ? 'Proof Required' :
                            col.id === 'actions' ? 'Actions' :
                              col.id}
                    </DropdownMenuCheckboxItem>
                  ))}
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>

          <div className="flex items-center gap-2 ml-auto">
            <Button size="sm" onClick={openCreate} className="h-8 gap-1.5">
              <Plus className="size-3.5" /> New Global Template
            </Button>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              {table.getHeaderGroups().map((headerGroup) => (
                <TableRow key={headerGroup.id} className="hover:bg-transparent border-b bg-muted/10">
                  {headerGroup.headers.map((header) => (
                    <TableHead key={header.id} className="h-10 px-4 first:pl-4">
                      {header.isPlaceholder
                        ? null
                        : flexRender(header.column.columnDef.header, header.getContext())}
                    </TableHead>
                  ))}
                </TableRow>
              ))}
            </TableHeader>

            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={columns.length} className="h-24 text-center">
                    <span className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
                      <ClipboardList className="size-4 animate-pulse" /> Loading templates...
                    </span>
                  </TableCell>
                </TableRow>
              ) : table.getRowModel().rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={columns.length} className="py-16 text-center">
                    <EmptyState
                      icon={<ClipboardList className="size-6" />}
                      title={search || typeFilter !== 'all' ? 'No matches found' : 'No task templates yet'}
                      description={search || typeFilter !== 'all' ? 'Try adjusting your filters.' : 'Create a template to start defining reusable tasks for your team.'}
                      action={(!search && typeFilter === 'all') ? { label: 'New Template', onClick: openCreate } : undefined}
                    />
                  </TableCell>
                </TableRow>
              ) : (
                table.getRowModel().rows.map((row) => (
                  <TableRow
                    key={row.id}
                    className="hover:bg-muted/40 transition-colors border-b last:border-0"
                  >
                    {row.getVisibleCells().map((cell) => (
                      <TableCell key={cell.id} className="px-4 py-3">
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </TableCell>
                    ))}
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        {/* Pagination */}
        {!loading && table.getPageCount() > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t bg-muted/10">
            <div className="flex items-center gap-2">
              <p className="text-xs text-muted-foreground">
                Page <span className="font-medium text-foreground">{table.getState().pagination.pageIndex + 1}</span> of{' '}
                <span className="font-medium text-foreground">{table.getPageCount()}</span>
              </p>
              <Select
                value={String(table.getState().pagination.pageSize)}
                onValueChange={(v) => table.setPageSize(Number(v))}
              >
                <SelectTrigger className="h-7 text-xs w-[80px] bg-background">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {[10, 15, 25, 50].map((size) => (
                    <SelectItem key={size} value={String(size)} className="text-xs">
                      {size} rows
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center gap-1">
              <Button
                variant="outline"
                size="icon"
                className="size-7"
                onClick={() => table.setPageIndex(0)}
                disabled={!table.getCanPreviousPage()}
              >
                <ChevronsLeft className="size-3.5" />
              </Button>
              <Button
                variant="outline"
                size="icon"
                className="size-7"
                onClick={() => table.previousPage()}
                disabled={!table.getCanPreviousPage()}
              >
                <ChevronLeft className="size-3.5" />
              </Button>
              <Button
                variant="outline"
                size="icon"
                className="size-7"
                onClick={() => table.nextPage()}
                disabled={!table.getCanNextPage()}
              >
                <ChevronRight className="size-3.5" />
              </Button>
              <Button
                variant="outline"
                size="icon"
                className="size-7"
                onClick={() => table.setPageIndex(table.getPageCount() - 1)}
                disabled={!table.getCanNextPage()}
              >
                <ChevronsRight className="size-3.5" />
              </Button>
            </div>
          </div>
        )}
      </div>

      <TemplateSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        editingId={editingId}
        form={form}
        setForm={setForm}
        onSave={handleSave}
        saving={saving}
      />
      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(v) => !v && setDeleteTarget(null)}
        title="Delete Global Template?"
        description={`Are you sure you want to delete "${deleteTarget?.name}"? This will NOT affect companies that have already forked it, but it will be removed from the resource centre.`}
        onConfirm={handleDelete}
        loading={deleting}
        destructive
      />
    </div>
  );
}

// Rename component export for platform usage
export { TaskTemplatesPage as TaskTemplates };
