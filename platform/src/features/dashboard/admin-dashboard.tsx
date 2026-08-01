import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  Building2, Users, TrendingUp, Clock, CheckCircle2, BarChart3,
  ArrowRight, ShieldCheck, FileText
} from 'lucide-react';
import { format } from 'date-fns';
import { useAuth } from '@/hooks/use-auth';
import { useApiQuery } from '@/hooks/use-api';
import { usePlatformSession } from '@/hooks/use-platform-session';
import { StatCard } from '@/components/shared/stat-card';
import { BillingBadge, RegistrationBadge } from '@/components/shared/status-badge';
import { ButtonLink } from '@/components/shared/button-link';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { ROUTES } from '@/lib/constants';
import type { Company } from '@/types';
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from '@/components/ui/chart';
import { Bar, BarChart, XAxis, YAxis, Cell } from 'recharts';

function fmt(d: string | null | undefined) {
  if (!d) return '—';
  try { return format(new Date(d), 'dd MMM'); } catch { return '—'; }
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MOCK_WEEKLY = WEEKDAYS.map((day, i) => ({ day, value: [4, 7, 5, 9, 6, 8, 5][i] }));
const CHART_CONFIG = { value: { label: 'Companies', color: 'hsl(var(--primary))' } };

export function AdminDashboard() {
  const { api, user } = useAuth();
  const { email } = usePlatformSession();

  const displayName = user?.user_metadata?.full_name
    || (user?.email ?? email).split('@')[0]
    || 'Admin';

  const { data, loading } = useApiQuery<{ items: Company[]; total: number }>(
    api,
    '/api/platform/companies?take=8&skip=0&exclude_pending_registration=1',
  );

  const { data: pendingData } = useApiQuery<{ items: Company[] }>(
    api,
    '/api/platform/companies?registration_approval_status=pending_review&take=50',
  );

  const items: Company[] = useMemo(() => data?.items ?? [], [data]);
  const total = data?.total ?? 0;
  const pendingCount = pendingData?.items?.length ?? 0;

  const stats = useMemo(() => ({
    total,
    active: items.filter((c) => c.billing_status === 'active').length,
    pending: pendingCount,
    locations: new Set(items.map((c) => c.suburb).filter(Boolean)).size,
  }), [total, items, pendingCount]);

  return (
    <div className="space-y-6">
      {/* Welcome header */}
      <div className="rounded-xl border bg-gradient-to-r from-primary/5 to-primary/10 p-6">
        <h1 className="font-heading text-2xl font-bold">
          Welcome back, <span className="text-primary">{displayName}</span> 👋
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {loading ? 'Loading platform overview…' : (
            <>You have <strong className="text-foreground">{total.toLocaleString()}</strong> companies on the platform.</>
          )}
        </p>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          title="Total Companies"
          value={total.toLocaleString()}
          icon={<Building2 className="size-5" />}
          loading={loading}
          trend={{ label: '+19%', positive: true }}
        />
        <StatCard
          title="Active Subscriptions"
          value={stats.active}
          icon={<TrendingUp className="size-5" />}
          loading={loading}
          trend={{ label: '+6%', positive: true }}
        />
        <StatCard
          title="Pending Approvals"
          value={stats.pending}
          icon={<Clock className="size-5" />}
          loading={loading}
          trend={stats.pending > 0 ? { label: 'Action needed', positive: false } : undefined}
        />
        <StatCard
          title="Unique Locations"
          value={stats.locations}
          icon={<Users className="size-5" />}
          loading={loading}
        />
      </div>

      {/* Charts + Recent companies */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Weekly registrations chart */}
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Weekly Activity</CardTitle>
              <p className="text-sm text-muted-foreground mt-0.5">Simulated daily company registrations (last 7 days)</p>
            </div>
            <BarChart3 className="size-5 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <ChartContainer config={CHART_CONFIG} className="h-[200px] w-full">
              <BarChart data={MOCK_WEEKLY} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
                <XAxis dataKey="day" tick={{ fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 12 }} />
                <ChartTooltip content={<ChartTooltipContent />} />
                <Bar dataKey="value" radius={[6, 6, 0, 0]} fill="var(--color-value)">
                  {MOCK_WEEKLY.map((_, i) => (
                    <Cell key={i} fillOpacity={i === 3 ? 1 : 0.65} />
                  ))}
                </Bar>
              </BarChart>
            </ChartContainer>
          </CardContent>
        </Card>

        {/* Quick links */}
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle className="text-sm">Quick Actions</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {[
                { label: 'Review Approvals', href: ROUTES.companiesApprovals, icon: CheckCircle2, badge: pendingCount > 0 ? String(pendingCount) : undefined, badgeColor: 'destructive' as const },
                { label: 'View All Companies', href: ROUTES.companies, icon: Building2 },
                { label: 'Documents', href: ROUTES.documents, icon: FileText },
                { label: 'Role Templates', href: ROUTES.roleTemplates, icon: ShieldCheck },
                { label: 'Audit Log', href: ROUTES.audit, icon: BarChart3 },
              ].map((item) => (
                <Link
                  key={item.href}
                  to={item.href}
                  className="flex items-center justify-between rounded-lg px-3 py-2 text-sm transition-colors hover:bg-accent"
                >
                  <div className="flex items-center gap-2.5">
                    <item.icon className="size-4 text-muted-foreground" />
                    {item.label}
                  </div>
                  <div className="flex items-center gap-2">
                    {item.badge && (
                      <Badge variant={item.badgeColor ?? 'secondary'} className="text-xs px-1.5 py-0">
                        {item.badge}
                      </Badge>
                    )}
                    <ArrowRight className="size-3.5 text-muted-foreground" />
                  </div>
                </Link>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Recent Companies */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Recent Companies</CardTitle>
          <ButtonLink to={ROUTES.companies} variant="outline" size="sm">
            View all <ArrowRight className="ml-1 size-3.5" />
          </ButtonLink>
        </CardHeader>
        <CardContent className="p-0">
          {loading ? (
            <div className="space-y-3 p-4">
              {[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-12 w-full" />)}
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead className="border-b">
                <tr>
                  {['Company', 'Location', 'Created', 'Registration', 'Billing'].map((h) => (
                    <th key={h} className="px-4 py-3 text-left text-xs font-medium text-muted-foreground">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {items.length === 0 ? (
                  <tr><td colSpan={5} className="px-4 py-10 text-center text-muted-foreground">No companies yet</td></tr>
                ) : items.map((c) => (
                  <tr key={c.id} className="border-b last:border-0 hover:bg-muted/50">
                    <td className="px-4 py-3">
                      <Link to={ROUTES.companyDetail(c.id)} className="font-medium hover:text-primary hover:underline">
                        {c.name}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">{c.suburb || '—'}</td>
                    <td className="px-4 py-3 text-muted-foreground">{fmt(c.created_at)}</td>
                    <td className="px-4 py-3"><RegistrationBadge status={c.registration_approval_status} /></td>
                    <td className="px-4 py-3"><BillingBadge status={c.billing_status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
