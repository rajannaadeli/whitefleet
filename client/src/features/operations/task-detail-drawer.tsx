import { useState, useEffect } from 'react';
import {
  X, Pencil, CheckCircle2, XCircle, Clock, Flag,
  CalendarDays, DollarSign, Loader2, Save, RotateCcw, ChevronRight,
  Camera, Pen, Hash, MapPin, AlignLeft, CheckSquare, ShieldCheck,
} from 'lucide-react';
import { format } from 'date-fns';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/use-auth';
import { useCompany } from '@/hooks/use-company';
import { invalidateCache } from '@/lib/api-cache';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { EmployeeSelect } from '@/components/shared/employee-select';
import { TaskCompletionForm } from './task-completion-modal';
import type { TaskInstance, TaskCompletionData } from '@/types';

// ─── Helpers ──────────────────────────────────────────────────────────────────
const PRIORITY_CONFIG: Record<string, { label: string; cls: string }> = {
  urgent: { label: 'Urgent', cls: 'bg-red-100 text-red-700 border-red-200' },
  high: { label: 'High', cls: 'bg-orange-100 text-orange-700 border-orange-200' },
  medium: { label: 'Medium', cls: 'bg-amber-100 text-amber-700 border-amber-200' },
  low: { label: 'Low', cls: 'bg-green-100 text-green-700 border-green-200' },
};
const STATUS_CONFIG: Record<string, { label: string; cls: string }> = {
  pending: { label: 'Pending', cls: 'bg-slate-100 text-slate-600' },
  assigned: { label: 'Assigned', cls: 'bg-blue-100 text-blue-700' },
  in_progress: { label: 'In Progress', cls: 'bg-indigo-100 text-indigo-700' },
  completed: { label: 'Completed', cls: 'bg-amber-100 text-amber-700' },
  verified: { label: 'Verified', cls: 'bg-emerald-100 text-emerald-700' },
  rejected: { label: 'Rejected', cls: 'bg-red-100 text-red-700' },
  cancelled: { label: 'Cancelled', cls: 'bg-gray-100 text-gray-500' },
};
function StatusBadge({ status }: { status: string }) {
  const cfg = STATUS_CONFIG[status] ?? { label: status, cls: 'bg-gray-100 text-gray-600' };
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${cfg.cls}`}>{cfg.label}</span>;
}
function InfoRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3 py-2.5 border-b last:border-0 pl-3">
      <span className="text-xs text-muted-foreground w-24 shrink-0 pt-0.5">{label}</span>
      <div className="flex-1 text-sm">{children}</div>
    </div>
  );
}

// ─── Proof Viewer ─────────────────────────────────────────────────────────────
const PROOF_ICON: Record<string, React.ReactNode> = {
  image: <Camera className="size-4" />,
  signature: <Pen className="size-4" />,
  number: <Hash className="size-4" />,
  location: <MapPin className="size-4" />,
  description: <AlignLeft className="size-4" />,
  checklist: <CheckSquare className="size-4" />,
};
const PROOF_LABEL: Record<string, string> = {
  image: 'Photo Proof', signature: 'Signature', number: 'Number Entry',
  location: 'GPS Location', description: 'Description', checklist: 'Checklist',
};

function CompletionProofViewer({ data, customFields }: {
  data: TaskCompletionData;
  customFields?: any[];
}) {
  const enabledProofs = ['image', 'signature', 'number', 'location', 'description', 'checklist'].filter((pt) => {
    if (pt === 'image') return !!data.imageUrl;
    if (pt === 'signature') return !!data.signatureUrl;
    if (pt === 'number') return data.numberValue != null;
    if (pt === 'location') return !!data.location;
    if (pt === 'description') return !!data.description;
    if (pt === 'checklist') return data.checklist && Object.keys(data.checklist).length > 0;
    return false;
  });

  return (
    <div className="rounded-xl border bg-card divide-y overflow-hidden">
      {/* Header */}
      <div className="px-3 py-2 bg-emerald-50/60 border-b flex items-center justify-between">
        <span className="flex items-center gap-2 text-xs font-semibold text-emerald-700 uppercase tracking-wider">
          <ShieldCheck className="size-3.5" /> Completion Evidence
        </span>
        {data.completedAt && (
          <span className="text-[10px] text-muted-foreground">
            {format(new Date(data.completedAt), 'd MMM yyyy, h:mm a')}
          </span>
        )}
      </div>

      {/* Proof items */}
      {enabledProofs.map((pt) => (
        <div key={pt} className="px-3 py-3">
          <div className="flex items-center gap-2 mb-2">
            <span className="flex size-6 items-center justify-center rounded-md bg-emerald-50 text-emerald-600 shrink-0">{PROOF_ICON[pt]}</span>
            <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">{PROOF_LABEL[pt]}</span>
          </div>

          {pt === 'image' && data.imageUrl && (
            <a href={data.imageUrl} target="_blank" rel="noreferrer">
              <img src={data.imageUrl} alt="Photo proof" className="rounded-lg w-full max-h-48 object-cover border hover:opacity-90 transition-opacity" />
            </a>
          )}
          {pt === 'signature' && data.signatureUrl && (
            <div className="rounded-lg border bg-white overflow-hidden">
              <img src={data.signatureUrl} alt="Signature" className="w-full h-24 object-contain" />
            </div>
          )}
          {pt === 'number' && (
            <p className="text-2xl font-bold tabular-nums text-foreground">{data.numberValue}</p>
          )}
          {pt === 'location' && data.location && (
            <div className="space-y-1">
              <p className="text-xs font-mono text-muted-foreground">
                {data.location.lat.toFixed(6)}, {data.location.lng.toFixed(6)}
                {data.location.accuracy ? ` (±${Math.round(data.location.accuracy)}m)` : ''}
              </p>
              <a href={`https://maps.google.com/?q=${data.location.lat},${data.location.lng}`}
                target="_blank" rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs text-blue-600 underline">
                <MapPin className="size-3" />View on Google Maps
              </a>
            </div>
          )}
          {pt === 'description' && (
            <p className="text-sm leading-relaxed whitespace-pre-wrap">{data.description}</p>
          )}
          {pt === 'checklist' && data.checklist && (
            <div className="space-y-1.5">
              {Object.entries(data.checklist).map(([item, checked]) => (
                <div key={item} className="flex items-center gap-2 text-sm">
                  <span className={`size-4 rounded flex items-center justify-center shrink-0 ${checked ? 'bg-emerald-500 text-white' : 'border border-muted-foreground/40'}`}>
                    {checked && <CheckCircle2 className="size-3" />}
                  </span>
                  <span className={checked ? 'line-through text-muted-foreground' : ''}>{item}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      ))}

      {/* Custom completion fields */}
      {data.completionFields && Object.keys(data.completionFields).length > 0 && (
        <div className="px-3 py-3 space-y-2">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Completion Fields</p>
          {Object.entries(data.completionFields).map(([k, v]) => {
            const def = customFields?.find((f: any) => f.id === k);
            return (
              <div key={k} className="flex justify-between items-start gap-4">
                <span className="text-xs text-muted-foreground">{def?.name || k}</span>
                <span className="text-xs font-medium text-right">{String(v || '—')}</span>
              </div>
            );
          })}
        </div>
      )}

      {/* Admin note */}
      {data.adminNote && (
        <InfoRow label="Note">{data.adminNote}</InfoRow>
      )}
    </div>
  );
}

// ─── Main Drawer ──────────────────────────────────────────────────────────────
export function TaskDetailDrawer({ task, cacheKey, onClose, onRefetch }: {
  task: TaskInstance | null; cacheKey: string; onClose: () => void; onRefetch: () => void;
}) {
  const { api } = useAuth();
  const { companyId } = useCompany();

  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showCompletionModal, setShowCompletionModal] = useState(false);
  const [submittingCompletion, setSubmittingCompletion] = useState(false);
  const [transitioning, setTransitioning] = useState<string | null>(null);
  const [form, setForm] = useState({ title: '', priority: 'medium', assigneeId: '', dueDate: '', dueTime: '', paymentUnit: '', paymentAmount: '', notes: '' });

  useEffect(() => {
    if (!task || editing) return;
    const pay = task.payment as Record<string, unknown> | undefined;
    const sched = task.scheduling as Record<string, unknown> | undefined;
    setForm({
      title: task.name ?? '',
      priority: task.priority ?? 'medium',
      assigneeId: task.assignees[0]?.id ?? '',
      dueDate: task.dueDate ? task.dueDate.substring(0, 10) : (sched?.startDate ? String(sched.startDate) : ''),
      dueTime: sched?.time ? String(sched.time) : '',
      paymentUnit: pay?.unit ? String(pay.unit) : '',
      paymentAmount: pay?.amount != null ? String(pay.amount) : '',
      notes: '',
    });
  }, [task, editing]);

  if (!task) return null;

  const up = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));
  const assignee = task.assignees[0];
  const pay = task.payment as Record<string, unknown> | undefined;
  const priCfg = PRIORITY_CONFIG[(task.priority ?? 'medium').toLowerCase()] ?? PRIORITY_CONFIG.medium;
  const reqs = (task.completionRequirements ?? {}) as Record<string, boolean>;
  const hasRequirements = Object.values(reqs).some(Boolean);
  const hasCompletionFields = (task.templateCustomFields ?? []).some((f: any) => f.phase === 'completion');
  const requiresProof = hasRequirements || hasCompletionFields;

  const handleSave = async () => {
    if (!form.title.trim()) { toast.error('Title is required'); return; }
    setSaving(true);
    const scheduling: Record<string, string> = {};
    if (form.dueDate) scheduling.startDate = form.dueDate;
    if (form.dueTime) scheduling.time = form.dueTime;
    const payload: Record<string, unknown> = { title: form.title.trim(), priority: form.priority };
    if (Object.keys(scheduling).length) payload.scheduling = scheduling;
    if (form.assigneeId && form.assigneeId !== (assignee?.id ?? '')) payload.assigneeId = form.assigneeId;
    if (form.paymentUnit && form.paymentUnit !== 'no_pay') payload.payment = { unit: form.paymentUnit, amount: parseFloat(form.paymentAmount) || 0 };
    const r = await api.patch(`/api/resource-center/tasks/instances/${task.id}?companyId=${companyId}`, payload);
    setSaving(false);
    if (r.ok) { toast.success('Task updated'); invalidateCache(cacheKey); onRefetch(); setEditing(false); }
    else toast.error((r as any).error ?? 'Failed to update');
  };

  const doTransition = async (nextStatus: string, label: string, completionData?: TaskCompletionData) => {
    setTransitioning(nextStatus);
    const payload: Record<string, unknown> = { status: nextStatus };
    if (completionData) payload.completionData = completionData;
    const r = await api.patch(`/api/resource-center/tasks/instances/${task.id}?companyId=${companyId}`, payload);
    setTransitioning(null);
    if (r.ok) { toast.success(`Task ${label}`); invalidateCache(cacheKey); onRefetch(); }
    else toast.error((r as any).error ?? 'Failed');
  };

  const handleCompleteWithProof = async (data: TaskCompletionData) => {
    setSubmittingCompletion(true);
    await doTransition('completed', 'marked complete', data);
    setSubmittingCompletion(false);
    setShowCompletionModal(false);
  };

  const handleMarkComplete = () => {
    if (requiresProof) { setShowCompletionModal(true); }
    else { doTransition('completed', 'marked complete'); }
  };

  const isTransitioning = (s: string) => transitioning === s;

  return (
    <>
      {/* Backdrop */}
      <div className="fixed inset-0 h-full w-full z-40 bg-black/30 backdrop-blur-[1px]" onClick={onClose} />

      {/* Drawer */}
      <div className="fixed inset-y-0 right-0 z-50 flex w-full max-w-lg flex-col bg-background shadow-2xl border-l animate-in slide-in-from-right duration-200">
        
        {showCompletionModal ? (
          <TaskCompletionForm
            task={task}
            onCancel={() => setShowCompletionModal(false)}
            onSubmit={handleCompleteWithProof}
            submitting={submittingCompletion}
          />
        ) : (
          <>
            {/* Header */}
            <div className="flex items-center gap-3 border-b px-5 py-4 shrink-0">
              <div className="flex-1 min-w-0">
                {editing ? (
                  <Input value={form.title} onChange={(e) => up({ title: e.target.value })}
                    className="text-base font-semibold h-8 px-2 border-0 border-b rounded-none focus-visible:ring-0 focus-visible:border-primary" autoFocus />
                ) : <h2 className="text-base font-semibold truncate">{task.name || 'Untitled'}</h2>}
                <p className="text-xs text-muted-foreground mt-0.5">{task.templateName}</p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {!editing ? (
                  <Button variant="outline" size="sm" className="h-8 gap-1.5" onClick={() => setEditing(true)}><Pencil className="size-3.5" /> Edit</Button>
                ) : (
                  <>
                    <Button variant="ghost" size="sm" className="h-8" onClick={() => setEditing(false)}>Cancel</Button>
                    <Button size="sm" className="h-8 gap-1.5" onClick={handleSave} disabled={saving}>
                      {saving ? <Loader2 className="size-3.5 animate-spin" /> : <Save className="size-3.5" />} Save
                    </Button>
                  </>
                )}
                <Button variant="ghost" size="icon" className="h-8 w-8" onClick={onClose}><X className="size-4" /></Button>
              </div>
            </div>

            {/* Status bar */}
            <div className="flex items-center gap-3 px-5 py-3 border-b bg-muted/30 shrink-0">
              <StatusBadge status={task.status} />
              <span className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-xs font-medium ${priCfg.cls}`}>
                <Flag className="size-3" />{priCfg.label}
              </span>
              {task.dueDate && (
                <span className="flex items-center gap-1 text-xs text-muted-foreground ml-auto">
                  <Clock className="size-3.5" />Due {format(new Date(task.dueDate), 'd MMM yyyy')}
                </span>
              )}
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
              {/* Info */}
              <div className="rounded-xl border bg-card divide-y">
                <InfoRow label="Status"><StatusBadge status={task.status} /></InfoRow>
                <InfoRow label="Assigned to">
                  {editing ? (
                    <EmployeeSelect value={form.assigneeId} onChange={(v) => up({ assigneeId: v || '' })} placeholder="Select worker…" />
                  ) : assignee ? (
                    <div className="flex items-center gap-2">
                      <Avatar className="size-6"><AvatarImage src={assignee.profilePhoto ?? undefined} /><AvatarFallback className="text-[9px] bg-primary/10 text-primary">{assignee.name.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase()}</AvatarFallback></Avatar>
                      <span>{assignee.name}</span>
                    </div>
                  ) : <span className="text-muted-foreground">Unassigned</span>}
                </InfoRow>
                <InfoRow label="Priority">
                  {editing ? (
                    <Select value={form.priority || undefined} onValueChange={(v) => up({ priority: v ?? 'medium' })}>
                      <SelectTrigger className="h-8 text-sm"><SelectValue /></SelectTrigger>
                      <SelectContent><SelectItem value="urgent">🔴 Urgent</SelectItem><SelectItem value="high">🟠 High</SelectItem><SelectItem value="medium">🟡 Medium</SelectItem><SelectItem value="low">🟢 Low</SelectItem></SelectContent>
                    </Select>
                  ) : <span className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-xs font-medium ${priCfg.cls}`}><Flag className="size-3" />{priCfg.label}</span>}
                </InfoRow>
                <InfoRow label="Due date">
                  {editing ? (
                    <div className="flex gap-2">
                      <Input type="date" value={form.dueDate} onChange={(e) => up({ dueDate: e.target.value })} className="h-8 text-sm" />
                      <Input type="time" value={form.dueTime} onChange={(e) => up({ dueTime: e.target.value })} className="h-8 text-sm w-28" />
                    </div>
                  ) : task.dueDate ? (
                    <span className="flex items-center gap-1.5 text-sm"><CalendarDays className="size-3.5 text-muted-foreground" />{format(new Date(task.dueDate), 'd MMMM yyyy, h:mm a')}</span>
                  ) : <span className="text-muted-foreground text-sm">Not set</span>}
                </InfoRow>
                <InfoRow label="Payment">
                  {editing ? (
                    <div className="flex gap-2">
                      <Select value={form.paymentUnit || undefined} onValueChange={(v) => up({ paymentUnit: v ?? '' })}>
                        <SelectTrigger className="h-8 text-sm"><SelectValue placeholder="Type…" /></SelectTrigger>
                        <SelectContent><SelectItem value="no_pay">No Payment</SelectItem><SelectItem value="per_unit">Per Unit</SelectItem><SelectItem value="per_hour">Per Hour</SelectItem><SelectItem value="fixed">Fixed</SelectItem></SelectContent>
                      </Select>
                      {form.paymentUnit && form.paymentUnit !== 'no_pay' && (
                        <Input type="number" min={0} step={0.01} placeholder="$0.00" value={form.paymentAmount} onChange={(e) => up({ paymentAmount: e.target.value })} className="h-8 text-sm w-24" />
                      )}
                    </div>
                  ) : pay?.unit && pay.unit !== 'no_pay' ? (
                    <span className="flex items-center gap-1.5 text-sm"><DollarSign className="size-3.5 text-muted-foreground" />${Number(pay.amount ?? 0)} {String(pay.unit).replace('_', ' ')}</span>
                  ) : <span className="text-muted-foreground text-sm">No payment</span>}
                </InfoRow>
                {task.createdAt && <InfoRow label="Created"><span className="text-muted-foreground text-sm">{format(new Date(task.createdAt), 'd MMM yyyy')}</span></InfoRow>}
              </div>

              {/* Creation custom fields */}
              {task.data && Object.keys(task.data).length > 0 && (
                <div className="rounded-xl border bg-card divide-y">
                  <div className="px-3 py-2 bg-muted/30 border-b"><span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Creation Fields</span></div>
                  {Object.entries(task.data).map(([key, value]) => {
                    if (key === 'completionData') return null; // hide completionData from here
                    const def = (task as any).templateCustomFields?.find((f: any) => f.id === key);
                    return <InfoRow key={key} label={def?.name || key}><span className="text-sm">{String(value || '—')}</span></InfoRow>;
                  })}
                </div>
              )}

              {/* ── Completion Evidence Panel ── */}
              {(task.status === 'completed' || task.status === 'verified' || task.status === 'rejected') && task.completionData && (
                <CompletionProofViewer data={task.completionData} customFields={task.templateCustomFields} />
              )}

              {/* Assignment history */}
              {(task as any).assignmentLogs?.length > 0 && (
                <div>
                  <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">Assignment History</p>
                  <div className="space-y-1.5">
                    {((task as any).assignmentLogs as any[]).map((log: any) => (
                      <div key={log.id} className="rounded-lg border bg-card px-3 py-2 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-medium">{log.userName}</span>
                          <span className="text-muted-foreground">{log.startedAt ? format(new Date(log.startedAt), 'd MMM') : '—'}</span>
                        </div>
                        {log.notes && <p className="text-muted-foreground mt-0.5">{log.notes}</p>}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="border-t px-5 py-4 space-y-2 shrink-0">
              <div className="flex flex-wrap gap-2">
                {(task.status === 'pending' || task.status === 'assigned') && (
                  <Button className="flex-1 gap-1.5" onClick={() => doTransition('in_progress', 'started')} disabled={!!transitioning}>
                    {isTransitioning('in_progress') ? <Loader2 className="size-4 animate-spin" /> : <ChevronRight className="size-4" />}Start Task
                  </Button>
                )}
                {task.status === 'in_progress' && (
                  <Button className="flex-1 gap-1.5 bg-amber-600 hover:bg-amber-700 text-white" onClick={handleMarkComplete} disabled={!!transitioning}>
                    {isTransitioning('completed') ? <Loader2 className="size-4 animate-spin" /> : <CheckCircle2 className="size-4" />}
                    Mark Complete{requiresProof ? ' (with Proof)' : ''}
                  </Button>
                )}
                {task.status === 'completed' && (
                  <>
                    <Button className="flex-1 gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white" onClick={() => doTransition('verified', 'verified')} disabled={!!transitioning}>
                      {isTransitioning('verified') ? <Loader2 className="size-4 animate-spin" /> : <ShieldCheck className="size-4" />}Verify
                    </Button>
                    <Button variant="outline" className="flex-1 gap-1.5 text-destructive border-destructive/30" onClick={() => doTransition('rejected', 'rejected')} disabled={!!transitioning}>
                      {isTransitioning('rejected') ? <Loader2 className="size-4 animate-spin" /> : <XCircle className="size-4" />}Reject
                    </Button>
                  </>
                )}
                {task.status === 'rejected' && (
                  <Button variant="outline" className="flex-1 gap-1.5" onClick={() => doTransition('in_progress', 'sent back')} disabled={!!transitioning}>
                    {isTransitioning('in_progress') ? <Loader2 className="size-4 animate-spin" /> : <RotateCcw className="size-4" />}Retry
                  </Button>
                )}
                {!['verified', 'cancelled'].includes(task.status) && (
                  <Button variant="ghost" size="sm" className="text-muted-foreground text-xs" onClick={() => doTransition('cancelled', 'cancelled')} disabled={!!transitioning}>
                    Cancel task
                  </Button>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </>
  );
}
