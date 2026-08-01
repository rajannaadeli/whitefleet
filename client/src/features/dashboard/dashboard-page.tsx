import { useMemo } from 'react';
import {
  Users, CheckSquare, CalendarOff,
  Clock, UserPlus, Activity, ChevronRight,
  TrendingUp, LogIn, FileText,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { format, formatDistanceToNow, subDays } from 'date-fns';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from 'recharts';
import { PageHeader } from '@/components/shared/page-header';
import { StatCard } from '@/components/shared/stat-card';
import { useApiQuery } from '@/hooks/use-api';
import { useAuth } from '@/hooks/use-auth';
import { useCompany } from '@/hooks/use-company';
import { useRole } from '@/hooks/use-role';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Skeleton } from '@/components/ui/skeleton';
import { ROUTES } from '@/lib/constants';
import { UnassignedWorkersAlert } from '@/components/shared/unassigned-workers-alert';

// ─── Types ────────────────────────────────────────────────────────────────────

interface WorkerToday {
  userId: string;
  name: string;
  email: string;
  profilePhoto: string | null;
  checkInTime: string | null;
  checkOutTime: string | null;
  status: 'clocked_in' | 'completed' | 'not_in';
  durationMinutes: number | null;
}

interface LeaveRequest {
  id: string;
  userId: string;
  userName: string | null;
  leaveTypeName: string | null;
  startDate: string;
  endDate: string;
  totalDays: number | null;
  status: string;
  createdAt: string;
}

interface TaskInstance {
  id: string;
  name: string;
  status: string;
  scheduledAt?: string | null;
  createdAt?: string | null;
  assignees: Array<{ id: string; name: string; profilePhoto: string | null }>;
}

interface TeamMember {
  id: string;
  email: string | null;
  first_name: string | null;
  last_name: string | null;
  user_details?: { profile_photo?: string | null };
}

interface AttendanceRecord {
  id: string;
  userId: string;
  userName: string;
  checkInTime: string | null;
  checkInStatus: string | null;
}

// ─── Quick Actions ─────────────────────────────────────────────────────────────

const QUICK_ACTIONS = [
  { label: 'Add Employee', href: ROUTES.employeeAdd, icon: UserPlus, color: 'bg-blue-50 text-blue-600' },
  { label: 'Attendance', href: ROUTES.attendance, icon: Clock, color: 'bg-amber-50 text-amber-600' },
  { label: 'Leave Requests', href: ROUTES.leavesAdmin, icon: CalendarOff, color: 'bg-purple-50 text-purple-600' },
  { label: "Today's Tasks", href: ROUTES.todayTasks, icon: CheckSquare, color: 'bg-emerald-50 text-emerald-600' },
];

// ─── Recent Employees ─────────────────────────────────────────────────────────

function RecentEmployees({ api, companyId }: { api: ReturnType<typeof useAuth>['api']; companyId: string }) {
  // api-client unwraps the { success, data } envelope to the bare array
  const { data, loading } = useApiQuery<TeamMember[]>(
    api,
    `/api/auth/team-users?companyId=${companyId}&take=5`,
  );
  const navigate = useNavigate();
  const members: TeamMember[] = Array.isArray(data) ? data : [];

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between pb-3">
        <CardTitle className="text-base font-semibold">Recent Employees</CardTitle>
        <Button variant="ghost" size="sm" className="text-xs text-muted-foreground" onClick={() => navigate(ROUTES.employees)}>
          View all <ChevronRight className="ml-1 size-3" />
        </Button>
      </CardHeader>
      <CardContent className="space-y-3">
        {loading
          ? Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="flex items-center gap-3">
                <Skeleton className="size-9 rounded-full" />
                <div className="flex-1 space-y-1">
                  <Skeleton className="h-3.5 w-32" />
                  <Skeleton className="h-3 w-24" />
                </div>
              </div>
            ))
          : members.length === 0
            ? <p className="py-4 text-center text-sm text-muted-foreground">No employees yet.</p>
            : members.slice(0, 5).map((emp) => {
                const fullName = [emp.first_name, emp.last_name].filter(Boolean).join(' ') || emp.email || 'Unknown';
                const initials = fullName.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase();
                return (
                  <div
                    key={String(emp.id)}
                    className="flex cursor-pointer items-center gap-3 rounded-lg p-1 transition-colors hover:bg-muted/50"
                    onClick={() => navigate(ROUTES.employeeDetail(String(emp.id)))}
                  >
                    <Avatar className="size-9">
                      <AvatarImage src={emp.user_details?.profile_photo ?? undefined} />
                      <AvatarFallback className="bg-primary/10 text-primary text-xs">{initials}</AvatarFallback>
                    </Avatar>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{fullName}</p>
                      <p className="truncate text-xs text-muted-foreground">{emp.email ?? '—'}</p>
                    </div>
                    <Badge variant="secondary" className="text-xs shrink-0">Active</Badge>
                  </div>
                );
              })}
      </CardContent>
    </Card>
  );
}

// ─── Activity Feed ─────────────────────────────────────────────────────────────

interface ActivityItem {
  id: string;
  icon: React.ReactNode;
  text: string;
  subtext: string;
  time: string;
  avatar?: string | null;
  initials?: string;
}

function ActivityFeed({ todayWorkers, pendingLeaves, openTasks }: {
  todayWorkers: WorkerToday[];
  pendingLeaves: LeaveRequest[];
  openTasks: TaskInstance[];
}) {
  const items: ActivityItem[] = useMemo(() => {
    const events: ActivityItem[] = [];

    // Clock-in events (workers who clocked in today)
    todayWorkers
      .filter((w) => w.status !== 'not_in' && w.checkInTime)
      .slice(0, 4)
      .forEach((w) => {
        events.push({
          id: `checkin-${w.userId}`,
          icon: <LogIn className="size-4 text-emerald-600" />,
          text: w.name,
          subtext: w.status === 'clocked_in' ? 'Clocked in' : 'Completed shift',
          time: w.checkInTime ? formatDistanceToNow(new Date(w.checkInTime), { addSuffix: true }) : '',
          avatar: w.profilePhoto,
          initials: w.name.split(' ').map((p) => p[0]).join('').slice(0, 2).toUpperCase(),
        });
      });

    // Pending leave requests (most recent)
    pendingLeaves.slice(0, 3).forEach((lr) => {
      events.push({
        id: `leave-${lr.id}`,
        icon: <CalendarOff className="size-4 text-purple-600" />,
        text: lr.userName ?? 'Employee',
        subtext: `Requested ${lr.totalDays ?? 1} day${(lr.totalDays ?? 1) !== 1 ? 's' : ''} leave${lr.leaveTypeName ? ` · ${lr.leaveTypeName}` : ''}`,
        time: formatDistanceToNow(new Date(lr.createdAt), { addSuffix: true }),
        initials: (lr.userName ?? 'E').split(' ').map((p) => p[0]).join('').slice(0, 2).toUpperCase(),
      });
    });

    // Open tasks (most recent)
    openTasks.slice(0, 3).forEach((t) => {
      const assignee = t.assignees[0];
      events.push({
        id: `task-${t.id}`,
        icon: <CheckSquare className="size-4 text-blue-600" />,
        text: t.name || 'Task',
        subtext: assignee ? `Assigned to ${assignee.name}` : 'Unassigned',
        time: t.createdAt ? formatDistanceToNow(new Date(t.createdAt), { addSuffix: true }) : '',
        avatar: assignee?.profilePhoto,
        initials: assignee?.name.split(' ').map((p) => p[0]).join('').slice(0, 2).toUpperCase() ?? 'T',
      });
    });

    // Sort by most recent (time field is relative, sort is approximate)
    return events.slice(0, 8);
  }, [todayWorkers, pendingLeaves, openTasks]);

  if (items.length === 0) {
    return (
      <p className="py-6 text-center text-sm text-muted-foreground">
        No recent activity. Things will appear here as your team gets to work.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      {items.map((item) => (
        <div key={item.id} className="flex items-start gap-3">
          <Avatar className="size-8 shrink-0">
            {item.avatar && <AvatarImage src={item.avatar} />}
            <AvatarFallback className="text-[10px] bg-muted">{item.initials}</AvatarFallback>
          </Avatar>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <p className="text-sm font-medium truncate">{item.text}</p>
              <span className="text-xs text-muted-foreground shrink-0">·</span>
              <span className="text-xs text-muted-foreground shrink-0">{item.time}</span>
            </div>
            <div className="flex items-center gap-1.5 mt-0.5">
              {item.icon}
              <p className="text-xs text-muted-foreground">{item.subtext}</p>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

// ─── Weekly Chart ─────────────────────────────────────────────────────────────

function WeeklyChart({ api, companyId }: { api: ReturnType<typeof useAuth>['api']; companyId: string }) {
  const from = format(subDays(new Date(), 6), 'yyyy-MM-dd');
  const to = format(new Date(), 'yyyy-MM-dd');

  const { data: rawAttendance, loading } = useApiQuery<any>(
    api,
    `/api/auth/team-attendance?companyId=${companyId}&from=${from}&to=${to}`,
  );

  const chartData = useMemo(() => {
    // api-client unwraps the { success, data } envelope to the bare array
    const records: AttendanceRecord[] = Array.isArray(rawAttendance) ? rawAttendance : [];
    const days: { day: string; date: string; attendance: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = subDays(new Date(), i);
      const dateStr = format(d, 'yyyy-MM-dd');
      const count = records.filter((r) => r.checkInTime?.startsWith(dateStr)).length;
      days.push({ day: format(d, 'EEE'), date: dateStr, attendance: count });
    }
    return days;
  }, [rawAttendance]);

  if (loading) {
    return <Skeleton className="h-[220px] w-full" />;
  }

  return (
    <ResponsiveContainer width="100%" height={220}>
      <AreaChart data={chartData} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
        <defs>
          <linearGradient id="attendGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="var(--color-primary)" stopOpacity={0.25} />
            <stop offset="95%" stopColor="var(--color-primary)" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
        <XAxis dataKey="day" tick={{ fontSize: 12 }} tickLine={false} axisLine={false} />
        <YAxis tick={{ fontSize: 12 }} tickLine={false} axisLine={false} allowDecimals={false} />
        <Tooltip
          contentStyle={{ borderRadius: 8, border: '1px solid var(--border)', background: 'var(--card)' }}
          labelStyle={{ fontSize: 12, fontWeight: 500 }}
        />
        <Area type="monotone" dataKey="attendance" stroke="var(--color-primary)" strokeWidth={2} fill="url(#attendGrad)" name="Check-ins" />
      </AreaChart>
    </ResponsiveContainer>
  );
}

// ─── Main Dashboard ────────────────────────────────────────────────────────────

export function DashboardPage() {
  const { api } = useAuth();
  const { companyName, companyId } = useCompany();
  const { isAdmin } = useRole();
  const navigate = useNavigate();
  const today = format(new Date(), 'EEEE, MMMM d');

  // api-client unwraps the { success, data } envelope, so these hooks return bare arrays

  // KPI 1: Total employees (meta.total is stripped by the unwrap, so count the list)
  const { data: teamData, loading: teamLoading } = useApiQuery<any>(
    api,
    `/api/auth/team-users?companyId=${companyId}&take=100`,
  );
  const totalEmployees: number = Array.isArray(teamData) ? teamData.length : 0;

  // KPI 2: Attendance today (clocked in count)
  const { data: todayRaw, loading: todayLoading } = useApiQuery<any>(
    api,
    `/api/auth/team-attendance-today?companyId=${companyId}`,
  );
  const todayWorkers: WorkerToday[] = Array.isArray(todayRaw) ? todayRaw : [];
  const clockedInCount = todayWorkers.filter((w) => w.status === 'clocked_in').length;

  // KPI 3: Pending leaves
  const { data: leavesRaw, loading: leavesLoading } = useApiQuery<any>(
    api,
    `/api/auth/leave-requests?companyId=${companyId}&status=pending`,
  );
  const pendingLeaves: LeaveRequest[] = Array.isArray(leavesRaw) ? leavesRaw : [];
  const pendingLeavesCount = pendingLeaves.length;

  // KPI 4: Open tasks
  const { data: tasksRaw, loading: tasksLoading } = useApiQuery<any>(
    api,
    `/api/resource-center/tasks/instances/all?companyId=${companyId}`,
  );
  const allTasks: TaskInstance[] = Array.isArray(tasksRaw) ? tasksRaw : ((tasksRaw as any)?.data ?? []);
  const openTasks = allTasks.filter((t) => t.status !== 'done' && t.status !== 'cancelled');
  const openTasksCount = openTasks.length;

  const statsLoading = teamLoading || todayLoading || leavesLoading || tasksLoading;

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Welcome back 👋`}
        description={`${companyName} · ${today}`}
      />

      {/* Unassigned workers alert — admin only */}
      <UnassignedWorkersAlert />

      {/* KPI cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {isAdmin && (
          <StatCard
            title="Total Employees"
            value={totalEmployees}
            icon={<Users className="size-5" />}
            description="Active headcount"
            loading={teamLoading}
          />
        )}
        {!isAdmin && (
          <StatCard
            title="My Team"
            value={totalEmployees}
            icon={<Users className="size-5" />}
            description="Employees under management"
            loading={teamLoading}
          />
        )}
        <StatCard
          title="Attendance Today"
          value={clockedInCount}
          icon={<Clock className="size-5" />}
          description={`of ${todayWorkers.length} workers`}
          loading={todayLoading}
        />
        <StatCard
          title="Pending Approvals"
          value={pendingLeavesCount}
          icon={<CalendarOff className="size-5" />}
          description="Leaves & Jobs"
          loading={leavesLoading}
        />
        <StatCard
          title="Open Tasks"
          value={openTasksCount}
          icon={<CheckSquare className="size-5" />}
          description="To be completed"
          loading={tasksLoading}
        />
      </div>

      {/* Quick actions */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {QUICK_ACTIONS.map(({ label, href, icon: Icon, color }) => (
          <button
            key={href}
            onClick={() => navigate(href)}
            className="flex items-center gap-3 rounded-xl border bg-card p-4 text-left transition-all hover:border-black/20"
          >
            <div className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${color}`}>
              <Icon className="size-4" />
            </div>
            <span className="text-sm font-medium">{label}</span>
          </button>
        ))}
      </div>

      {/* Chart + Recent employees */}
      <div className="grid gap-4 lg:grid-cols-3">
        {/* Weekly check-in chart */}
        <Card className="lg:col-span-2">
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <Activity className="size-4 text-primary" />
              Weekly Check-ins
            </CardTitle>
          </CardHeader>
          <CardContent>
            <WeeklyChart api={api} companyId={companyId} />
            <div className="mt-2 flex gap-4 text-xs text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <span className="inline-block size-2.5 rounded-full bg-primary" />
                Daily check-ins (last 7 days)
              </span>
            </div>
          </CardContent>
        </Card>

        {/* Recent employees */}
        <RecentEmployees api={api} companyId={companyId} />
      </div>

      {/* Today at a glance + Activity feed */}
      <div className="grid gap-4 lg:grid-cols-3">

        {/* Today's attendance snapshot */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <TrendingUp className="size-4 text-primary" />
                Today at a Glance
              </CardTitle>
              <Button variant="ghost" size="sm" className="text-xs text-muted-foreground" onClick={() => navigate(ROUTES.attendance)}>
                Details <ChevronRight className="ml-1 size-3" />
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {todayLoading
              ? Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-8 w-full" />)
              : (
                <>
                  <div className="flex items-center justify-between text-sm">
                    <span className="flex items-center gap-2">
                      <span className="size-2 rounded-full bg-emerald-500 inline-block animate-pulse" />
                      Clocked In
                    </span>
                    <span className="font-semibold tabular-nums">{todayWorkers.filter(w => w.status === 'clocked_in').length}</span>
                  </div>
                  <div className="flex items-center justify-between text-sm">
                    <span className="flex items-center gap-2">
                      <span className="size-2 rounded-full bg-primary inline-block" />
                      Completed
                    </span>
                    <span className="font-semibold tabular-nums">{todayWorkers.filter(w => w.status === 'completed').length}</span>
                  </div>
                  <div className="flex items-center justify-between text-sm">
                    <span className="flex items-center gap-2">
                      <span className="size-2 rounded-full bg-muted-foreground inline-block" />
                      Not In
                    </span>
                    <span className="font-semibold tabular-nums">{todayWorkers.filter(w => w.status === 'not_in').length}</span>
                  </div>
                  {pendingLeavesCount > 0 && (
                    <div
                      className="mt-2 flex items-center gap-2 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 cursor-pointer hover:bg-amber-100 transition-colors"
                      onClick={() => navigate(ROUTES.leavesAdmin)}
                    >
                      <FileText className="size-4 text-amber-600 shrink-0" />
                      <p className="text-xs text-amber-700">
                        <strong>{pendingLeavesCount}</strong> leave request{pendingLeavesCount !== 1 ? 's' : ''} pending approval
                      </p>
                    </div>
                  )}
                </>
              )}
          </CardContent>
        </Card>

        {/* Activity feed */}
        <Card className="lg:col-span-2">
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-semibold">Recent Activity</CardTitle>
          </CardHeader>
          <CardContent>
            {statsLoading
              ? Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="flex items-start gap-3 mb-3">
                    <Skeleton className="size-8 rounded-full shrink-0" />
                    <div className="flex-1 space-y-1.5">
                      <Skeleton className="h-3.5 w-40" />
                      <Skeleton className="h-3 w-28" />
                    </div>
                  </div>
                ))
              : <ActivityFeed todayWorkers={todayWorkers} pendingLeaves={pendingLeaves} openTasks={openTasks} />
            }
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
