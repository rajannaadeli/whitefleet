import { useState } from 'react';
import { TrendingDown, Plus, Receipt, Trash2 } from 'lucide-react';
import { format } from 'date-fns';
import { toast } from 'sonner';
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
import type { Expense } from '@/types';
import { Skeleton } from '@/components/ui/skeleton';

const CATEGORIES = ['Travel', 'Accommodation', 'Meals', 'Equipment', 'Uniform', 'Training', 'Other'];

function StatusBadge({ status }: { status: string }) {
  if (status === 'approved') return <Badge className="text-xs bg-emerald-50 text-emerald-700 border-emerald-200" variant="outline">Approved</Badge>;
  if (status === 'rejected') return <Badge className="text-xs bg-red-50 text-red-600 border-red-200" variant="outline">Rejected</Badge>;
  return <Badge className="text-xs bg-amber-50 text-amber-700 border-amber-200" variant="outline">Pending</Badge>;
}

export function ExpensesPage() {
  const { api } = useAuth();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ category: 'Travel', description: '', amount: '', date: format(new Date(), 'yyyy-MM-dd') });

  const { data, loading: isLoading, refetch } = useApiQuery<{ data: Expense[] }>(api, '/api/finance/expenses');
  const { mutate: createExpense, loading: saving } = useApiMutation<{ data: Expense }, any>(api, 'post', '/api/finance/expenses');
  
  const expenses = data?.data || [];

  const totalApproved = expenses.filter((e) => e.status === 'approved').reduce((s, e) => s + e.amount, 0);
  const totalPending = expenses.filter((e) => e.status === 'pending').reduce((s, e) => s + e.amount, 0);

  const handleAdd = async () => {
    if (!form.description || !form.amount) { toast.error('Description and amount are required'); return; }
    try {
      const res = await createExpense({
        category: form.category,
        description: form.description,
        amount: parseFloat(form.amount),
        date: form.date,
      });
      if (res.ok) {
        toast.success('Expense claim submitted');
        setOpen(false);
        setForm({ category: 'Travel', description: '', amount: '', date: format(new Date(), 'yyyy-MM-dd') });
        refetch();
      }
    } catch (err: any) {
      // Error handled by useApiMutation or toast above
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const res = await api.delete(`/api/finance/expenses/${id}`);
      if (res.ok) {
        toast.success('Expense removed');
        refetch();
      } else {
        toast.error(res.error || 'Failed to remove expense');
      }
    } catch (err: any) {
      toast.error(err.message || 'Failed to remove expense');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Expenses" description="Submit and track your expense claims" action={<Button size="sm" onClick={() => setOpen(true)}><Plus className="mr-1.5 size-4" />New expense</Button>} />

      {/* Stats */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Card><CardContent className="pt-5"><p className="text-sm text-muted-foreground">Total claims</p><p className="text-3xl font-bold">{expenses.length}</p></CardContent></Card>
        <Card><CardContent className="pt-5"><p className="text-sm text-muted-foreground">Approved</p><p className="text-3xl font-bold text-emerald-600">${totalApproved.toFixed(2)}</p></CardContent></Card>
        <Card><CardContent className="pt-5"><p className="text-sm text-muted-foreground">Pending</p><p className="text-3xl font-bold text-amber-600">${totalPending.toFixed(2)}</p></CardContent></Card>
      </div>

      {/* Expense list */}
      {isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : expenses.length === 0 ? (
        <EmptyState icon={<Receipt className="size-6" />} title="No expenses" description="Submit your first expense claim." action={{ label: 'New expense', onClick: () => setOpen(true) }} />
      ) : (
        <div className="rounded-xl border bg-card">
          <div className="divide-y">
            {expenses.map((exp) => (
              <div key={exp.id} className="flex items-center gap-4 p-4">
                <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-red-50">
                  <TrendingDown className="size-4 text-red-600" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{exp.description}</p>
                  <div className="flex items-center gap-2 mt-0.5">
                    <Badge variant="secondary" className="text-xs">{exp.category}</Badge>
                    <span className="text-xs text-muted-foreground">{format(new Date(exp.date), 'd MMM yyyy')}</span>
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <p className="font-semibold tabular-nums">${exp.amount.toFixed(2)}</p>
                  <StatusBadge status={exp.status} />
                  {exp.status === 'pending' && (
                    <IconButton tooltip="Delete expense" variant="destructive" onClick={() => handleDelete(exp.id)}>
                      <Trash2 className="size-3.5" />
                    </IconButton>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <FormSheet
        open={open}
        onOpenChange={setOpen}
        title="New Expense Claim"
        onSave={handleAdd}
        saving={saving}
        saveLabel="Submit claim"
      >
        <div className="space-y-4 py-2">
          <div className="space-y-1.5">
            <Label>Category</Label>
            <Select value={form.category} onValueChange={(v) => setForm((f) => ({ ...f, category: v ?? f.category }))}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5"><Label>Description <span className="text-destructive">*</span></Label><Textarea placeholder="What was this expense for?" value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} rows={2} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5"><Label>Amount ($) <span className="text-destructive">*</span></Label><Input type="number" min="0" step="0.01" placeholder="0.00" value={form.amount} onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))} /></div>
            <div className="space-y-1.5"><Label>Date</Label><Input type="date" value={form.date} onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))} /></div>
          </div>
        </div>
      </FormSheet>
    </div>
  );
}
