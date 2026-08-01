import { useState } from 'react';
import { FileText, Plus, Download, Search, CheckCircle2, Clock, XCircle } from 'lucide-react';
import { format } from 'date-fns';
import { toast } from 'sonner';
import { PageHeader } from '@/components/shared/page-header';
import { EmptyState } from '@/components/shared/empty-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FormSheet } from '@/components/shared/form-sheet';
import { IconButton } from '@/components/shared/icon-button';
import { Label } from '@/components/ui/label';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';

import { useApiQuery, useApiMutation } from '@/hooks/use-api';
import { useAuth } from '@/hooks/use-auth';
import type { Invoice } from '@/types';
import { Skeleton } from '@/components/ui/skeleton';

function StatusBadge({ status }: { status: string }) {
  if (status === 'paid') return <Badge className="text-xs bg-emerald-50 text-emerald-700 border-emerald-200" variant="outline"><CheckCircle2 className="mr-1 size-3" />Paid</Badge>;
  if (status === 'pending') return <Badge className="text-xs bg-amber-50 text-amber-700 border-amber-200" variant="outline"><Clock className="mr-1 size-3" />Pending</Badge>;
  if (status === 'overdue') return <Badge className="text-xs bg-red-50 text-red-600 border-red-200" variant="outline"><XCircle className="mr-1 size-3" />Overdue</Badge>;
  return <Badge variant="secondary" className="text-xs">Draft</Badge>;
}

export function InvoicesPage() {
  const { api } = useAuth();
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ clientName: '', amount: '', due_date: '' });

  const { data, loading: isLoading, refetch } = useApiQuery<{ data: Invoice[] }>(api, '/api/finance/invoices');
  const { mutate: createInvoice, loading: saving } = useApiMutation<{ data: Invoice }, any>(api, 'post', '/api/finance/invoices');

  const invoices = data?.data || [];

  const filtered = invoices.filter((inv) =>
    !search || inv.clientName.toLowerCase().includes(search.toLowerCase()) || inv.invoiceNumber.toLowerCase().includes(search.toLowerCase()),
  );

  const totalPaid = invoices.filter((i) => i.status === 'paid').reduce((s, i) => s + (i.total || 0), 0);
  const totalPending = invoices.filter((i) => i.status === 'sent').reduce((s, i) => s + (i.total || 0), 0);
  const totalOverdue = invoices.filter((i) => i.status === 'overdue').reduce((s, i) => s + (i.total || 0), 0);

  const handleCreate = async () => {
    if (!form.clientName || !form.amount) { toast.error('Client and amount are required'); return; }
    try {
      const num = `INV-${new Date().getFullYear()}-${String(invoices.length + 1).padStart(3, '0')}`;
      const res = await createInvoice({
        invoiceNumber: num,
        clientName: form.clientName,
        total: parseFloat(form.amount),
        subtotal: parseFloat(form.amount),
        dueDate: form.due_date || undefined,
      });
      if (res.ok) {
        toast.success('Invoice created');
        setOpen(false);
        setForm({ clientName: '', amount: '', due_date: '' });
        refetch();
      }
    } catch (err: any) {
      //
    }
  };

  const handleAction = async (id: string, action: 'send' | 'paid' | 'delete') => {
    try {
      let res;
      if (action === 'delete') {
        res = await api.delete(`/api/finance/invoices/${id}`);
      } else {
        res = await api.patch(`/api/finance/invoices/${id}/${action}`, {});
      }
      
      if (res.ok) {
        toast.success(action === 'delete' ? 'Invoice deleted' : `Invoice marked as ${action}`);
        refetch();
      } else {
        toast.error(res.error || `Failed to ${action} invoice`);
      }
    } catch (err: any) {
      toast.error(err.message || `Failed to ${action} invoice`);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Invoices"
        description="Manage and track client invoices"
        action={<Button size="sm" onClick={() => setOpen(true)}><Plus className="mr-1.5 size-4" />New invoice</Button>}
      />

      {/* Stats */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
          <p className="text-sm text-emerald-700">Paid</p>
          <p className="text-2xl font-bold text-emerald-800">${totalPaid.toLocaleString()}</p>
        </div>
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
          <p className="text-sm text-amber-700">Pending</p>
          <p className="text-2xl font-bold text-amber-800">${totalPending.toLocaleString()}</p>
        </div>
        <div className="rounded-xl border border-red-200 bg-red-50 p-4">
          <p className="text-sm text-red-700">Overdue</p>
          <p className="text-2xl font-bold text-red-800">${totalOverdue.toLocaleString()}</p>
        </div>
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input className="pl-9" placeholder="Search invoices…" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      <Tabs defaultValue="all">
        <TabsList>
          <TabsTrigger value="all">All ({invoices.length})</TabsTrigger>
          <TabsTrigger value="paid">Paid</TabsTrigger>
          <TabsTrigger value="sent">Sent</TabsTrigger>
          <TabsTrigger value="overdue">Overdue</TabsTrigger>
        </TabsList>
        {(['all', 'paid', 'sent', 'overdue'] as const).map((tab) => {
          const items = tab === 'all' ? filtered : filtered.filter((i) => i.status === tab);
          return (
            <TabsContent key={tab} value={tab} className="mt-4">
              {isLoading ? (
                <div className="space-y-3">
                  <Skeleton className="h-16 w-full" />
                  <Skeleton className="h-16 w-full" />
                </div>
              ) : items.length === 0 ? (
                <EmptyState icon={<FileText className="size-6" />} title="No invoices" description="No invoices in this category." />
              ) : (
                <div className="rounded-xl border bg-card divide-y">
                  {items.map((inv) => (
                    <div key={inv.id} className="flex items-center gap-4 p-4">
                      <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10">
                        <FileText className="size-4 text-primary" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium">{inv.invoiceNumber}</p>
                        <p className="text-xs text-muted-foreground">{inv.clientName}</p>
                      </div>
                      <div className="text-right shrink-0 space-y-0.5">
                        <p className="font-semibold">${(inv.total || 0).toLocaleString()}</p>
                        <p className="text-xs text-muted-foreground">Due {inv.dueDate ? format(new Date(inv.dueDate), 'd MMM yyyy') : 'N/A'}</p>
                      </div>
                      <StatusBadge status={inv.status} />
                      
                      <div className="flex items-center gap-2">
                        {inv.status === 'draft' && (
                          <Button size="sm" variant="outline" onClick={() => handleAction(inv.id, 'send')}>Send</Button>
                        )}
                        {inv.status === 'sent' && (
                          <Button size="sm" variant="outline" onClick={() => handleAction(inv.id, 'paid')}>Mark Paid</Button>
                        )}
                        <IconButton tooltip="Delete invoice" variant="destructive" onClick={() => handleAction(inv.id, 'delete')}>
                          <XCircle className="size-4" />
                        </IconButton>
                        <IconButton tooltip="Download invoice" onClick={() => toast.info('Download coming soon')}>
                          <Download className="size-4" />
                        </IconButton>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </TabsContent>
          );
        })}
      </Tabs>

      <FormSheet
        open={open}
        onOpenChange={setOpen}
        title="New Invoice"
        onSave={handleCreate}
        saving={saving}
        saveLabel="Create invoice"
      >
        <div className="space-y-4 py-2">
          <div className="space-y-1.5"><Label>Client name *</Label><Input placeholder="Client or company name" value={form.clientName} onChange={(e) => setForm((f) => ({ ...f, clientName: e.target.value }))} /></div>
          <div className="space-y-1.5"><Label>Amount ($) *</Label><Input type="number" min="0" step="0.01" placeholder="0.00" value={form.amount} onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))} /></div>
          <div className="space-y-1.5"><Label>Due date</Label><Input type="date" value={form.due_date} onChange={(e) => setForm((f) => ({ ...f, due_date: e.target.value }))} /></div>
        </div>
      </FormSheet>
    </div>
  );
}
