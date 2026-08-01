import { ArrowRightLeft, TrendingUp, TrendingDown, Info } from 'lucide-react';
import { format, subMonths } from 'date-fns';
import { PageHeader } from '@/components/shared/page-header';
import { useCompany } from '@/hooks/use-company';
import { useAuth } from '@/hooks/use-auth';
import { useApiQuery } from '@/hooks/use-api';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend,
} from 'recharts';
import type { Expense, Income } from '@/types';

export function CashFlowPage() {
  const { api } = useAuth();
  const { companyName } = useCompany();

  const { data: incomeData, loading: loading1 } = useApiQuery<{ data: Income[] }>(api, '/api/finance/income');
  const { data: expensesData, loading: loading2 } = useApiQuery<{ data: Expense[] }>(api, '/api/finance/expenses');

  const isLoading = loading1 || loading2;

  const income = incomeData?.data || [];
  const expenses = (expensesData?.data || []).filter(e => e.status === 'approved');

  // Compute transactions
  const transactions = [
    ...income.map(i => ({
      id: `inc_${i.id}`,
      description: i.source || i.category || 'Income',
      type: 'inflow',
      amount: i.amount,
      date: new Date(i.date)
    })),
    ...expenses.map(e => ({
      id: `exp_${e.id}`,
      description: e.description || e.category || 'Expense',
      type: 'outflow',
      amount: e.amount,
      date: new Date(e.date)
    }))
  ].sort((a, b) => b.date.getTime() - a.date.getTime());

  // Compute 6 months data
  const now = new Date();
  const monthlyData = Array.from({ length: 6 }, (_, i) => {
    const mDate = subMonths(now, 5 - i);
    const m = mDate.getMonth();
    const y = mDate.getFullYear();
    
    const inflow = income.filter(inc => {
      const d = new Date(inc.date);
      return d.getMonth() === m && d.getFullYear() === y;
    }).reduce((s, inc) => s + inc.amount, 0);

    const outflow = expenses.filter(exp => {
      const d = new Date(exp.date);
      return d.getMonth() === m && d.getFullYear() === y;
    }).reduce((s, exp) => s + exp.amount, 0);

    return { month: format(mDate, 'MMM'), inflow, outflow, net: inflow - outflow };
  });

  const totalInflow = monthlyData.reduce((s, d) => s + d.inflow, 0);
  const totalOutflow = monthlyData.reduce((s, d) => s + d.outflow, 0);
  const netCash = totalInflow - totalOutflow;

  return (
    <div className="space-y-6">
      <PageHeader title="Cash Flow" description={`6-month cash flow overview for ${companyName}`} />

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
            <p className="text-sm font-medium text-emerald-700 flex items-center gap-1"><TrendingUp className="size-4" />Total Inflow</p>
            <p className="mt-1 text-3xl font-bold text-emerald-800">${totalInflow.toLocaleString()}</p>
          </div>
          <div className="rounded-xl border border-red-200 bg-red-50 p-4">
            <p className="text-sm font-medium text-red-700 flex items-center gap-1"><TrendingDown className="size-4" />Total Outflow</p>
            <p className="mt-1 text-3xl font-bold text-red-800">${totalOutflow.toLocaleString()}</p>
          </div>
          <div className={`rounded-xl border p-4 ${netCash >= 0 ? 'border-primary/20 bg-primary/5' : 'border-red-200 bg-red-50'}`}>
            <p className="text-sm font-medium text-muted-foreground flex items-center gap-1"><ArrowRightLeft className="size-4" />Net Cash Flow</p>
            <p className={`mt-1 text-3xl font-bold ${netCash >= 0 ? 'text-primary' : 'text-red-700'}`}>${netCash.toLocaleString()}</p>
          </div>
        </div>
      )}

      {/* Bar chart */}
      <Card>
        <CardHeader><CardTitle className="text-base">Monthly Cash Flow</CardTitle></CardHeader>
        <CardContent>
          {isLoading ? (
            <Skeleton className="h-[220px] w-full" />
          ) : (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={monthlyData} margin={{ top: 4, right: 4, left: -20, bottom: 0 }} barGap={4}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="month" tick={{ fontSize: 12 }} tickLine={false} axisLine={false} />
              <YAxis tick={{ fontSize: 12 }} tickLine={false} axisLine={false} tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`} />
              <Tooltip contentStyle={{ borderRadius: 8, border: '1px solid var(--border)', background: 'var(--card)' }} formatter={(v: any) => [`$${(v as number).toLocaleString()}`, '']} />
              <Legend formatter={(v) => <span className="text-xs capitalize">{v}</span>} />
              <Bar dataKey="inflow" fill="#10b981" radius={[4, 4, 0, 0]} name="Inflow" />
              <Bar dataKey="outflow" fill="#ef4444" radius={[4, 4, 0, 0]} name="Outflow" />
            </BarChart>
          </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      {/* Recent transactions */}
      <Card>
        <CardHeader><CardTitle className="text-base">Recent Transactions</CardTitle></CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-2">
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-16 w-full" />
            </div>
          ) : transactions.length === 0 ? (
            <div className="flex h-32 items-center justify-center text-sm text-muted-foreground">No recent transactions</div>
          ) : (
            <div className="space-y-2">
              {transactions.slice(0, 15).map((tx) => (
              <div key={tx.id} className="flex items-center justify-between rounded-lg border p-3">
                <div className="flex items-center gap-3">
                  <div className={`flex size-8 items-center justify-center rounded-full ${tx.type === 'inflow' ? 'bg-emerald-100' : 'bg-red-100'}`}>
                    {tx.type === 'inflow' ? <TrendingUp className="size-4 text-emerald-600" /> : <TrendingDown className="size-4 text-red-600" />}
                  </div>
                  <div>
                    <p className="text-sm font-medium">{tx.description}</p>
                    <p className="text-xs text-muted-foreground">{format(tx.date, 'd MMM yyyy')}</p>
                  </div>
                </div>
                <span className={`font-semibold tabular-nums ${tx.type === 'inflow' ? 'text-emerald-700' : 'text-red-700'}`}>
                  {tx.type === 'inflow' ? '+' : '-'}${tx.amount.toLocaleString()}
                </span>
              </div>
            ))}
          </div>
          )}
        </CardContent>
      </Card>

      <div className="flex gap-3 rounded-xl border border-blue-200 bg-blue-50 p-4">
        <Info className="mt-0.5 size-5 shrink-0 text-blue-600" />
        <p className="text-sm text-blue-700">Cash flow aggregates your recorded income and approved expenses to provide a live view of your company's liquidity.</p>
      </div>
    </div>
  );
}
