import { useState, useId, useRef, useMemo, useEffect } from 'react';
import {
  ClipboardList, Plus, Pencil, Trash2,
  CheckSquare, Settings2, DownloadCloud, Cloud,
  ChevronDown, ChevronUp, ChevronsUpDown, Filter, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, Search,
  Type,
  AlignLeft,
  Hash,
  Calendar,
  List,
  X,
  Users,
  GripVertical,
  CheckCircle2,
  Tag,
} from 'lucide-react';
import { StepWizard } from '@/components/shared/step-wizard';
import { useFormValidation } from '@/hooks/use-form-validation';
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
import { ResourceStatusBadge } from '@/components/shared/resource-status-badge';
import { IconButton } from '@/components/shared/icon-button';
import { useApiQuery, useApiMutation } from '@/hooks/use-api';
import { useAuth } from '@/hooks/use-auth';
import { useCompany } from '@/hooks/use-company';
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

function OptionsEditor({ options = [], onChange, isReadOnly }: { options?: string[]; onChange: (v: string[]) => void; isReadOnly?: boolean }) {
  const [draft, setDraft] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const commit = () => {
    if (isReadOnly) return;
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

  const removeOption = (opt: string) => !isReadOnly && onChange(options.filter((o) => o !== opt));

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (isReadOnly) return;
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
        className={[
          "flex flex-wrap gap-1.5 p-2 min-h-9 rounded-md border bg-background",
          !isReadOnly && "focus-within:ring-1 focus-within:ring-ring cursor-text",
          isReadOnly && "bg-muted/30 opacity-70 cursor-default"
        ].filter(Boolean).join(' ')}
        onClick={() => !isReadOnly && inputRef.current?.focus()}
      >
        {options.map((opt) => (
          <span
            key={opt}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md
                       bg-secondary text-secondary-foreground text-xs font-medium"
          >
            {opt}
            {!isReadOnly && (
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); removeOption(opt); }}
                className="text-muted-foreground hover:text-foreground transition-colors"
                aria-label={`Remove option ${opt}`}
              >
                <X className="size-3" />
              </button>
            )}
          </span>
        ))}
        {!isReadOnly && (
          <input
            ref={inputRef}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={handleKeyDown}
            onBlur={commit}
            placeholder={options.length === 0 ? "Type an option, press Enter…" : "Add another…"}
            className="flex-1 min-w-24 text-xs bg-transparent outline-none placeholder:text-muted-foreground/60"
          />
        )}
      </div>
    </div>
  );
}

// ─── FieldRow ─────────────────────────────────────────────────────────────────

function FieldRow({ field, onUpdate, onRemove, isReadOnly }: { field: any; onUpdate: (patch: any) => void; onRemove: () => void; isReadOnly?: boolean }) {
  const reqId = useId();
  const activeType = FIELD_TYPES.find((f) => f.value === field.fieldType);

  return (
    <div
      className={[
        "group rounded-xl border bg-card transition-shadow",
        !isReadOnly && "hover:shadow-sm focus-within:shadow-sm",
        isReadOnly && "opacity-80"
      ].filter(Boolean).join(' ')}
    >
      {/* ── Header row ── */}
      <div className="flex items-center gap-2 px-3 pt-3 pb-2.5">
        {/* Drag handle */}
        {!isReadOnly && (
          <button
            type="button"
            className="cursor-grab text-muted-foreground/30 group-hover:text-muted-foreground/60
                       hover:!text-muted-foreground transition-colors shrink-0 touch-none"
            aria-label="Drag to reorder"
          >
            <GripVertical className="size-4" />
          </button>
        )}

        {/* Field name */}
        <input
          value={field.name}
          onChange={(e) => !isReadOnly && onUpdate({ name: e.target.value })}
          placeholder="Field label  e.g. Vehicle Rego"
          readOnly={isReadOnly}
          className={[
            "flex-1 h-8 px-2.5 rounded-md text-sm bg-transparent border",
            isReadOnly ? "border-transparent cursor-default" : "border-transparent hover:border-input focus:border-input focus:outline-none focus:ring-1 focus:ring-ring placeholder:text-muted-foreground/50 transition-colors"
          ].join(' ')}
        />

        {/* Remove */}
        {!isReadOnly && (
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
        )}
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
            onChange={(e) => !isReadOnly && onUpdate({ fieldType: e.target.value, options: [] })}
            disabled={isReadOnly}
            className={[
              "w-full h-8 pl-7 pr-7 rounded-md border bg-background text-xs",
              "text-foreground appearance-none focus:outline-none focus:ring-1 focus:ring-ring",
              isReadOnly ? "cursor-default" : "cursor-pointer"
            ].join(' ')}
          >
            {FIELD_TYPES.map((ft) => (
              <option key={ft.value} value={ft.value}>{ft.label}</option>
            ))}
          </select>
          {!isReadOnly && <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 size-3 text-muted-foreground pointer-events-none" />}
        </div>

        {/* Required toggle */}
        <label
          htmlFor={reqId}
          className={[
            "flex items-center gap-2 select-none ml-auto",
            isReadOnly ? "cursor-default" : "cursor-pointer"
          ].join(' ')}
        >
          <div className="relative">
            <input
              type="checkbox"
              id={reqId}
              checked={field.required}
              onChange={(e) => !isReadOnly && onUpdate({ required: e.target.checked })}
              disabled={isReadOnly}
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
            isReadOnly={isReadOnly}
          />
        </div>
      )}
    </div>
  );
}

// ─── CustomFieldsBuilder ──────────────────────────────────────────────────────

export function CustomFieldsBuilder({
  fields, onChange, phase, emptyLabel, isReadOnly
}: {
  fields: any[];
  onChange: (f: any[]) => void;
  phase: 'creation' | 'completion';
  emptyLabel?: string;
  isReadOnly?: boolean;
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
            isReadOnly={isReadOnly}
          />
        ))
      )}

      {!isReadOnly && (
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
      )}
    </div>
  );
}



// ─── Field Error Helper ───────────────────────────────────────────────────────

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p className="text-xs text-destructive mt-1 flex items-center gap-1">
      <span className="size-1.5 rounded-full bg-destructive shrink-0 inline-block" />
      {message}
    </p>
  );
}

// ─── Template Form Wizard ─────────────────────────────────────────────────────

const TEMPLATE_WIZARD_STEPS = [
  { id: 'basic',      title: 'Basic Info',         description: 'Name, type and a short description for this template.' },
  { id: 'creation',   title: 'Creation Fields',    description: 'Fields supervisors fill in when creating a task from this template.' },
  { id: 'completion', title: 'Completion & Proof',  description: 'Fields workers fill when completing, plus required proof of completion.' },
  { id: 'payment',    title: 'Payment',             description: 'Default payment settings — can be overridden per task.' },
];

const TEMPLATE_DRAFT_KEY = 'wf_draft_task_template';

function TemplateSheet({
  open, onOpenChange, editingId, form, setForm, onSave, saving, isReadOnly
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  editingId: string | null;
  form: TemplateForm;
  setForm: (f: TemplateForm) => void;
  onSave: () => void;
  saving: boolean;
  isReadOnly?: boolean;
}) {
  const baseId = useId();
  const [wizardStep, setWizardStep] = useState(0);

  // Reset step when sheet opens/closes
  useEffect(() => {
    if (!open) setWizardStep(0);
  }, [open]);

  const toggleCompletion = (key: keyof TaskCompletionRequirements) => {
    setForm({ ...form, completion: { ...form.completion, [key]: !form.completion[key] } });
  };

  // Validation for step 1 only (name is required)
  const { validateAll, clearError, getError } = useFormValidation<{ name: string }>({
    name: { required: true, message: 'Template name is required.' },
  });

  // Build wizard steps with validation
  const steps = TEMPLATE_WIZARD_STEPS.map((s, i) => ({
    ...s,
    validate: i === 0
      ? () => {
          const ok = validateAll({ name: form.name });
          return ok;
        }
      : undefined,
  }));

  const sheetTitle = editingId
    ? isReadOnly ? 'Global Task Template' : 'Edit Task Template'
    : 'New Task Template';

  return (
    <StepWizard
      open={open}
      onOpenChange={onOpenChange}
      title={sheetTitle}
      steps={steps}
      currentStep={wizardStep}
      onStepChange={setWizardStep}
      onComplete={onSave}
      saving={saving}
      saveLabel="Save Template"
      draftKey={isReadOnly ? undefined : TEMPLATE_DRAFT_KEY}
      draftState={isReadOnly ? undefined : form}
      onRestoreDraft={(draft) => setForm(draft as TemplateForm)}
      size="wide"
      readOnly={isReadOnly}
    >
      {/* ── Step 1: Basic Info ── */}
      <fieldset disabled={isReadOnly} className={isReadOnly ? 'space-y-4 opacity-90' : 'space-y-4'}>
        <div className="space-y-1.5">
          <Label htmlFor={`${baseId}-name`}>
            Template Name <span className="text-destructive">*</span>
          </Label>
          <Input
            id={`${baseId}-name`}
            value={form.name}
            onChange={(e) => { setForm({ ...form, name: e.target.value }); clearError('name'); }}
            onBlur={() => validateAll({ name: form.name })}
            placeholder="e.g. End of Shift Checklist"
            readOnly={isReadOnly}
            className={getError('name') ? 'border-destructive focus-visible:ring-destructive/30' : ''}
          />
          <FieldError message={getError('name')} />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label htmlFor={`${baseId}-type`}>Type</Label>
            <Select value={form.type} onValueChange={(v) => v && setForm({ ...form, type: v })} disabled={isReadOnly}>
              <SelectTrigger id={`${baseId}-type`}><SelectValue /></SelectTrigger>
              <SelectContent>
                {TASK_TYPES.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={`${baseId}-status`}>Status</Label>
            <Select value={form.status} onValueChange={(v) => v && setForm({ ...form, status: v })} disabled={isReadOnly}>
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
          <Textarea
            id={`${baseId}-desc`}
            value={form.details}
            onChange={(e) => setForm({ ...form, details: e.target.value })}
            placeholder="Describe what the worker needs to do…"
            rows={4}
            readOnly={isReadOnly}
          />
          <p className="text-xs text-muted-foreground">Workers will see this when completing the task.</p>
        </div>
      </fieldset>

      {/* ── Step 2: Creation Fields ── */}
      <div className="space-y-3">
        <div className="rounded-lg bg-blue-50 border border-blue-100 px-3.5 py-2.5">
          <p className="text-sm font-medium text-blue-800">Task Creation Fields</p>
          <p className="text-xs text-blue-600 mt-0.5">Supervisors fill these in when creating a task from this template.</p>
        </div>
        <CustomFieldsBuilder
          fields={form.creationFields}
          onChange={(creationFields: any[]) => setForm({ ...form, creationFields })}
          phase="creation"
          emptyLabel="Workers will fill in standard information only."
          isReadOnly={isReadOnly}
        />
      </div>

      {/* ── Step 3: Completion & Proof ── */}
      <div className="space-y-5">
        {/* Completion fields */}
        <div className="space-y-3">
          <div className="rounded-lg bg-emerald-50 border border-emerald-100 px-3.5 py-2.5">
            <p className="text-sm font-medium text-emerald-800">Completion Fields</p>
            <p className="text-xs text-emerald-600 mt-0.5">Workers fill these only when marking the task as done. Hidden during task creation.</p>
          </div>
          <CustomFieldsBuilder
            fields={form.completionFields}
            onChange={(completionFields: any[]) => setForm({ ...form, completionFields })}
            phase="completion"
            emptyLabel="No completion-specific fields. Workers submit proof only."
            isReadOnly={isReadOnly}
          />
        </div>

        <Separator />

        {/* Proof of completion toggles */}
        <div className="space-y-3">
          <div>
            <p className="text-sm font-semibold">Proof of Completion</p>
            <p className="text-xs text-muted-foreground mt-0.5">What must a worker submit before marking this task done?</p>
          </div>
          <div className="rounded-xl border bg-card overflow-hidden divide-y">
            {(Object.keys(COMPLETION_LABELS) as Array<keyof TaskCompletionRequirements>).map((key) => (
              <div key={key} className="flex items-center justify-between px-4 py-3">
                <Label htmlFor={`${baseId}-cr-${key}`} className="text-sm cursor-pointer font-normal">
                  {COMPLETION_LABELS[key]}
                </Label>
                <Switch
                  id={`${baseId}-cr-${key}`}
                  checked={!!form.completion[key]}
                  onCheckedChange={() => toggleCompletion(key)}
                  disabled={isReadOnly}
                />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ── Step 4: Payment ── */}
      <div className="space-y-4">
        <div>
          <p className="text-sm font-semibold">Default Payment</p>
          <p className="text-xs text-muted-foreground mt-0.5">Applied when creating tasks from this template. Can be overridden per task.</p>
        </div>

        <div className="space-y-1.5">
          <Label>Pay Type</Label>
          <Select
            value={form.defaultPayment.unit}
            onValueChange={(v) => setForm({ ...form, defaultPayment: { ...form.defaultPayment, unit: v as TaskDefaultPayment['unit'] } })}
            disabled={isReadOnly}
          >
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              {PAY_UNITS.map((p) => <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        {form.defaultPayment.unit !== 'no_pay' && (
          <div className="space-y-1.5">
            <Label>Amount ($)</Label>
            <Input
              type="number"
              min={0}
              step={0.01}
              value={form.defaultPayment.amount}
              onChange={(e) => setForm({ ...form, defaultPayment: { ...form.defaultPayment, amount: parseFloat(e.target.value) || 0 } })}
              placeholder="0.00"
              disabled={isReadOnly}
            />
          </div>
        )}

        {/* Summary card */}
        <div className="rounded-xl border bg-muted/30 p-4 space-y-3 mt-6">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Template Summary</p>
          <div className="space-y-1.5 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Name</span>
              <span className="font-medium">{form.name || '—'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Type</span>
              <span className="font-medium capitalize">{form.type || '—'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Status</span>
              <span className="font-medium capitalize">{form.status || '—'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Creation fields</span>
              <span className="font-medium">{form.creationFields.length}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Completion fields</span>
              <span className="font-medium">{form.completionFields.length}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Proof required</span>
              <span className="font-medium">
                {Object.entries(form.completion).filter(([,v]) => v).map(([k]) => k).join(', ') || 'None'}
              </span>
            </div>
          </div>
        </div>
      </div>
    </StepWizard>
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

// ─── Table Constants ─────────────────────────────────────────────────────────

const coreRowModel = getCoreRowModel();
const sortedRowModel = getSortedRowModel();
const paginationRowModel = getPaginationRowModel();

// ─── Main Page ────────────────────────────────────────────────────────────────

export function TaskTemplatesPage() {
  const { api } = useAuth();
  const { companyId } = useCompany();
  const cacheKey = `/api/resource-center/tasks?companyId=${companyId}`;

  const { data, loading, refetch } = useApiQuery<TaskTemplate[]>(api, cacheKey);
  
  const templates = useMemo<TaskTemplate[]>(() => {
    const raw: TaskTemplate[] = Array.isArray(data) ? data : (data as any)?.items ?? [];
    return raw.filter((t: any) => !t.isGlobal || !!t.sourceGlobalTemplateId);
  }, [data]);

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [form, setForm] = useState<TemplateForm>(EMPTY_FORM);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isReadOnly, setIsReadOnly] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<TaskTemplate | null>(null);

  // TanStack Table state
  const [sorting, setSorting] = useState<SortingState>([]);
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>({});

  const { mutate: save, loading: saving } = useApiMutation(
    api,
    editingId ? 'patch' : 'post',
    editingId
      ? `/api/resource-center/tasks/${editingId}?companyId=${companyId}`
      : `/api/resource-center/tasks?companyId=${companyId}`,
  );
  const { mutate: del, loading: deleting } = useApiMutation(
    api,
    'delete',
    deleteTarget ? `/api/resource-center/tasks/${deleteTarget.id}?companyId=${companyId}` : '',
  );

  const filtered = useMemo(() => templates.filter((t) => {
    const matchSearch = !search || t.name.toLowerCase().includes(search.toLowerCase());
    const matchType = typeFilter === 'all' || t.type === typeFilter;
    return matchSearch && matchType;
  }), [templates, search, typeFilter]);

  const stats = useMemo(() => ({
    total: templates.length,
    active: templates.filter((t) => t.status === 'active').length,
    totalTasks: templates.reduce((s, t) => s + (t.taskCount ?? 0), 0),
  }), [templates]);

  const openCreate = () => {
    setEditingId(null);
    setIsReadOnly(false);
    setForm(EMPTY_FORM);
    setSheetOpen(true);
  };

  const openEdit = (t: TaskTemplate) => {
    setEditingId(t.id);
    setIsReadOnly(!!t.isGlobal || !!t.sourceGlobalTemplateId);
    const rawFields = (t.customFields ?? []) as TaskCustomField[];
    
    // Split custom fields into creation vs completion based on phase
    const creationFields = rawFields.filter((f) => !f.phase || f.phase === 'creation');
    const completionFields = rawFields.filter((f) => f.phase === 'completion');

    setForm({
      name: t.name,
      type: t.type ?? 'general',
      status: t.status ?? 'active',
      details: t.details ?? '',
      creationFields,
      completionFields,
      completion: (t.completion as TaskCompletionRequirements) ?? { image: true },
      defaultPayment: (t.defaultPayment as TaskDefaultPayment) ?? { unit: 'no_pay', amount: 0 },
    });
    setSheetOpen(true);
  };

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
        details: form.details,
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
          Template
          <SortIcon direction={column.getIsSorted()} />
        </button>
      ),
      cell: ({ row }) => {
        const t = row.original;
        const isRecurring = Array.isArray(t.customFields) && t.customFields.some((f: any) => f && f.id === '__scheduling');
        return (
          <div className="flex items-center gap-3">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-indigo-50">
              <ClipboardList className="size-4 text-indigo-600" />
            </div>
            <div className="min-w-0">
              <p className="font-medium text-sm flex items-center gap-1.5">
                <span className="truncate">{t.name}</span>
                {isRecurring && (
                  <Badge variant="secondary" className="h-5 px-1.5 text-[9px] uppercase font-semibold">Recurring</Badge>
                )}
              </p>
              {t.details && (
                <p className="text-xs text-muted-foreground truncate max-w-64">{t.details}</p>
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
      cell: ({ row }) => <CompletionSummary completion={row.original.completion as TaskCompletionRequirements} />,
    },
    {
      id: 'counts',
      header: 'Tasks / Workers',
      cell: ({ row }) => (
        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          <span className="flex items-center gap-1">
            <CheckSquare className="size-3.5" />
            {row.original.taskCount ?? 0}
          </span>
          <span className="flex items-center gap-1">
            <Users className="size-3.5" />
            {row.original.userCount ?? 0}
          </span>
        </div>
      ),
    },
    {
      id: 'status',
      accessorFn: (t) => t.status,
      header: ({ column }) => (
        <button
          className="flex items-center text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
          onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')}
        >
          Status
          <SortIcon direction={column.getIsSorted()} />
        </button>
      ),
      cell: ({ row }) => <ResourceStatusBadge status={row.original.status} />,
    },
    {
      id: 'actions',
      header: '',
      cell: ({ row }) => {
        const t = row.original;
        const isGlobal = !!t.sourceGlobalTemplateId || !!t.isGlobal;
        return (
          <div className="flex items-center justify-end gap-1">
            {isGlobal && (
              <Badge variant="outline" className="text-[10px] text-blue-600 border-blue-200 mr-1">WF Global</Badge>
            )}
            <IconButton tooltip={isGlobal ? "View global template" : "Edit template"} onClick={() => openEdit(t)}>
              {isGlobal ? <ClipboardList className="size-4" /> : <Pencil className="size-4" />}
            </IconButton>
            <IconButton tooltip={isGlobal ? "Remove from library" : "Delete template"} className="text-destructive" onClick={() => setDeleteTarget(t)}>
              <Trash2 className="size-4" />
            </IconButton>
          </div>
        );
      },
    },
  ], []);

  const table = useReactTable({
    data: filtered,
    columns,
    state: {
      sorting,
      columnVisibility,
    },
    onSortingChange: setSorting,
    onColumnVisibilityChange: setColumnVisibility,
    getCoreRowModel: coreRowModel,
    getSortedRowModel: sortedRowModel,
    getPaginationRowModel: paginationRowModel,
    initialState: { pagination: { pageSize: 15 } },
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Task Templates"
        description="Reusable task blueprints. Create a template once, use it to spawn tasks repeatedly."
      />

      {/* Stats */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-lg border bg-card px-4 py-2.5">
        {[
          { label: 'Total Templates', value: stats.total, icon: <ClipboardList className="size-3.5 text-indigo-600" />, bg: 'bg-indigo-50' },
          { label: 'Active Templates', value: stats.active, icon: <CheckSquare className="size-3.5 text-emerald-600" />, bg: 'bg-emerald-50' },
          { label: 'Tasks Created', value: stats.totalTasks, icon: <Tag className="size-3.5 text-primary" />, bg: 'bg-primary/10' },
        ].map((s) => (
          <div key={s.label} className="flex items-center gap-2">
            <div className={`flex size-6 shrink-0 items-center justify-center rounded ${s.bg}`}>{s.icon}</div>
            <span className="text-xs text-muted-foreground">{s.label}</span>
            <span className="text-sm font-semibold tabular-nums">{s.value}</span>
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
            <DropdownMenuTrigger render={<Button variant="outline" size="sm" className="h-8 text-xs gap-1.5 bg-background" />}>
              <Filter className="size-3.5" />
              Columns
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
                            col.id === 'counts' ? 'Tasks / Workers' :
                              col.id === 'status' ? 'Status' :
                                col.id === 'actions' ? 'Actions' :
                                  col.id}
                    </DropdownMenuCheckboxItem>
                  ))}
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>

          <div className="flex items-center gap-2 ml-auto">
            <Button variant="outline" size="sm" onClick={() => setImportOpen(true)} className="h-8 gap-1.5">
              <DownloadCloud className="size-3.5" /> Import
            </Button>
            <Button size="sm" onClick={openCreate} className="h-8 gap-1.5">
              <Plus className="size-3.5" /> New Template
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
        isReadOnly={isReadOnly}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(v) => !v && setDeleteTarget(null)}
        title={deleteTarget?.sourceGlobalTemplateId ? "Remove Global Template" : "Delete Task Template"}
        description={deleteTarget?.sourceGlobalTemplateId 
          ? `Remove "${deleteTarget?.name}" from your library? This will not delete the global template from the platform, just from your company's list.`
          : `Delete "${deleteTarget?.name}"? All task instances created from this template will also be deleted. This cannot be undone.`
        }
        confirmLabel={deleteTarget?.sourceGlobalTemplateId ? "Remove" : "Delete"}
        destructive
        loading={deleting}
        onConfirm={handleDelete}
      />

      <ImportGlobalTemplatesModal
        open={importOpen}
        onOpenChange={setImportOpen}
        companyId={companyId}
        onImported={() => {
          invalidateCache(cacheKey);
          refetch();
          setImportOpen(false);
        }}
        existingTemplates={templates}
      />
    </div>
  );
}

// ─── Import Global Templates Modal ─────────────────────────────────────────────

function ImportGlobalTemplatesModal({
  open, onOpenChange, companyId, onImported, existingTemplates,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  companyId: string;
  onImported: () => void;
  existingTemplates: TaskTemplate[];
}) {
  const { api } = useAuth();
  const { data: globalTemplates, loading } = useApiQuery<TaskTemplate[]>(
    api,
    open ? `/api/resource-center/tasks/global-templates` : null
  );

  const { mutate: importTemplate, loading: importing } = useApiMutation(
    api,
    'post',
    `/api/resource-center/fork/task-template`
  );

  const templates = Array.isArray(globalTemplates) ? globalTemplates : [];
  
  // Filter out global templates that the user has already imported
  // (We check if a local template exists with the same source global ID)
  const availableTemplates = templates.filter(gt => 
    !existingTemplates.some(lt => lt.sourceGlobalTemplateId === gt.id)
  );

  const handleImport = async (templateId: string) => {
    await importTemplate(
      { companyId, sourceGlobalId: templateId },
      {
        successMessage: 'Template imported to library',
        onSuccess: onImported,
      }
    );
  };

  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Import Platform Templates"
      description="Select ready-to-use templates provided by the Whitefleet platform to add to your library."
      onSave={() => onOpenChange(false)}
      saving={false}
      hideSave
    >
      <div className="space-y-4">
        {loading ? (
          <div className="py-12 flex flex-col items-center gap-3">
            <Cloud className="size-8 text-primary/40 animate-pulse" />
            <p className="text-sm text-muted-foreground">Loading platform templates...</p>
          </div>
        ) : availableTemplates.length === 0 ? (
          <EmptyState
            icon={<CheckCircle2 className="size-6 text-emerald-500" />}
            title="All caught up!"
            description="You have imported all available global templates. Check back later for new additions."
          />
        ) : (
          <div className="grid gap-3">
            {availableTemplates.map((t) => (
              <div key={t.id} className="group relative rounded-xl border bg-card hover:border-primary/30 hover:shadow-sm transition-all overflow-hidden flex flex-col sm:flex-row sm:items-center p-4 gap-4">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-indigo-50 border border-indigo-100/50">
                  <ClipboardList className="size-5 text-indigo-600" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-sm flex items-center gap-2">
                    <span className="truncate">{t.name}</span>
                    <TypeBadge type={t.type} />
                  </p>
                  <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{t.details || 'No description provided'}</p>
                </div>
                <div className="shrink-0 pt-2 sm:pt-0 border-t sm:border-0 border-muted/30">
                  <Button
                    size="sm"
                    variant="outline"
                    className="w-full sm:w-auto h-8 gap-1.5 hover:bg-primary hover:text-primary-foreground hover:border-primary"
                    disabled={importing}
                    onClick={() => handleImport(t.id)}
                  >
                    <DownloadCloud className="size-3.5" />
                    Import
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </FormSheet>
  );
}
