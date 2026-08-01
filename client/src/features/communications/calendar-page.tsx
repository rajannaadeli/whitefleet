import { useState } from 'react';
import { ChevronLeft, ChevronRight, CalendarDays, Plus, MapPin, Clock, Pencil, Loader2, X } from 'lucide-react';
import { format, startOfMonth, endOfMonth, eachDayOfInterval, isToday, isSameMonth, isSameDay, addMonths, subMonths, getDay } from 'date-fns';
import { toast } from 'sonner';
import { PageHeader } from '@/components/shared/page-header';
import { EmptyState } from '@/components/shared/empty-state';
import { useApiQuery } from '@/hooks/use-api';
import { useAuth } from '@/hooks/use-auth';
import { useCompany } from '@/hooks/use-company';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Skeleton } from '@/components/ui/skeleton';
import { FormSheet } from '@/components/shared/form-sheet';
import { IconButton } from '@/components/shared/icon-button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';

interface CalEvent {
  id: string | number;
  title?: string | null;
  description?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  location?: string | null;
  type?: string | null;
  all_day?: boolean | null;
}

interface EventForm {
  title: string;
  description: string;
  startDate: string;
  endDate: string;
  startTime: string;
  endTime: string;
  location: string;
  type: string;
  allDay: boolean;
}

const EMPTY_FORM: EventForm = {
  title: '',
  description: '',
  startDate: format(new Date(), 'yyyy-MM-dd'),
  endDate: '',
  startTime: '09:00',
  endTime: '10:00',
  location: '',
  type: 'meeting',
  allDay: false,
};

const EVENT_COLORS: Record<string, string> = {
  meeting: 'bg-blue-500',
  training: 'bg-violet-500',
  shift: 'bg-emerald-500',
  holiday: 'bg-amber-500',
  task: 'bg-orange-500',
  social: 'bg-pink-500',
  default: 'bg-primary',
};

const EVENT_BADGE_COLORS: Record<string, string> = {
  meeting: 'bg-blue-50 text-blue-700 border-blue-200',
  training: 'bg-violet-50 text-violet-700 border-violet-200',
  shift: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  holiday: 'bg-amber-50 text-amber-700 border-amber-200',
  task: 'bg-orange-50 text-orange-700 border-orange-200',
  social: 'bg-pink-50 text-pink-700 border-pink-200',
};

export function CalendarPage() {
  const { api } = useAuth();
  const { companyId, role } = useCompany();
  const isAdmin = role === 'admin';

  const [current, setCurrent] = useState(new Date());
  const [selected, setSelected] = useState<Date | null>(new Date());
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<CalEvent | null>(null);
  const [form, setForm] = useState<EventForm>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);

  const startDate = format(startOfMonth(current), 'yyyy-MM-dd');
  const endDate = format(endOfMonth(current), 'yyyy-MM-dd');

  const { data, loading, refetch } = useApiQuery<CalEvent[]>(
    api,
    `/api/calendar/events?companyId=${companyId}&startDate=${startDate}&endDate=${endDate}`,
  );
  const events: CalEvent[] = Array.isArray(data) ? data : [];

  const { data: holidaysData } = useApiQuery<any[]>(
    api,
    `/api/auth/holidays?companyId=${companyId}`,
  );
  
  const holidays: CalEvent[] = (Array.isArray(holidaysData) ? holidaysData : []).map(h => ({
    id: `holiday-${h.id}`,
    title: h.name,
    description: h.description,
    start_date: `${h.date}T00:00:00.000Z`,
    end_date: `${h.date}T23:59:59.000Z`,
    location: null,
    type: 'holiday',
    all_day: true,
  }));

  const allEvents = [...events, ...holidays];

  const days = eachDayOfInterval({ start: startOfMonth(current), end: endOfMonth(current) });
  const firstDayOfWeek = (getDay(startOfMonth(current)) + 6) % 7; // Mon=0

  const eventsOnDay = (day: Date) =>
    allEvents.filter((e) => e.start_date && isSameDay(new Date(e.start_date), day));

  const selectedEvents = selected
    ? allEvents.filter((e) => e.start_date && isSameDay(new Date(e.start_date), selected))
    : [];

  const openAdd = (day?: Date) => {
    setEditing(null);
    setForm({
      ...EMPTY_FORM,
      startDate: day ? format(day, 'yyyy-MM-dd') : format(new Date(), 'yyyy-MM-dd'),
    });
    setOpen(true);
  };

  const openEdit = (e: CalEvent) => {
    setEditing(e);
    const sd = e.start_date ? new Date(e.start_date) : new Date();
    const ed = e.end_date ? new Date(e.end_date) : null;
    setForm({
      title: e.title ?? '',
      description: e.description ?? '',
      startDate: format(sd, 'yyyy-MM-dd'),
      endDate: ed ? format(ed, 'yyyy-MM-dd') : '',
      startTime: format(sd, 'HH:mm'),
      endTime: ed ? format(ed, 'HH:mm') : '10:00',
      location: e.location ?? '',
      type: e.type ?? 'meeting',
      allDay: e.all_day ?? false,
    });
    setOpen(true);
  };

  const handleSave = async () => {
    if (!form.title.trim()) { toast.error('Title is required'); return; }
    if (!form.startDate) { toast.error('Start date is required'); return; }
    setSaving(true);

    const startISO = form.allDay
      ? `${form.startDate}T00:00:00.000Z`
      : `${form.startDate}T${form.startTime}:00.000Z`;
    const endISO = form.endDate
      ? form.allDay
        ? `${form.endDate}T23:59:59.000Z`
        : `${form.endDate}T${form.endTime}:00.000Z`
      : null;

    const payload = {
      title: form.title,
      description: form.description || undefined,
      startDate: startISO,
      endDate: endISO || undefined,
      location: form.location || undefined,
      type: form.type,
      allDay: form.allDay,
      companyId,
    };

    const result = editing
      ? await api.patch(`/api/calendar/events/${editing.id}?companyId=${companyId}`, payload)
      : await api.post(`/api/calendar/events?companyId=${companyId}`, payload);

    setSaving(false);
    if (result.ok) {
      toast.success(editing ? 'Event updated' : 'Event created');
      setOpen(false);
      refetch();
    } else {
      toast.error((result as any).error ?? 'Failed to save event');
    }
  };

  const handleDelete = async (id: string | number) => {
    setDeleting(String(id));
    const result = await api.delete(`/api/calendar/events/${id}?companyId=${companyId}`);
    setDeleting(null);
    if (result.ok) { toast.success('Event deleted'); refetch(); }
    else { toast.error((result as any).error ?? 'Failed to delete'); }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Calendar"
        description="Your schedule, shifts, and company events"
        action={
          isAdmin ? (
            <Button size="sm" onClick={() => openAdd(selected ?? undefined)}>
              <Plus className="mr-1.5 size-4" />New event
            </Button>
          ) : undefined
        }
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
        {/* Calendar grid */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base">{format(current, 'MMMM yyyy')}</CardTitle>
              <div className="flex items-center gap-1">
                <Button size="icon" variant="ghost" className="size-7" onClick={() => setCurrent(subMonths(current, 1))}>
                  <ChevronLeft className="size-4" />
                </Button>
                <Button size="sm" variant="ghost" className="text-xs px-2 h-7" onClick={() => setCurrent(new Date())}>Today</Button>
                <Button size="icon" variant="ghost" className="size-7" onClick={() => setCurrent(addMonths(current, 1))}>
                  <ChevronRight className="size-4" />
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {/* Day headers */}
            <div className="grid grid-cols-7 mb-2">
              {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
                <p key={d} className="text-center text-xs font-medium text-muted-foreground py-1">{d}</p>
              ))}
            </div>
            {/* Day cells */}
            <div className="grid grid-cols-7 gap-px bg-border rounded-lg overflow-hidden">
              {Array.from({ length: firstDayOfWeek }).map((_, i) => (
                <div key={`blank-${i}`} className="bg-muted/30 aspect-square p-1" />
              ))}
              {days.map((day) => {
                const dayEvents = eventsOnDay(day);
                const hasHoliday = dayEvents.some(e => e.type === 'holiday');
                const isSel = selected && isSameDay(day, selected);
                return (
                  <button
                    key={day.toISOString()}
                    onClick={() => setSelected(day)}
                    onDoubleClick={() => isAdmin && openAdd(day)}
                    className={`aspect-square p-1 flex flex-col transition-colors border ${hasHoliday ? 'bg-amber-500/15 border-amber-500/30' : 'bg-card border-transparent'} hover:brightness-95 dark:hover:brightness-125 ${isSel ? 'ring-2 ring-primary ring-inset' : ''}`}
                  >
                    <span className={`text-xs w-5 h-5 flex items-center justify-center rounded-full mx-auto
                      ${isToday(day) ? 'bg-primary text-primary-foreground font-bold' : ''}
                      ${!isSameMonth(day, current) ? 'text-muted-foreground/40' : ''}
                    `}>
                      {format(day, 'd')}
                    </span>
                    <div className="mt-0.5 space-y-0.5 w-full overflow-hidden">
                      {dayEvents.slice(0, 2).map((e) => (
                        <div
                          key={String(e.id)}
                          className={`text-[9px] text-white px-1 rounded truncate w-full ${EVENT_COLORS[e.type ?? 'default'] ?? EVENT_COLORS.default}`}
                        >
                          {e.title}
                        </div>
                      ))}
                      {dayEvents.length > 2 && <p className="text-[9px] text-muted-foreground pl-1">+{dayEvents.length - 2}</p>}
                    </div>
                  </button>
                );
              })}
            </div>
          </CardContent>
        </Card>

        {/* Selected day events */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-medium text-sm">
              {selected ? format(selected, 'eeee, d MMMM') : 'Select a day'}
            </h3>
            {isAdmin && selected && (
              <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => openAdd(selected)}>
                <Plus className="mr-1 size-3" />Add
              </Button>
            )}
          </div>

          {loading ? (
            <div className="space-y-2">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-20 rounded-xl" />)}</div>
          ) : selectedEvents.length === 0 ? (
            <EmptyState icon={<CalendarDays className="size-5" />} title="No events" description="Nothing scheduled for this day." />
          ) : (
            <div className="space-y-2">
              {selectedEvents.map((e) => (
                <div key={String(e.id)} className="rounded-xl border p-3 group">
                  <div className="flex items-start gap-2">
                    <div className={`mt-1 size-2.5 rounded-full shrink-0 ${EVENT_COLORS[e.type ?? 'default'] ?? EVENT_COLORS.default}`} />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-medium">{e.title}</p>
                        {isAdmin && e.type !== 'holiday' && (
                          <div className="flex shrink-0 gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                            <IconButton tooltip="Edit event" onClick={() => openEdit(e)}><Pencil className="size-3" /></IconButton>
                            <IconButton tooltip="Delete event" variant="destructive" disabled={deleting === String(e.id)} onClick={() => handleDelete(e.id)}>
                              {deleting === String(e.id) ? <Loader2 className="size-3 animate-spin" /> : <X className="size-3" />}
                            </IconButton>
                          </div>
                        )}
                      </div>
                      {e.description && <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">{e.description}</p>}
                      <div className="mt-1.5 flex flex-wrap gap-2 text-xs text-muted-foreground">
                        {!e.all_day && e.start_date && (
                          <span className="flex items-center gap-1"><Clock className="size-3" />{format(new Date(e.start_date), 'HH:mm')}</span>
                        )}
                        {e.location && <span className="flex items-center gap-1"><MapPin className="size-3" />{e.location}</span>}
                        {e.type && (
                          <Badge variant="outline" className={`text-[10px] capitalize ${EVENT_BADGE_COLORS[e.type] ?? ''}`}>{e.type}</Badge>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Add/Edit Event FormSheet */}
      <FormSheet
        open={open}
        onOpenChange={setOpen}
        title={editing ? 'Edit Event' : 'New Event'}
        onSave={handleSave}
        saving={saving}
        saveLabel="Save event"
      >
        <div className="space-y-4 py-2">
          <div className="space-y-1.5">
            <Label>Title <span className="text-destructive">*</span></Label>
            <Input placeholder="Event title" value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} />
          </div>
          <div className="space-y-1.5">
            <Label>Type</Label>
            <Select value={form.type} onValueChange={(v) => setForm((f) => ({ ...f, type: v ?? f.type }))}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {['meeting', 'training', 'shift', 'holiday', 'task', 'social'].map((t) => (
                  <SelectItem key={t} value={t} className="capitalize">{t.charAt(0).toUpperCase() + t.slice(1)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center gap-3">
            <Switch id="all-day" checked={form.allDay} onCheckedChange={(v) => setForm((f) => ({ ...f, allDay: v }))} />
            <Label htmlFor="all-day">All day</Label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Start date <span className="text-destructive">*</span></Label>
              <Input type="date" value={form.startDate} onChange={(e) => setForm((f) => ({ ...f, startDate: e.target.value }))} />
            </div>
            {!form.allDay && (
              <div className="space-y-1.5">
                <Label>Start time</Label>
                <Input type="time" value={form.startTime} onChange={(e) => setForm((f) => ({ ...f, startTime: e.target.value }))} />
              </div>
            )}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>End date</Label>
              <Input type="date" value={form.endDate} onChange={(e) => setForm((f) => ({ ...f, endDate: e.target.value }))} />
            </div>
            {!form.allDay && (
              <div className="space-y-1.5">
                <Label>End time</Label>
                <Input type="time" value={form.endTime} onChange={(e) => setForm((f) => ({ ...f, endTime: e.target.value }))} />
              </div>
            )}
          </div>
          <div className="space-y-1.5">
            <Label>Location</Label>
            <Input placeholder="Meeting room, address, or link" value={form.location} onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))} />
          </div>
          <div className="space-y-1.5">
            <Label>Description</Label>
            <Textarea placeholder="Optional details…" value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} rows={3} />
          </div>
        </div>
      </FormSheet>
    </div>
  );
}
