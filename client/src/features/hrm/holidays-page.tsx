import { useState } from 'react';
import { Plus, CalendarDays, Pencil, Trash2, Loader2 } from 'lucide-react';
import { format } from 'date-fns';
import { toast } from 'sonner';
import { PageHeader } from '@/components/shared/page-header';
import { EmptyState } from '@/components/shared/empty-state';
import { useApiQuery } from '@/hooks/use-api';
import { useAuth } from '@/hooks/use-auth';
import { useCompany } from '@/hooks/use-company';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { FormSheet } from '@/components/shared/form-sheet';
import { IconButton } from '@/components/shared/icon-button';

interface Holiday {
  id: string | number;
  name: string;
  date: string;
  description?: string | null;
  company_id?: string | null;
}

interface HolidayForm { name: string; date: string; description: string; }

export function HolidaysPage() {
  const { api } = useAuth();
  const { companyId } = useCompany();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Holiday | null>(null);
  const [form, setForm] = useState<HolidayForm>({ name: '', date: '', description: '' });
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);

  // Holidays stored in company_holidays table via /api/auth/holidays
  const { data, loading, refetch } = useApiQuery<Holiday[]>(
    api,
    `/api/auth/holidays?companyId=${companyId}`,
  );
  const holidays: Holiday[] = Array.isArray(data) ? data : [];

  const openAdd = () => { setEditing(null); setForm({ name: '', date: '', description: '' }); setOpen(true); };
  const openEdit = (h: Holiday) => { setEditing(h); setForm({ name: h.name, date: h.date?.slice(0, 10) ?? '', description: h.description ?? '' }); setOpen(true); };

  const today = new Date();
  const upcoming = holidays.filter((h) => new Date(h.date) >= today).sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  const past = holidays.filter((h) => new Date(h.date) < today).sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  const handleSave = async () => {
    if (!form.name.trim() || !form.date) { toast.error('Name and date are required'); return; }
    setSaving(true);
    const payload = { name: form.name, date: form.date, description: form.description, companyId };
    const result = editing
      ? await api.patch(`/api/auth/holidays/${editing.id}?companyId=${companyId}`, payload)
      : await api.post(`/api/auth/holidays?companyId=${companyId}`, payload);
    setSaving(false);
    if (result.ok) { toast.success(editing ? 'Holiday updated' : 'Holiday added'); setOpen(false); refetch(); }
    else { toast.error((result as any).error ?? 'Failed to save holiday'); }
  };

  const handleDelete = async (id: string | number) => {
    setDeleting(String(id));
    const result = await api.delete(`/api/auth/holidays/${id}?companyId=${companyId}`);
    if (result.ok) { toast.success('Holiday removed'); refetch(); }
    else { toast.error((result as any).error ?? 'Failed to delete'); }
  };

  const HolidayRow = ({ h }: { h: Holiday }) => {
    const isUpcoming = new Date(h.date) >= today;
    return (
      <div className="flex items-center justify-between rounded-lg border p-3 transition-colors hover:bg-muted/30">
        <div className="flex items-center gap-3">
          <div className={`flex size-10 shrink-0 flex-col items-center justify-center rounded-lg text-center ${isUpcoming ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground'}`}>
            <span className="text-xs font-medium">{format(new Date(h.date), 'MMM')}</span>
            <span className="text-base font-bold leading-none">{format(new Date(h.date), 'd')}</span>
          </div>
          <div>
            <p className="font-medium">{h.name}</p>
            {h.description && <p className="text-xs text-muted-foreground">{h.description}</p>}
          </div>
        </div>
        <div className="flex items-center gap-2">
          {isUpcoming ? <Badge className="text-xs bg-primary/10 text-primary border-primary/20" variant="outline">Upcoming</Badge> : <Badge variant="secondary" className="text-xs">Past</Badge>}
          <IconButton tooltip="Edit holiday" onClick={() => openEdit(h)}><Pencil className="size-3.5" /></IconButton>
          <IconButton tooltip="Delete holiday" variant="destructive" disabled={deleting === String(h.id)} onClick={() => handleDelete(h.id)}>
            {deleting === String(h.id) ? <Loader2 className="size-3.5 animate-spin" /> : <Trash2 className="size-3.5" />}
          </IconButton>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Holidays" description="Manage company-wide and public holidays" action={<Button size="sm" onClick={openAdd}><Plus className="mr-1.5 size-4" />Add holiday</Button>} />

      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-lg border bg-card px-4 py-2.5">
        {[
          { label: 'Total', value: holidays.length, color: 'text-foreground' },
          { label: 'Upcoming', value: upcoming.length, color: 'text-primary' },
          { label: 'Past', value: past.length, color: 'text-muted-foreground' },
        ].map(({ label, value, color }) => (
          <div key={label} className="flex items-baseline gap-1.5">
            <span className="text-xs text-muted-foreground">{label}</span>
            <span className={`text-sm font-semibold tabular-nums ${color}`}>{value}</span>
          </div>
        ))}
      </div>

      {loading ? (
        <div className="space-y-2">{Array.from({ length: 5 }).map((_, i) => <div key={i} className="h-14 animate-pulse rounded-lg bg-muted" />)}</div>
      ) : holidays.length === 0 ? (
        <EmptyState icon={<CalendarDays className="size-6" />} title="No holidays added" description="Add public and company holidays for your team." action={{ label: 'Add holiday', onClick: openAdd }} />
      ) : (
        <div className="space-y-6">
          {upcoming.length > 0 && (
            <div>
              <h3 className="mb-3 text-sm font-medium text-muted-foreground">Upcoming</h3>
              <div className="space-y-2">{upcoming.map((h) => <HolidayRow key={String(h.id)} h={h} />)}</div>
            </div>
          )}
          {past.length > 0 && (
            <div>
              <h3 className="mb-3 text-sm font-medium text-muted-foreground">Past</h3>
              <div className="space-y-2">{past.map((h) => <HolidayRow key={String(h.id)} h={h} />)}</div>
            </div>
          )}
        </div>
      )}

      <FormSheet
        open={open}
        onOpenChange={setOpen}
        title={editing ? 'Edit Holiday' : 'Add Holiday'}
        onSave={handleSave}
        saving={saving}
      >
        <div className="space-y-4 py-2">
          <div className="space-y-1.5"><Label>Holiday name <span className="text-destructive">*</span></Label><Input placeholder="e.g. Australia Day" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} /></div>
          <div className="space-y-1.5"><Label>Date <span className="text-destructive">*</span></Label><Input type="date" value={form.date} onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))} /></div>
          <div className="space-y-1.5"><Label>Description</Label><Input placeholder="Optional note…" value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} /></div>
        </div>
      </FormSheet>
    </div>
  );
}
