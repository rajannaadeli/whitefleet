import { TrendingUp, TrendingDown, Landmark } from 'lucide-react';
import { PageHeader } from '@/components/shared/page-header';
import { useApiQuery } from '@/hooks/use-api';
import { useAuth } from '@/hooks/use-auth';
import { useCompany } from '@/hooks/use-company';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { StatCard } from '@/components/shared/stat-card';
import {
  PieChart as RePieChart, Pie, Cell, Legend, Tooltip, ResponsiveContainer,
  BarChart, Bar, XAxis, YAxis, CartesianGrid
} from 'recharts';

interface FinanceSummary {
  totalIncome: number;
  totalExpenses: number;
  netProfit: number;
  expensesByCategory: Record<string, number>;
  incomeBySource: Record<string, number>;
}

const COLORS = ['#6366f1', '#f59e0b', '#10b981', '#8b5cf6', '#ef4444', '#3b82f6', '#ec4899'];

export function AccountsPage() {
  const { api } = useAuth();
  const { companyName } = useCompany();
  
  const { data, loading: isLoading } = useApiQuery<{ data: FinanceSummary }>(api, '/api/finance/summary');
  
  const summary = data?.data || {
    totalIncome: 0,
    totalExpenses: 0,
    netProfit: 0,
    expensesByCategory: {},
    incomeBySource: {},
  };

  const expensesData = Object.entries(summary.expensesByCategory).map(([name, value], i) => ({
    name, value, color: COLORS[i % COLORS.length]
  }));

  const incomeData = Object.entries(summary.incomeBySource).map(([name, value]) => ({
    name, value
  }));

  return (
    <div className="space-y-6">
      <PageHeader title="Accounts" description={`Financial overview for ${companyName}`} />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard title="Total Income" value={`$${summary.totalIncome.toLocaleString()}`} icon={<TrendingUp className="size-5" />} description="All recorded income" loading={isLoading} />
        <StatCard title="Total Expenses" value={`$${summary.totalExpenses.toLocaleString()}`} icon={<TrendingDown className="size-5" />} description="All approved expenses" loading={isLoading} />
        <StatCard title="Net Profit" value={`$${summary.netProfit.toLocaleString()}`} icon={<Landmark className="size-5" />} description="Income - Expenses" loading={isLoading} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Income breakdown */}
        <Card>
          <CardHeader><CardTitle className="text-base">Top Income Sources</CardTitle></CardHeader>
          <CardContent>
            {incomeData.length === 0 ? (
              <div className="flex h-[220px] items-center justify-center text-sm text-muted-foreground">No income data</div>
            ) : (
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={incomeData} layout="vertical" margin={{ top: 0, right: 0, left: 20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                  <XAxis type="number" tickFormatter={(v) => `$${v}`} />
                  <YAxis type="category" dataKey="name" width={80} />
                  <Tooltip formatter={(v: any) => [`$${v}`, '']} />
                  <Bar dataKey="value" fill="#10b981" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        {/* Expense breakdown */}
        <Card>
          <CardHeader><CardTitle className="text-base">Expense Breakdown</CardTitle></CardHeader>
          <CardContent className="flex flex-col items-center">
            {expensesData.length === 0 ? (
              <div className="flex h-[220px] items-center justify-center text-sm text-muted-foreground">No expense data</div>
            ) : (
              <ResponsiveContainer width="100%" height={220}>
                <RePieChart>
                  <Pie data={expensesData} cx="50%" cy="50%" innerRadius={50} outerRadius={80} paddingAngle={3} dataKey="value">
                    {expensesData.map((entry, i) => <Cell key={i} fill={entry.color} />)}
                  </Pie>
                  <Tooltip formatter={(v: any) => [`$${v}`, '']} />
                  <Legend formatter={(v) => <span className="text-xs">{v}</span>} />
                </RePieChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
