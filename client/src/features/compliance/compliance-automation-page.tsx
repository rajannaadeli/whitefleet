import { useState } from 'react';
import { Zap, Plus, Pencil, Trash2, Search, ArrowUp, ArrowDown, ListChecks } from 'lucide-react';
import { format } from 'date-fns';
import { PageHeader } from '@/components/shared/page-header';
import { EmptyState } from '@/components/shared/empty-state';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { FormSheet } from '@/components/shared/form-sheet';
import { useApiQuery, useApiMutation } from '@/hooks/use-api';
import { useAuth } from '@/hooks/use-auth';
import { useCompany } from '@/hooks/use-company';
import { useDebounce } from '@/hooks/use-debounce';
import { invalidateCache } from '@/lib/api-cache';
import { DataTable } from '@/components/shared/data-table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import type { ComplianceFlow } from '@/types';

function LifecycleBadge({ status }: { status?: string | null }) {
  if (status === 'production') return <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200 text-xs" variant="outline">Production</Badge>;
  if (status === 'paused') return <Badge className="bg-amber-50 text-amber-700 border-amber-200 text-xs" variant="outline">Paused</Badge>;
  return <Badge className="text-xs" variant="secondary">Draft</Badge>;
}

interface FormVals {
  name: string;
  workflowKey: string;
  details: string;
  execution: 'sequential' | 'parallel';
  durationDays: number;
  lifecycleStatus: 'draft' | 'production' | 'paused';
}

interface FlowStep {
  id: string;
  name: string;
  type: 'document' | 'training' | 'information' | 'custom';
}

const EMPTY: FormVals = {
  name: '',
  workflowKey: '',
  details: '',
  execution: 'sequential',
  durationDays: 14,
  lifecycleStatus: 'draft',
};

const STEP_TYPE_LABELS: Record<string, string> = {
  document: 'Document',
  training: 'Training',
  information: 'Information',
  custom: 'Custom',
};

export function ComplianceAutomationPage() {
  const { api } = useAuth();
  const { companyId } = useCompany();
  const [search, setSearch] = useState('');
  const q = useDebounce(search, 300);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<ComplianceFlow | null>(null);
  const [formVals, setFormVals] = useState<FormVals>(EMPTY);
  const [steps, setSteps] = useState<FlowStep[]>([]);
  const [newStep, setNewStep] = useState({ name: '', type: 'document' as FlowStep['type'] });
  const [deleteTarget, setDeleteTarget] = useState<ComplianceFlow | null>(null);

  const cacheKey = `/api/compliance-automation?companyId=${companyId}`;
  const { data, loading, refetch } = useApiQuery<ComplianceFlow[]>(api, cacheKey);
  const flows: ComplianceFlow[] = Array.isArray(data) ? data : [];
  const filtered = flows.filter((f) => !q || f.name?.toLowerCase().includes(q.toLowerCase()) || f.workflowKey?.toLowerCase().includes(q.toLowerCase()));

  const { mutate: save, loading: saving } = useApiMutation<ComplianceFlow>(
    api,
    editing ? 'put' : 'post',
    editing ? `/api/compliance-automation/${editing.id}` : '/api/compliance-automation',
  );
  const { mutate: del, loading: deleting } = useApiMutation<unknown>(
    api, 'delete', deleteTarget ? `/api/compliance-automation/${deleteTarget.id}` : '/api/compliance-automation',
  );

  function openCreate() { setEditing(null); setFormVals(EMPTY); setSteps([]); setSheetOpen(true); }
  function openEdit(flow: ComplianceFlow) {
    setEditing(flow);
    setFormVals({
      name: flow.name ?? '',
      workflowKey: flow.workflowKey ?? '',
      details: flow.details ?? '',
      execution: (flow.execution as FormVals['execution']) ?? 'sequential',
      durationDays: flow.durationDays ?? 14,
      lifecycleStatus: (flow.lifecycleStatus as FormVals['lifecycleStatus']) ?? 'draft',
    });
    // Load existing steps from flow (stored as JSON array)
    const existing = Array.isArray(flow.steps)
      ? (flow.steps as any[]).map((s: any, i: number) => ({
          id: s.id ?? String(i),
          name: s.name ?? `Step ${i + 1}`,
          type: (s.type ?? 'custom') as FlowStep['type'],
        }))
      : [];
    setSteps(existing);
    setSheetOpen(true);
  }

  function set(v: Partial<FormVals>) { setFormVals((p) => ({ ...p, ...v })); }

  async function handleSave() {
    if (!formVals.name.trim()) { toast.error('Name is required'); return; }
    const body: Record<string, unknown> = {
      name: formVals.name,
      workflowKey: formVals.workflowKey || formVals.name.toLowerCase().replace(/\s+/g, '-'),
      details: formVals.details,
      execution: formVals.execution,
      durationDays: formVals.durationDays,
      lifecycleStatus: formVals.lifecycleStatus,
      steps: steps.map((s, i) => ({ id: s.id, name: s.name, type: s.type, order: i })),
      companyId,
    };
    if (editing) body.id = editing.id;
    await save(body as any, {
      successMessage: editing ? 'Flow updated' : 'Flow created',
      onSuccess: () => { invalidateCache(cacheKey); refetch(); setSheetOpen(false); },
    });
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    await del(undefined, {
      successMessage: 'Flow deleted',
      onSuccess: () => { invalidateCache(cacheKey); refetch(); setDeleteTarget(null); },
    });
  }

  const columns = [
    {
      key: 'name', header: 'Flow',
      cell: (f: ComplianceFlow) => (
        <div>
          <p className="font-medium">{f.name}</p>
          <p className="text-xs text-muted-foreground font-mono">{f.workflowKey}</p>
        </div>
      ),
    },
    {
      key: 'status', header: 'Status',
      cell: (f: ComplianceFlow) => <LifecycleBadge status={f.lifecycleStatus} />,
    },
    {
      key: 'meta', header: 'Details',
      cell: (f: ComplianceFlow) => (
        <div className="text-xs text-muted-foreground space-y-0.5">
          <p className="capitalize">{f.execution}</p>
          <p>{f.durationDays}d duration</p>
          <p>{Array.isArray(f.steps) ? f.steps.length : 0} steps</p>
        </div>
      ),
    },
    {
      key: 'updated', header: 'Updated',
      cell: (f: ComplianceFlow) => (
        <p className="text-xs text-muted-foreground">
          {f.updatedAt ? format(new Date(f.updatedAt), 'd MMM yyyy') : '—'}
        </p>
      ),
    },
    {
      key: 'actions', header: '',
      cell: (f: ComplianceFlow) => (
        <div className="flex justify-end gap-1">
          <Button variant="ghost" size="icon" className="size-8" onClick={() => openEdit(f)}><Pencil className="size-3.5" /></Button>
          <Button variant="ghost" size="icon" className="size-8 text-destructive hover:text-destructive" onClick={() => setDeleteTarget(f)}><Trash2 className="size-3.5" /></Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Compliance Automation"
        description="Automated workflows for document collection and compliance tracking"
        action={
          <Button size="sm" onClick={openCreate}>
            <Plus className="mr-1.5 size-4" />Create Flow
          </Button>
        }
      />

      <div className="relative">
        <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input className="pl-9" placeholder="Search flows…" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      <DataTable
        data={filtered}
        columns={columns}
        rowKey={(f) => f.id}
        loading={loading}
        emptyState={
          <EmptyState
            icon={<Zap className="size-6" />}
            title="No automation flows"
            description="Create compliance flows to automate document collection from workers."
            action={{ label: 'Create Flow', onClick: openCreate }}
          />
        }
      />

      <FormSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        title={editing ? 'Edit Flow' : 'Create Compliance Flow'}
        description={editing ? 'Update this automation flow' : 'Define an automated compliance workflow'}
        onSave={handleSave}
        saving={saving}
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label>Name <span className="text-destructive">*</span></Label>
            <Input value={formVals.name} onChange={(e) => set({ name: e.target.value })} placeholder="e.g. New Hire Onboarding" />
          </div>
          <div className="space-y-1.5">
            <Label>Workflow Key</Label>
            <Input value={formVals.workflowKey} onChange={(e) => set({ workflowKey: e.target.value })} placeholder="auto-generated if empty" className="font-mono text-sm" />
            <p className="text-xs text-muted-foreground">Unique identifier for this flow (snake_case)</p>
          </div>
          <div className="space-y-1.5">
            <Label>Description</Label>
            <Textarea value={formVals.details} onChange={(e) => set({ details: e.target.value })} rows={2} placeholder="What does this flow automate?" />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label>Execution</Label>
              <Select value={formVals.execution} onValueChange={(v) => set({ execution: v as FormVals['execution'] })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="sequential">Sequential</SelectItem>
                  <SelectItem value="parallel">Parallel</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Duration (days)</Label>
              <Input type="number" min={1} max={3650} value={formVals.durationDays} onChange={(e) => set({ durationDays: Number(e.target.value) || 14 })} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Lifecycle Status</Label>
            <Select value={formVals.lifecycleStatus} onValueChange={(v) => set({ lifecycleStatus: v as FormVals['lifecycleStatus'] })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="draft">Draft</SelectItem>
                <SelectItem value="production">Production</SelectItem>
                <SelectItem value="paused">Paused</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* ── Step Management ── */}
          <div className="space-y-3 pt-2 border-t">
            <div className="flex items-center gap-2">
              <ListChecks className="size-4 text-primary" />
              <Label className="text-sm font-semibold">Steps ({steps.length})</Label>
            </div>

            {steps.length > 0 && (
              <div className="space-y-1.5">
                {steps.map((step, idx) => (
                  <div key={step.id} className="flex items-center gap-2 rounded-lg border bg-muted/30 p-2">
                    <span className="text-xs font-mono text-muted-foreground w-5 text-center">{idx + 1}</span>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{step.name}</p>
                      <Badge variant="outline" className="text-[10px] mt-0.5">{STEP_TYPE_LABELS[step.type]}</Badge>
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => setSteps((s) => { const a = [...s]; [a[idx - 1], a[idx]] = [a[idx], a[idx - 1]]; return a; })}
                        className="p-1 rounded hover:bg-muted disabled:opacity-30"
                      ><ArrowUp className="size-3.5" /></button>
                      <button
                        type="button"
                        disabled={idx === steps.length - 1}
                        onClick={() => setSteps((s) => { const a = [...s]; [a[idx], a[idx + 1]] = [a[idx + 1], a[idx]]; return a; })}
                        className="p-1 rounded hover:bg-muted disabled:opacity-30"
                      ><ArrowDown className="size-3.5" /></button>
                      <button
                        type="button"
                        onClick={() => setSteps((s) => s.filter((_, i) => i !== idx))}
                        className="p-1 rounded hover:bg-red-50 text-destructive"
                      ><Trash2 className="size-3.5" /></button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Add step row */}
            <div className="flex items-center gap-2">
              <Input
                value={newStep.name}
                onChange={(e) => setNewStep((s) => ({ ...s, name: e.target.value }))}
                placeholder="Step name…"
                className="flex-1 h-8 text-sm"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    if (!newStep.name.trim()) return;
                    setSteps((s) => [...s, { id: crypto.randomUUID(), name: newStep.name.trim(), type: newStep.type }]);
                    setNewStep((s) => ({ ...s, name: '' }));
                  }
                }}
              />
              <Select value={newStep.type} onValueChange={(v) => setNewStep((s) => ({ ...s, type: v as FlowStep['type'] }))}>
                <SelectTrigger className="w-32 h-8 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="document">Document</SelectItem>
                  <SelectItem value="training">Training</SelectItem>
                  <SelectItem value="information">Information</SelectItem>
                  <SelectItem value="custom">Custom</SelectItem>
                </SelectContent>
              </Select>
              <Button
                type="button" size="sm" variant="outline" className="h-8 text-xs shrink-0"
                onClick={() => {
                  if (!newStep.name.trim()) return;
                  setSteps((s) => [...s, { id: crypto.randomUUID(), name: newStep.name.trim(), type: newStep.type }]);
                  setNewStep((s) => ({ ...s, name: '' }));
                }}
              ><Plus className="size-3.5" /></Button>
            </div>
            <p className="text-xs text-muted-foreground">Press Enter or + to add a step. Drag arrows to reorder.</p>
          </div>
        </div>
      </FormSheet>

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(v) => !v && setDeleteTarget(null)}
        title="Delete compliance flow"
        description={`Are you sure you want to delete "${deleteTarget?.name}"? This cannot be undone.`}
        confirmLabel="Delete"
        destructive
        loading={deleting}
        onConfirm={handleDelete}
      />
    </div>
  );
}
