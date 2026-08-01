import { TrendingUp, Users, Clock, Download, Calendar } from 'lucide-react';
import { format, subMonths } from 'date-fns';
import { PageHeader } from '@/components/shared/page-header';
import { useApiQuery } from '@/hooks/use-api';
import { useAuth } from '@/hooks/use-auth';
import { useCompany } from '@/hooks/use-company';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { StatCard } from '@/components/shared/stat-card';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  LineChart, Line, Legend,
} from 'recharts';

const now = new Date();

const ATTENDANCE_DATA = Array.from({ length: 6 }, (_, i) => ({
  month: format(subMonths(now, 5 - i), 'MMM'),
  present: Math.round(85 + Math.random() * 12),
  absent: Math.round(3 + Math.random() * 8),
  late: Math.round(2 + Math.random() * 5),
}));

const HEADCOUNT_DATA = Array.from({ length: 6 }, (_, i) => ({
  month: format(subMonths(now, 5 - i), 'MMM'),
  fullTime: Math.round(18 + i),
  partTime: Math.round(8 + Math.random() * 4),
  contractor: Math.round(3 + Math.random() * 3),
}));

const PNL_DATA = Array.from({ length: 6 }, (_, i) => {
  const m = format(subMonths(now, 5 - i), 'MMM');
  const revenue = Math.round(50000 + Math.random() * 20000);
  const expenses = Math.round(30000 + Math.random() * 15000);
  return { month: m, revenue, expenses, profit: revenue - expenses };
});

interface WorkContextStats {
  attendance?: Array<{ check_in_time?: string | null; check_out_time?: string | null }>;
}

export function ReportsPage() {
  const { api } = useAuth();
  const { companyName } = useCompany();

  const { data: ctx } = useApiQuery<WorkContextStats>(api, '/api/auth/employee-work-context');
  const attendance = ctx?.attendance ?? [];
  const totalDays = attendance.length;
  const presentDays = attendance.filter((a) => a.check_in_time).length;
  const attendanceRate = totalDays > 0 ? Math.round((presentDays / totalDays) * 100) : 0;

  const avgHours = attendance.reduce((sum, a) => {
    if (!a.check_in_time || !a.check_out_time) return sum;
    return sum + (new Date(a.check_out_time).getTime() - new Date(a.check_in_time).getTime()) / 3600000;
  }, 0) / Math.max(presentDays, 1);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports"
        description={`Analytics and insights for ${companyName}`}
        action={<Button size="sm" variant="outline"><Download className="mr-1.5 size-4" />Export</Button>}
      />

      {/* KPI cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard title="Attendance Rate" value={`${attendanceRate}%`} icon={<TrendingUp className="size-5" />} description="Your personal rate" loading={false} />
        <StatCard title="Days Recorded" value={totalDays} icon={<Calendar className="size-5" />} description="Total attendance days" loading={false} />
        <StatCard title="Avg Hours/Day" value={`${avgHours.toFixed(1)}h`} icon={<Clock className="size-5" />} description="Average worked hours" loading={false} />
        <StatCard title="Active Staff" value="31" icon={<Users className="size-5" />} description="Full-time + part-time" loading={false} />
      </div>

      {/* Attendance bar chart */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between flex-wrap gap-2">
            <CardTitle className="text-base">Attendance Overview (6 months)</CardTitle>
            <Button size="sm" variant="outline" className="text-xs"><Download className="mr-1.5 size-3" />CSV</Button>
          </div>
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={ATTENDANCE_DATA} margin={{ top: 4, right: 4, left: -20, bottom: 0 }} barGap={4}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="month" tick={{ fontSize: 12 }} tickLine={false} axisLine={false} />
              <YAxis tick={{ fontSize: 12 }} tickLine={false} axisLine={false} />
              <Tooltip contentStyle={{ borderRadius: 8, border: '1px solid var(--border)', background: 'var(--card)' }} />
              <Legend formatter={(v) => <span className="text-xs capitalize">{v}</span>} />
              <Bar dataKey="present" fill="#10b981" radius={[4, 4, 0, 0]} name="Present" />
              <Bar dataKey="late" fill="#f59e0b" radius={[4, 4, 0, 0]} name="Late" />
              <Bar dataKey="absent" fill="#ef4444" radius={[4, 4, 0, 0]} name="Absent" />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* Headcount trend */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Headcount Trend (6 months)</CardTitle>
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={220}>
            <LineChart data={HEADCOUNT_DATA} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="month" tick={{ fontSize: 12 }} tickLine={false} axisLine={false} />
              <YAxis tick={{ fontSize: 12 }} tickLine={false} axisLine={false} />
              <Tooltip contentStyle={{ borderRadius: 8, border: '1px solid var(--border)', background: 'var(--card)' }} />
              <Legend formatter={(v) => <span className="text-xs capitalize">{v}</span>} />
              <Line type="monotone" dataKey="fullTime" stroke="#6366f1" strokeWidth={2} dot={false} name="Full-time" />
              <Line type="monotone" dataKey="partTime" stroke="#f59e0b" strokeWidth={2} dot={false} name="Part-time" />
              <Line type="monotone" dataKey="contractor" stroke="#10b981" strokeWidth={2} dot={false} name="Contractor" />
            </LineChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* P&L Summary */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between flex-wrap gap-2">
            <CardTitle className="text-base">Profit & Loss Summary</CardTitle>
            <Button size="sm" variant="outline" className="text-xs"><Download className="mr-1.5 size-3" />CSV</Button>
          </div>
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={220}>
            <LineChart data={PNL_DATA} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="month" tick={{ fontSize: 12 }} tickLine={false} axisLine={false} />
              <YAxis tick={{ fontSize: 12 }} tickLine={false} axisLine={false} tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`} />
              <Tooltip contentStyle={{ borderRadius: 8, border: '1px solid var(--border)', background: 'var(--card)' }} formatter={(v: any) => [`$${(v as number).toLocaleString()}`, '']} />
              <Legend formatter={(v) => <span className="text-xs capitalize">{v}</span>} />
              <Line type="monotone" dataKey="revenue" stroke="#10b981" strokeWidth={2} name="Revenue" />
              <Line type="monotone" dataKey="expenses" stroke="#ef4444" strokeWidth={2} name="Expenses" />
              <Line type="monotone" dataKey="profit" stroke="#3b82f6" strokeWidth={2} name="Net Profit" />
            </LineChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* Quick report links */}
      <Card>
        <CardHeader><CardTitle className="text-base">Quick Reports</CardTitle></CardHeader>
        <CardContent>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {[
              { title: 'Profit & Loss Statement', desc: 'Monthly P&L summary', icon: '📈' },
              { title: 'Attendance Report', desc: 'Daily/monthly attendance summary', icon: '📅' },
              { title: 'Payroll Summary', desc: 'Pay run overview and totals', icon: '💰' },
              { title: 'Leave Report', desc: 'Leave balances and trends', icon: '🏖️' },
              { title: 'Training Completion', desc: 'Module completion rates', icon: '🎓' },
              { title: 'Document Compliance', desc: 'Missing/expiring documents', icon: '📋' },
              { title: 'Inventory Report', desc: 'Stock levels and assignments', icon: '📦' },
            ].map((r) => (
              <button
                key={r.title}
                className="flex items-start gap-3 rounded-lg border p-3 text-left transition-colors hover:bg-muted/50"
                onClick={() => { /* future: generate/download report */ }}
              >
                <span className="text-2xl">{r.icon}</span>
                <div>
                  <p className="text-sm font-medium">{r.title}</p>
                  <p className="text-xs text-muted-foreground">{r.desc}</p>
                </div>
              </button>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
