import { useState } from 'react';
import { Calendar, Download, Pencil, Trash2, Users, LayoutTemplate, MapPin, ArrowUp, ArrowDown, X, Plus, UserPlus } from 'lucide-react';
import { toast } from 'sonner';

import { useAuth } from '@/hooks/use-auth';
import { useCompany } from '@/hooks/use-company';
import { useApiQuery, useApiMutation } from '@/hooks/use-api';
import { PageHeader } from '@/components/shared/page-header';
import { EmptyState } from '@/components/shared/empty-state';
import { DataTable } from '@/components/shared/data-table';
import { FormSheet } from '@/components/shared/form-sheet';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { IconButton } from '@/components/shared/icon-button';
import { ResourceStatusBadge } from '@/components/shared/resource-status-badge';
import { RosterWorkerAssignSheet } from '@/components/shared/roster-worker-assign-sheet';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { invalidateCache } from '@/lib/api-cache';
import { ScheduleViewTab } from './schedule-view-tab';
import { GeoFencePicker } from '@/components/shared/geo-fence-picker';
import { extractRosterGeo } from '@/lib/roster-geo';
import type { RosterTemplate } from '@/types';

// ─── Shift Colors ────────────────────────────────────────────────────────────

const SHIFT_COLORS: Record<string, { bg: string; text: string }> = {
  D: { bg: 'bg-emerald-100', text: 'text-emerald-800' },
  N: { bg: 'bg-blue-100', text: 'text-blue-800' },
  S: { bg: 'bg-amber-100', text: 'text-amber-800' },
  O: { bg: 'bg-slate-100', text: 'text-slate-600' },
  default: { bg: 'bg-primary/10', text: 'text-primary' },
};

function getShiftColor(type?: string | null) {
  const key = type?.toUpperCase().slice(0, 1) ?? 'default';
  return SHIFT_COLORS[key] ?? SHIFT_COLORS.default;
}

// ─── Forms ───────────────────────────────────────────────────────────────────

interface RosterFormState {
  name: string;
  code: string;
  details: string;
  status: 'start' | 'pause' | 'stop';
  location: string;
  locationType: 'none' | 'text' | 'geo';
  geoLat: number | null;
  geoLng: number | null;
  geoRadiusMeters: number;
  cycleStartDate: string;   // ISO date yyyy-MM-dd
  shiftTimes: {
    dayStart: string;
    dayEnd: string;
    nightStart: string;
    nightEnd: string;
    earlyOffset: number;
  };
  blocks: { name: string; days: number; pattern: string[] }[];
}

const EMPTY_FORM: RosterFormState = {
  name: '',
  code: '',
  details: '',
  status: 'start',
  location: '',
  locationType: 'geo',
  geoLat: null,
  geoLng: null,
  geoRadiusMeters: 200,
  cycleStartDate: new Date().toISOString().slice(0, 10),
  shiftTimes: {
    dayStart: '06:00',
    dayEnd: '18:00',
    nightStart: '18:00',
    nightEnd: '06:00',
    earlyOffset: 60,
  },
  blocks: [{ name: 'Week 1', days: 7, pattern: ['D', 'D', 'D', 'D', 'D', 'O', 'O'] }],
};

function rosterToForm(r: RosterTemplate): RosterFormState {
  // Resolve the geofence centre from either location_json or the legacy text column.
  const geo = extractRosterGeo(r);
  const geoLat = geo?.lat ?? null;
  const geoLng = geo?.lng ?? null;
  const geoRadiusMeters = geo?.radiusMeters ?? 200;
  return {
    name: r.name,
    code: r.code ?? '',
    details: r.details ?? '',
    status: (r.status === 'active' ? 'start' : r.status === 'inactive' ? 'stop' : 'start') as any,
    location: r.location ?? '',
    locationType: (r.locationType as any) ?? 'none',
    geoLat,
    geoLng,
    geoRadiusMeters,
    cycleStartDate: (r as any).cycleStartDate ?? new Date().toISOString().slice(0, 10),
    shiftTimes: {
      dayStart: r.shiftTimes?.dayStart ?? '06:00',
      dayEnd: r.shiftTimes?.dayEnd ?? '18:00',
      nightStart: r.shiftTimes?.nightStart ?? '18:00',
      nightEnd: r.shiftTimes?.nightEnd ?? '06:00',
      earlyOffset: r.shiftTimes?.earlyOffset ?? 60,
    },
    blocks: r.blocks?.length > 0 ? r.blocks.map(b => ({ name: b.name, days: b.days, pattern: b.pattern })) : EMPTY_FORM.blocks,
  };
}

// ─── Block Pattern Builder ───────────────────────────────────────────────────

function BlockPatternBuilder({ blocks, onChange }: { blocks: RosterFormState['blocks'], onChange: (b: RosterFormState['blocks']) => void }) {
  const cycleShift = (current: string) => {
    switch (current) {
      case 'D': return 'N';
      case 'N': return 'S';
      case 'S': return 'O';
      case 'O': return 'D';
      default: return 'D';
    }
  };

  const updateBlock = (index: number, partial: Partial<RosterFormState['blocks'][0]>) => {
    const next = [...blocks];
    next[index] = { ...next[index], ...partial };
    // Adjust pattern array if days changed
    if (partial.days !== undefined) {
      const p = next[index].pattern;
      if (partial.days > p.length) {
        next[index].pattern = [...p, ...Array(partial.days - p.length).fill('O')];
      } else if (partial.days < p.length) {
        next[index].pattern = p.slice(0, partial.days);
      }
    }
    onChange(next);
  };

  const removeBlock = (index: number) => {
    onChange(blocks.filter((_, i) => i !== index));
  };

  const moveBlock = (index: number, dir: 1 | -1) => {
    if (index + dir < 0 || index + dir >= blocks.length) return;
    const next = [...blocks];
    [next[index], next[index + dir]] = [next[index + dir], next[index]];
    onChange(next);
  };

  const addBlock = () => {
    onChange([...blocks, { name: `Week ${blocks.length + 1}`, days: 7, pattern: Array(7).fill('O') }]);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <Label>Roster Blocks</Label>
        <Button type="button" variant="outline" size="sm" onClick={addBlock} className="h-7 text-xs">
          <Plus className="size-3 mr-1" /> Add Block
        </Button>
      </div>
      
      <div className="space-y-4">
        {blocks.map((block, bIdx) => (
          <div key={bIdx} className="rounded-md border bg-muted/20 p-3 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <Input
                value={block.name}
                onChange={(e) => updateBlock(bIdx, { name: e.target.value })}
                className="h-8 text-sm font-medium w-48"
                placeholder="Block Name"
              />
              <div className="flex items-center gap-1">
                <div className="flex items-center border rounded-md h-8 mr-2 overflow-hidden bg-background">
                  <button type="button" className="px-2 hover:bg-muted text-xs" onClick={() => updateBlock(bIdx, { days: Math.max(1, block.days - 1) })}>-</button>
                  <span className="text-xs font-medium px-2 border-x">{block.days} days</span>
                  <button type="button" className="px-2 hover:bg-muted text-xs" onClick={() => updateBlock(bIdx, { days: Math.min(28, block.days + 1) })}>+</button>
                </div>
                <IconButton type="button" tooltip="Move up" disabled={bIdx === 0} onClick={() => moveBlock(bIdx, -1)}><ArrowUp className="size-3.5" /></IconButton>
                <IconButton type="button" tooltip="Move down" disabled={bIdx === blocks.length - 1} onClick={() => moveBlock(bIdx, 1)}><ArrowDown className="size-3.5" /></IconButton>
                <IconButton type="button" tooltip="Remove" disabled={blocks.length === 1} className="text-destructive" onClick={() => removeBlock(bIdx)}><X className="size-3.5" /></IconButton>
              </div>
            </div>

            <div className="flex flex-wrap gap-1">
              {block.pattern.map((shift, pIdx) => {
                const col = getShiftColor(shift);
                return (
                  <button
                    key={pIdx}
                    type="button"
                    onClick={() => {
                      const newPattern = [...block.pattern];
                      newPattern[pIdx] = cycleShift(shift);
                      updateBlock(bIdx, { pattern: newPattern });
                    }}
                    className={`size-10 rounded border text-sm font-bold flex items-center justify-center transition-colors hover:opacity-80 ${col.bg} ${col.text}`}
                  >
                    {shift}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-3 text-xs text-muted-foreground pt-1">
        <span className="font-medium">Legend:</span>
        <span className="flex items-center gap-1"><div className="size-3 rounded bg-emerald-100 border" /> Day (D)</span>
        <span className="flex items-center gap-1"><div className="size-3 rounded bg-blue-100 border" /> Night (N)</span>
        <span className="flex items-center gap-1"><div className="size-3 rounded bg-amber-100 border" /> Split (S)</span>
        <span className="flex items-center gap-1"><div className="size-3 rounded bg-slate-100 border" /> Off (O)</span>
      </div>
    </div>
  );
}

// ─── Roster Form Sheet ───────────────────────────────────────────────────────

function RosterFormSheet({
  open,
  onOpenChange,
  form,
  setForm,
  saving,
  onSave,
  title,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  form: RosterFormState;
  setForm: (f: RosterFormState) => void;
  saving: boolean;
  onSave: () => void;
  title: string;
}) {
  const set = (k: keyof RosterFormState) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm({ ...form, [k]: e.target.value });

  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description="Configure shift times and block patterns for this roster."
      onSave={onSave}
      saving={saving}
      size="wide"
    >
      <div className="space-y-6">
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label>Name</Label>
            <Input value={form.name} onChange={set('name')} placeholder="e.g. 2:1 Site Alpha" />
          </div>
          <div className="space-y-1.5">
            <Label>Code</Label>
            <Input value={form.code} onChange={set('code')} placeholder="e.g. ALPHA-21" />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label>Description</Label>
          <Textarea value={form.details} onChange={set('details')} placeholder="Notes about this roster pattern..." />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label>Status</Label>
            <Select value={form.status} onValueChange={(v: any) => setForm({ ...form, status: v })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="start">Active</SelectItem>
                <SelectItem value="pause">Paused</SelectItem>
                <SelectItem value="stop">Inactive</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Location Tracking</Label>
            <Select value={form.locationType} onValueChange={(v: any) => setForm({ ...form, locationType: v })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">No Location</SelectItem>
                <SelectItem value="text">Text Location</SelectItem>
                <SelectItem value="geo">GPS Geofence</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        {form.locationType === 'text' && (
          <div className="space-y-1.5">
            <Label>Location Address</Label>
            <Input value={form.location} onChange={set('location')} placeholder="123 Example St..." />
          </div>
        )}

        {form.locationType === 'geo' && (
          <div className="space-y-1.5">
            <Label>GPS Geofence</Label>
            <GeoFencePicker
              lat={form.geoLat}
              lng={form.geoLng}
              radiusMeters={form.geoRadiusMeters}
              onChange={({ lat, lng, radiusMeters }) =>
                setForm({ ...form, geoLat: lat, geoLng: lng, geoRadiusMeters: radiusMeters })
              }
            />
          </div>
        )}

        <div className="rounded-xl border p-4 space-y-4">
          <h4 className="font-medium text-sm">Shift Times</h4>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Day Shift Start</Label>
              <Input type="time" value={form.shiftTimes.dayStart} onChange={(e) => setForm({ ...form, shiftTimes: { ...form.shiftTimes, dayStart: e.target.value } })} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Day Shift End</Label>
              <Input type="time" value={form.shiftTimes.dayEnd} onChange={(e) => setForm({ ...form, shiftTimes: { ...form.shiftTimes, dayEnd: e.target.value } })} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Night Shift Start</Label>
              <Input type="time" value={form.shiftTimes.nightStart} onChange={(e) => setForm({ ...form, shiftTimes: { ...form.shiftTimes, nightStart: e.target.value } })} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Night Shift End</Label>
              <Input type="time" value={form.shiftTimes.nightEnd} onChange={(e) => setForm({ ...form, shiftTimes: { ...form.shiftTimes, nightEnd: e.target.value } })} />
            </div>
          </div>
        </div>

        <div className="border-t pt-4">
          <div className="space-y-1.5 mb-4">
            <Label>Cycle Start Date</Label>
            <Input
              type="date"
              value={form.cycleStartDate}
              onChange={(e) => setForm({ ...form, cycleStartDate: e.target.value })}
            />
            <p className="text-xs text-muted-foreground">
              The schedule view projects shifts from this date. Set to when this roster pattern first began.
            </p>
          </div>
          <BlockPatternBuilder blocks={form.blocks} onChange={(blocks) => setForm({ ...form, blocks })} />
        </div>
      </div>
    </FormSheet>
  );
}

// ─── Main Page ───────────────────────────────────────────────────────────────

export function RosterBuilderPage() {
  const { api } = useAuth();
  const { companyId } = useCompany();

  const cacheKey = `/api/resource-center/rosters?companyId=${companyId}`;
  const { data: rosters, loading, refetch } = useApiQuery<RosterTemplate[]>(api, cacheKey);

  const [activeTab, setActiveTab] = useState('templates');

  // Create / Edit
  const [sheetOpen, setSheetOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState<string | null>(null);

  const { mutate: save, loading: saving } = useApiMutation(
    api,
    editingId ? 'patch' : 'post',
    editingId ? `/api/resource-center/rosters/${editingId}?companyId=${companyId}` : `/api/resource-center/rosters?companyId=${companyId}`
  );

  const [deleteTarget, setDeleteTarget] = useState<RosterTemplate | null>(null);
  const { mutate: del, loading: deleting } = useApiMutation(
    api,
    'delete',
    deleteTarget ? `/api/resource-center/rosters/${deleteTarget.id}?companyId=${companyId}` : ''
  );

  // ── Worker Assignment state ──
  const [workerTarget, setWorkerTarget] = useState<RosterTemplate | null>(null);

  const handleSave = async () => {
    if (!form.name.trim()) { toast.error('Name is required'); return; }

    // Geo lives in location_json (via `locationGeo`); the `location` text column
    // stays human-readable (empty for geofences, the address for text locations).
    let locationValue = form.locationType === 'text' ? form.location : '';
    let locationGeoPayload: { lat: number; lng: number; radiusMeters: number } | undefined;
    if (form.locationType === 'geo' && form.geoLat != null && form.geoLng != null) {
      locationGeoPayload = { lat: form.geoLat, lng: form.geoLng, radiusMeters: form.geoRadiusMeters };
      locationValue = '';
    }

    await save(
      {
        name: form.name,
        code: form.code,
        details: form.details,
        status: form.status,
        location: locationValue,
        locationType: form.locationType,
        locationGeo: locationGeoPayload,   // server persists into location_json
        cycleStartDate: form.cycleStartDate || undefined,
        shiftTimes: form.shiftTimes,
        blocks: form.blocks,           // server reads body.blocks → syncRosterBlocks()
      },
      {
        successMessage: editingId ? 'Roster updated' : 'Roster created',
        onSuccess: () => {
          invalidateCache(cacheKey);
          refetch();
          setSheetOpen(false);
        }
      }
    );
  };

  const handleDelete = async () => {
    await del(undefined, {
      successMessage: 'Roster deleted',
      onSuccess: () => {
        invalidateCache(cacheKey);
        refetch();
        setDeleteTarget(null);
      }
    });
  };

  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setSheetOpen(true);
  };

  const openEdit = (r: RosterTemplate) => {
    setEditingId(r.id);
    setForm(rosterToForm(r));
    setSheetOpen(true);
  };

  const columns = [
    {
      key: 'name',
      header: 'Roster Template',
      cell: (r: RosterTemplate) => (
        <div>
          <p className="font-medium text-sm">{r.name}</p>
          <div className="flex gap-2 text-xs text-muted-foreground mt-0.5">
            {r.code && <span>{r.code}</span>}
            {(() => {
              const geo = extractRosterGeo(r);
              if (geo) return <span className="flex items-center gap-0.5"><MapPin className="size-3" />Geofence · {geo.radiusMeters} m</span>;
              if (r.locationType === 'text' && r.location) return <span className="flex items-center gap-0.5"><MapPin className="size-3" />{r.location}</span>;
              return null;
            })()}
          </div>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      cell: (r: RosterTemplate) => <ResourceStatusBadge status={r.status} />,
    },
    {
      key: 'blocks',
      header: 'Blocks',
      cell: (r: RosterTemplate) => <span className="text-sm tabular-nums">{r.blocksCount} blocks</span>,
    },
    {
      key: 'assignments',
      header: 'Assigned',
      cell: (r: RosterTemplate) => (
        <span className="text-sm tabular-nums flex items-center gap-1.5">
          <Users className="size-3.5 text-muted-foreground" />
          {r.assignments}
        </span>
      ),
    },
    {
      key: 'actions',
      header: '',
      className: 'text-right',
      cell: (r: RosterTemplate) => (
        <div className="flex items-center justify-end gap-1">
          <IconButton tooltip="Assign workers" onClick={() => setWorkerTarget(r)}><UserPlus className="size-4" /></IconButton>
          <IconButton tooltip="Edit roster" onClick={() => openEdit(r)}><Pencil className="size-4" /></IconButton>
          <IconButton tooltip="Delete roster" className="text-destructive hover:text-destructive" onClick={() => setDeleteTarget(r)}><Trash2 className="size-4" /></IconButton>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <PageHeader title="Roster Builder" description="Manage shift patterns and worker schedules." />
        {activeTab === 'templates' && (
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => toast.info('WF Global template import coming soon')}><Download className="mr-2 size-4" />Import Template</Button>
            <Button onClick={openCreate}>+ Add Roster</Button>
          </div>
        )}
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          <TabsTrigger value="templates" className="gap-2"><LayoutTemplate className="size-4" /> Templates</TabsTrigger>
          <TabsTrigger value="schedule" className="gap-2"><Calendar className="size-4" /> Schedule View</TabsTrigger>
        </TabsList>

        <TabsContent value="templates" className="mt-6">
          <div className="rounded-xl border bg-card">
            <div className="flex items-center justify-between border-b px-4 py-3">
              <span className="text-sm text-muted-foreground">
                {loading ? 'Loading…' : `${rosters?.length ?? 0} template${rosters?.length !== 1 ? 's' : ''}`}
              </span>
            </div>
            <div className="p-4">
              <DataTable
                columns={columns}
                data={rosters ?? []}
                loading={loading}
                rowKey={(r) => r.id}
                emptyState={
                  <EmptyState
                    icon={<LayoutTemplate className="size-6" />}
                    title="No rosters yet"
                    description="Create a roster template to define repeating shift patterns for your team."
                    action={{ label: '+ Add Roster', onClick: openCreate }}
                  />
                }
              />
            </div>
          </div>
        </TabsContent>

        <TabsContent value="schedule" className="mt-6">
          <ScheduleViewTab />
        </TabsContent>
      </Tabs>

      <RosterFormSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        form={form}
        setForm={setForm}
        saving={saving}
        onSave={handleSave}
        title={editingId ? 'Edit Roster Template' : 'Create Roster Template'}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(v) => !v && setDeleteTarget(null)}
        title="Delete Roster"
        description={`Are you sure you want to delete ${deleteTarget?.name}? This will remove schedules for all assigned workers.`}
        confirmLabel="Delete"
        destructive
        loading={deleting}
        onConfirm={handleDelete}
      />

      {/* ── Assign Workers Sheet ── */}
      {workerTarget && (
        <RosterWorkerAssignSheet
          rosterId={workerTarget.id}
          rosterName={workerTarget.name}
          companyId={companyId}
          open={workerTarget !== null}
          onClose={() => setWorkerTarget(null)}
          onChanged={() => { invalidateCache(cacheKey); refetch(); }}
        />
      )}
    </div>
  );
}
