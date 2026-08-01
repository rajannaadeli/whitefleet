import { useState } from 'react';
import { format } from 'date-fns';
import { toast } from 'sonner';
import { Plus, TrendingUp, DollarSign, Trash2 } from 'lucide-react';
import { PageHeader } from '@/components/shared/page-header';
import { EmptyState } from '@/components/shared/empty-state';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { FormSheet } from '@/components/shared/form-sheet';
import { IconButton } from '@/components/shared/icon-button';
import { useApiQuery, useApiMutation } from '@/hooks/use-api';
import { useAuth } from '@/hooks/use-auth';
import type { Income } from '@/types';
import { Skeleton } from '@/components/ui/skeleton';

const CATEGORIES = ['Labour Hire', 'Rental', 'Service', 'Other'];

export function IncomePage() {
  const { api } = useAuth();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ category: 'Labour Hire', source: '', description: '', amount: '', date: format(new Date(), 'yyyy-MM-dd') });

  const { data, loading: isLoading, refetch } = useApiQuery<{ data: Income[] }>(api, '/api/finance/income');
  const { mutate: createIncome, loading: saving } = useApiMutation<{ data: Income }, any>(api, 'post', '/api/finance/income');

  const incomeEntries = data?.data || [];
  const currentMonth = new Date().getMonth();
  const currentYear = new Date().getFullYear();

  const totalIncome = incomeEntries.reduce((s, i) => s + i.amount, 0);
  const mtdIncome = incomeEntries.filter(i => {
    const d = new Date(i.date);
    return d.getMonth() === currentMonth && d.getFullYear() === currentYear;
  }).reduce((s, i) => s + i.amount, 0);

  const handleAdd = async () => {
    if (!form.source || !form.amount) { toast.error('Source and amount are required'); return; }
    try {
      const res = await createIncome({
        category: form.category,
        source: form.source,
        description: form.description,
        amount: parseFloat(form.amount),
        date: form.date,
      });
      if (res.ok) {
        toast.success('Income entry added');
        setOpen(false);
        setForm({ category: 'Labour Hire', source: '', description: '', amount: '', date: format(new Date(), 'yyyy-MM-dd') });
        refetch();
      }
    } catch (err: any) {
      //
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const res = await api.delete(`/api/finance/income/${id}`);
      if (res.ok) {
        toast.success('Income removed');
        refetch();
      } else {
        toast.error(res.error || 'Failed to remove income');
      }
    } catch (err: any) {
      toast.error(err.message || 'Failed to remove income');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Income" description="Track company revenue and income entries" action={<Button size="sm" onClick={() => setOpen(true)}><Plus className="mr-1.5 size-4" />New income</Button>} />

      {/* Stats */}
      <div className="grid gap-4 sm:grid-cols-2">
        <Card><CardContent className="pt-5"><p className="text-sm text-muted-foreground">Total Income</p><p className="text-3xl font-bold text-emerald-600">${totalIncome.toFixed(2)}</p></CardContent></Card>
        <Card><CardContent className="pt-5"><p className="text-sm text-muted-foreground">Month to Date</p><p className="text-3xl font-bold text-blue-600">${mtdIncome.toFixed(2)}</p></CardContent></Card>
      </div>

      {/* Income list */}
      {isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : incomeEntries.length === 0 ? (
        <EmptyState icon={<DollarSign className="size-6" />} title="No income recorded" description="Add your first income entry." action={{ label: 'New income', onClick: () => setOpen(true) }} />
      ) : (
        <div className="rounded-xl border bg-card">
          <div className="divide-y">
            {incomeEntries.map((inc) => (
              <div key={inc.id} className="flex items-center gap-4 p-4">
                <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50">
                  <TrendingUp className="size-4 text-emerald-600" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{inc.source}</p>
                  <p className="text-xs text-muted-foreground truncate">{inc.description || 'No description'}</p>
                  <div className="flex items-center gap-2 mt-0.5">
                    {inc.category && <Badge variant="secondary" className="text-xs">{inc.category}</Badge>}
                    <span className="text-xs text-muted-foreground">{format(new Date(inc.date), 'd MMM yyyy')}</span>
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <p className="font-semibold tabular-nums text-emerald-600">+${inc.amount.toFixed(2)}</p>
                  <IconButton tooltip="Delete income" variant="destructive" onClick={() => handleDelete(inc.id)}>
                    <Trash2 className="size-3.5" />
                  </IconButton>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <FormSheet
        open={open}
        onOpenChange={setOpen}
        title="Record Income"
        onSave={handleAdd}
        saving={saving}
        saveLabel="Save entry"
      >
        <div className="space-y-4 py-2">
          <div className="space-y-1.5">
            <Label>Category</Label>
            <Select value={form.category} onValueChange={(v) => setForm((f) => ({ ...f, category: v ?? f.category }))}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5"><Label>Source <span className="text-destructive">*</span></Label><Input placeholder="Client name or project" value={form.source} onChange={(e) => setForm((f) => ({ ...f, source: e.target.value }))} /></div>
          <div className="space-y-1.5"><Label>Description</Label><Textarea placeholder="Details about this income" value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} rows={2} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5"><Label>Amount ($) <span className="text-destructive">*</span></Label><Input type="number" min="0" step="0.01" placeholder="0.00" value={form.amount} onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))} /></div>
            <div className="space-y-1.5"><Label>Date</Label><Input type="date" value={form.date} onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))} /></div>
          </div>
        </div>
      </FormSheet>
    </div>
  );
}
