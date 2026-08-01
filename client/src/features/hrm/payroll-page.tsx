import { useState } from 'react';
import { format, subDays } from 'date-fns';
import { useAuth } from '@/hooks/use-auth';
import { useCompany } from '@/hooks/use-company';
import { useApiQuery } from '@/hooks/use-api';
import { PageHeader } from '@/components/shared/page-header';
import { StatCard } from '@/components/shared/stat-card';
import { DataTable, type Column } from '@/components/shared/data-table';
import { EmptyState } from '@/components/shared/empty-state';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DollarSign, Users, TrendingUp, Clock, FileText } from 'lucide-react';

interface FinancialDetails {
  bank_name?: string | null;
  account_number?: string | null;
  bsb?: string | null;
  tfn?: string | null;
  super_fund?: string | null;
  pay_rate?: number | null;
  pay_type?: string | null;
}

interface PayrollSummaryRecord {
  userId: string;
  name: string;
  email: string | null;
  totalHours: number;
  shiftCount: number;
  payRate: number | null;
  payType: string | null;
  grossEstimate: number | null;
}

function exportTimesheetsCsv(records: PayrollSummaryRecord[], from: string, to: string) {
  const esc = (v: string | number | null) => {
    const s = String(v ?? '');
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const header = ['Employee', 'Email', 'Completed Shifts', 'Total Hours', 'Period From', 'Period To'];
  const rows = records.map((r) => [esc(r.name), esc(r.email), r.shiftCount, r.totalHours.toFixed(2), from, to]);
  const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `timesheets_${from}_to_${to}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function PayrollPage() {
  const { api } = useAuth();
  const { role } = useCompany();
  // payroll-summary is admin-only on the server; accountants share the route but
  // only see their own details until server access is widened.
  const canManagePayroll = role === 'admin';

  const [fromDate, setFromDate] = useState(() => format(subDays(new Date(), 14), 'yyyy-MM-dd'));
  const [toDate, setToDate] = useState(() => format(new Date(), 'yyyy-MM-dd'));

  // Queries — api-client unwraps the { success, data } envelope to the bare array
  const { data: financials, loading: financialsLoading } = useApiQuery<FinancialDetails>(
    api!,
    '/api/auth/employee-financial-details',
  );

  const { data: summaryData, loading: summaryLoading } = useApiQuery<PayrollSummaryRecord[]>(
    api!,
    canManagePayroll ? `/api/auth/payroll-summary?from=${fromDate}&to=${toDate}` : null,
  );

  const summaryRecords = Array.isArray(summaryData) ? summaryData : [];

  const summaryColumns: Column<PayrollSummaryRecord>[] = [
    { key: 'name', header: 'Employee', cell: (r) => <div className="font-medium">{r.name}</div> },
    { key: 'email', header: 'Email', cell: (r) => <span className="text-sm text-muted-foreground">{r.email ?? '—'}</span> },
    { key: 'shifts', header: 'Shifts', cell: (r) => String(r.shiftCount) },
    {
      key: 'hours', header: 'Total Hours',
      cell: (r) => <span className="font-semibold tabular-nums">{r.totalHours.toFixed(2)}</span>,
    },
  ];

  const renderMyDetails = () => (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard
          title="Pay Rate"
          value={financials?.pay_rate ? `$${financials.pay_rate.toFixed(2)}` : '—'}
          icon={<DollarSign className="size-5" />}
          description={financials?.pay_type ? `Per ${financials.pay_type}` : 'Not set'}
          loading={financialsLoading}
        />
        <StatCard
          title="Pay Type"
          value={financials?.pay_type ?? '—'}
          icon={<TrendingUp className="size-5" />}
          description="Employment compensation type"
          loading={financialsLoading}
        />
        <StatCard
          title="Super Fund"
          value={financials?.super_fund ?? '—'}
          icon={<Users className="size-5" />}
          description="Superannuation fund"
          loading={financialsLoading}
        />
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base">Bank & Tax Details</CardTitle></CardHeader>
        <CardContent>
          {financialsLoading ? (
            <div className="grid gap-4 sm:grid-cols-2">
              {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {[
                { label: 'Bank Name', value: financials?.bank_name },
                { label: 'BSB', value: financials?.bsb },
                { label: 'Account Number', value: financials?.account_number },
                { label: 'TFN', value: financials?.tfn ? '••••••• (on file)' : 'Not provided' },
              ].map(({ label, value }) => (
                <div key={label} className="rounded-lg border p-4">
                  <p className="text-xs text-muted-foreground">{label}</p>
                  <p className="mt-1 font-medium">{value ?? '—'}</p>
                </div>
              ))}
            </div>
          )}
          {!financialsLoading && !financials?.bank_name && (
            <p className="mt-4 text-sm text-muted-foreground bg-muted p-3 rounded-md">
              No financial details on file. Contact your administrator to update your bank and tax information.
            </p>
          )}
        </CardContent>
      </Card>

      <Card className="border-blue-200 bg-blue-50">
        <CardContent className="pt-5">
          <div className="flex items-start gap-3">
            <FileText className="mt-0.5 size-5 shrink-0 text-blue-600" />
            <div>
              <p className="font-medium text-blue-900">Payslips Integration</p>
              <p className="mt-1 text-sm text-blue-800">
                Payslips and official tax summaries are generated through your company's payroll provider (e.g. Xero, MYOB) and emailed directly to you.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Timesheets & Payroll"
        description="Review logged hours per worker and export timesheets for your payroll provider."
      />

      {canManagePayroll ? (
        <Tabs defaultValue="summary" className="w-full">
          <TabsList className="mb-4">
            <TabsTrigger value="summary">Team Summary</TabsTrigger>
            <TabsTrigger value="details">My Details</TabsTrigger>
          </TabsList>

          <TabsContent value="summary" className="space-y-4">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
              <div className="flex items-center gap-2">
                <Input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="w-40" />
                <span className="text-muted-foreground text-sm">to</span>
                <Input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="w-40" />
              </div>
              <Button
                variant="secondary"
                disabled={summaryLoading || summaryRecords.length === 0}
                onClick={() => exportTimesheetsCsv(summaryRecords, fromDate, toDate)}
              >
                <DollarSign className="mr-2 size-4" />Export Timesheets (CSV)
              </Button>
            </div>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-lg border bg-card px-4 py-2.5">
              {[
                { label: 'Active Employees', value: summaryRecords.length, color: 'text-foreground' },
                { label: 'Total Logged Hours', value: summaryRecords.reduce((s, r) => s + r.totalHours, 0).toFixed(1), color: 'text-blue-600' },
                { label: 'Completed Shifts', value: summaryRecords.reduce((s, r) => s + r.shiftCount, 0), color: 'text-foreground' },
              ].map(({ label, value, color }) => (
                <div key={label} className="flex items-baseline gap-1.5">
                  <span className="text-xs text-muted-foreground">{label}</span>
                  <span className={`text-sm font-semibold tabular-nums ${color}`}>{value}</span>
                </div>
              ))}
            </div>

            <div className="rounded-xl border bg-card p-4">
              <DataTable
                columns={summaryColumns}
                data={summaryRecords}
                loading={summaryLoading}
                searchable
                searchKeys={['name', 'email'] as any}
                searchPlaceholder="Search employees..."
                rowKey={(r) => r.userId}
                emptyState={<EmptyState title="No attendance data" description="No shifts were logged during this period." icon={<Clock className="size-6" />} />}
              />
            </div>

            <p className="text-xs text-muted-foreground text-center">
              Raw hours from check-in to check-out. Break deductions and award rates are processed in your external payroll system.
            </p>
          </TabsContent>

          <TabsContent value="details">
            {renderMyDetails()}
          </TabsContent>
        </Tabs>
      ) : (
        renderMyDetails()
      )}
    </div>
  );
}
