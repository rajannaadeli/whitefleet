import { TrendingUp, TrendingDown, Info } from 'lucide-react';
import { PageHeader } from '@/components/shared/page-header';
import { useCompany } from '@/hooks/use-company';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { useAuth } from '@/hooks/use-auth';
import { useApiQuery } from '@/hooks/use-api';
import { Skeleton } from '@/components/ui/skeleton';
import type { Expense, Invoice } from '@/types';

interface FinanceSummary {
  totalIncome: number;
  totalExpenses: number;
}

export function BalanceSheetPage() {
  const { api } = useAuth();
  const { companyName } = useCompany();

  const { data: summaryData, loading: loading1 } = useApiQuery<{ data: FinanceSummary }>(api, '/api/finance/summary');
  const { data: expensesData, loading: loading2 } = useApiQuery<{ data: Expense[] }>(api, '/api/finance/expenses');
  const { data: invoicesData, loading: loading3 } = useApiQuery<{ data: Invoice[] }>(api, '/api/finance/invoices');

  const isLoading = loading1 || loading2 || loading3;

  const totalIncome = summaryData?.data?.totalIncome || 0;
  const totalApprovedExpenses = summaryData?.data?.totalExpenses || 0;
  const cash = Math.max(0, totalIncome - totalApprovedExpenses);

  const pendingInvoices = (invoicesData?.data || []).filter(i => i.status === 'sent' || i.status === 'overdue').reduce((s, i) => s + (i.total || 0), 0);
  const receivables = pendingInvoices;

  const ASSETS = [
    { label: 'Cash & Bank', value: cash },
    { label: 'Accounts Receivable', value: receivables },
  ];

  const pendingExpenses = (expensesData?.data || []).filter(e => e.status === 'pending').reduce((s, e) => s + e.amount, 0);

  const LIABILITIES = [
    { label: 'Accounts Payable (Pending Expenses)', value: pendingExpenses },
  ];

  const totalAssets = ASSETS.reduce((s, a) => s + a.value, 0);
  const totalLiabilities = LIABILITIES.reduce((s, l) => s + l.value, 0);
  const equity = totalAssets - totalLiabilities;

  return (
    <div className="space-y-6">
      <PageHeader title="Balance Sheet" description={`Financial position for ${companyName}`} />

      {/* Summary */}
      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-3">
          <Skeleton className="h-28 w-full rounded-xl" />
          <Skeleton className="h-28 w-full rounded-xl" />
          <Skeleton className="h-28 w-full rounded-xl" />
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
            <p className="text-sm font-medium text-emerald-700">Total Assets</p>
            <p className="mt-1 text-3xl font-bold text-emerald-800">${totalAssets.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
          </div>
          <div className="rounded-xl border border-red-200 bg-red-50 p-4">
            <p className="text-sm font-medium text-red-700">Total Liabilities</p>
            <p className="mt-1 text-3xl font-bold text-red-800">${totalLiabilities.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
          </div>
          <div className="rounded-xl border border-primary/20 bg-primary/5 p-4">
            <p className="text-sm font-medium text-primary">Net Equity</p>
            <p className="mt-1 text-3xl font-bold">${equity.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
          </div>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Assets */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base text-emerald-700">
              <TrendingUp className="size-4" />Assets
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {ASSETS.map((a) => (
                <div key={a.label} className="flex items-center justify-between">
                  <span className="text-sm">{a.label}</span>
                  <span className="font-semibold tabular-nums">${a.value.toLocaleString()}</span>
                </div>
              ))}
              <Separator />
              <div className="flex items-center justify-between font-semibold">
                <span>Total Assets</span>
                <span className="text-emerald-700">${totalAssets.toLocaleString()}</span>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Liabilities & Equity */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base text-red-700">
              <TrendingDown className="size-4" />Liabilities & Equity
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {LIABILITIES.map((l) => (
                <div key={l.label} className="flex items-center justify-between">
                  <span className="text-sm">{l.label}</span>
                  <span className="font-semibold tabular-nums">${l.value.toLocaleString()}</span>
                </div>
              ))}
              <Separator />
              <div className="flex items-center justify-between text-sm">
                <span>Total Liabilities</span>
                <span className="font-semibold text-red-700">${totalLiabilities.toLocaleString()}</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span>Owner's Equity</span>
                <span className="font-semibold text-primary">${equity.toLocaleString()}</span>
              </div>
              <Separator />
              <div className="flex items-center justify-between font-semibold">
                <span>Total L + E</span>
                <span>${totalAssets.toLocaleString()}</span>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="flex gap-3 rounded-xl border border-blue-200 bg-blue-50 p-4">
        <Info className="mt-0.5 size-5 shrink-0 text-blue-600" />
        <p className="text-sm text-blue-700">This balance sheet aggregates assets and liabilities from recorded expenses, income, and invoices in the system.</p>
      </div>
    </div>
  );
}
