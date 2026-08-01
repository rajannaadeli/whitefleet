import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';

import { ScreenContainer } from '@/src/components/screen-container';
import { EmptyState } from '@/src/components/states/empty-state';
import { ErrorState } from '@/src/components/states/error-state';
import { LoadingState } from '@/src/components/states/loading-state';
import { Text } from '@/components/ui/text';
import type { TaskInstance, TaskPayment } from '@/src/api/types/tasks';
import { useMyTasksQuery } from '@/src/features/tasks/hooks/use-tasks';
import { useActiveCompany } from '@/src/providers/active-company';

// ─── Status config ────────────────────────────────────────────────────────────

const STATUS_CFG: Record<string, { label: string; bg: string; text: string; dotColor: string }> = {
  pending:     { label: 'Pending',     bg: 'bg-slate-100',   text: 'text-slate-600',  dotColor: '#94a3b8' },
  assigned:    { label: 'Assigned',    bg: 'bg-blue-100',    text: 'text-blue-700',   dotColor: '#3b82f6' },
  in_progress: { label: 'In Progress', bg: 'bg-indigo-100',  text: 'text-indigo-700', dotColor: '#6366f1' },
  completed:   { label: 'Completed',   bg: 'bg-amber-100',   text: 'text-amber-700',  dotColor: '#f59e0b' },
  verified:    { label: 'Verified',    bg: 'bg-emerald-100', text: 'text-emerald-700', dotColor: '#10b981' },
  rejected:    { label: 'Rejected',    bg: 'bg-red-100',     text: 'text-red-700',    dotColor: '#ef4444' },
  cancelled:   { label: 'Cancelled',   bg: 'bg-gray-100',    text: 'text-gray-500',   dotColor: '#9ca3af' },
};

type PriorityLevel = 'urgent' | 'high' | 'medium' | 'low' | 'other';

function normalisePriority(raw: string): PriorityLevel {
  const p = (raw ?? '').toLowerCase().trim();
  if (p === 'urgent') return 'urgent';
  if (p === 'high') return 'high';
  if (p === 'medium' || p === 'med') return 'medium';
  if (p === 'low') return 'low';
  return 'other';
}

const PRIORITY_CFG: Record<PriorityLevel, { icon: string; color: string }> = {
  urgent: { icon: 'flame',      color: '#dc2626' },
  high:   { icon: 'arrow-up',  color: '#ea580c' },
  medium: { icon: 'remove',    color: '#d97706' },
  low:    { icon: 'arrow-down', color: '#94a3b8' },
  other:  { icon: 'remove',    color: '#94a3b8' },
};

// Active = worker needs to act (pending, assigned, in_progress, rejected)
// Done   = terminal states worker cannot change (completed, verified, cancelled)
type StatusGroup = 'active' | 'done';

function statusGroup(status: string): StatusGroup {
  const s = (status ?? '').toLowerCase();
  if (s === 'completed' || s === 'verified' || s === 'cancelled') return 'done';
  return 'active';
}

function formatDueDate(iso: string | null): { label: string; urgent: boolean } | null {
  if (!iso) return null;
  const due = new Date(iso);
  const diffDays = Math.ceil((due.getTime() - Date.now()) / 86_400_000);
  if (diffDays < 0)  return { label: 'Overdue',                              urgent: true };
  if (diffDays === 0) return { label: 'Due today',                           urgent: true };
  if (diffDays === 1) return { label: 'Due tomorrow',                        urgent: true };
  if (diffDays <= 3)  return { label: `Due in ${diffDays} days`,             urgent: true };
  return {
    label: due.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }),
    urgent: false,
  };
}

function formatPayment(pay: TaskPayment | null): string | null {
  if (!pay || pay.unit === 'no_pay' || !pay.unit) return null;
  return `$${Number(pay.amount ?? 0).toFixed(2)} ${pay.unit.replace('_', ' ')}`;
}

function capitalise(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1).replace(/_/g, ' ');
}

// ─── Task card ────────────────────────────────────────────────────────────────

function TaskCard({ task, onPress }: { task: TaskInstance; onPress: () => void }) {
  const status = (task.status ?? 'pending').toLowerCase();
  const sCfg = STATUS_CFG[status] ?? { label: capitalise(status), bg: 'bg-muted', text: 'text-muted-foreground', dotColor: '#94a3b8' };
  const priority = normalisePriority(task.priority ?? '');
  const pCfg = PRIORITY_CFG[priority];
  const due = formatDueDate(task.dueDate ?? task.scheduledAt ?? null);
  const payStr = formatPayment(task.payment as TaskPayment | null);
  const requirementCount = Object.values(task.completionRequirements ?? {}).filter(Boolean).length;
  const isRejected = status === 'rejected';

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      className={`rounded-card border bg-card p-4 active:opacity-80 ${isRejected ? 'border-red-200' : 'border-border'}`}>

      {/* Rejected notice bar */}
      {isRejected ? (
        <View className="mb-3 flex-row items-center gap-2 rounded-lg bg-red-50 px-3 py-2">
          <Ionicons name="close-circle" size={14} color="#dc2626" />
          <Text className="text-xs font-medium text-red-700">Rejected — tap to retry</Text>
        </View>
      ) : null}

      <View className="flex-row items-start gap-3">
        {/* Left: status dot */}
        <View className="mt-1 h-2.5 w-2.5 rounded-full" style={{ backgroundColor: sCfg.dotColor }} />

        <View className="flex-1 gap-2">
          {/* Name row */}
          <View className="flex-row items-start justify-between gap-2">
            <Text className="flex-1 text-base font-semibold leading-snug" numberOfLines={2}>
              {task.name || task.templateName || 'Untitled task'}
            </Text>
            {priority !== 'other' && priority !== 'low' ? (
              <Ionicons name={pCfg.icon as 'flame'} size={16} color={pCfg.color} />
            ) : null}
          </View>

          {/* Description */}
          {task.details ? (
            <Text variant="muted" className="text-sm leading-relaxed" numberOfLines={2}>
              {task.details}
            </Text>
          ) : null}

          {/* Chips row */}
          <View className="flex-row items-center gap-2 flex-wrap">
            {/* Status badge */}
            <View className={`rounded-full px-2 py-0.5 ${sCfg.bg}`}>
              <Text className={`text-xs font-semibold ${sCfg.text}`}>{sCfg.label}</Text>
            </View>

            {/* Due date */}
            {due ? (
              <View className={`flex-row items-center gap-1 rounded-full px-2 py-0.5 ${due.urgent ? 'bg-red-50' : 'bg-muted'}`}>
                <Ionicons
                  name="time-outline"
                  size={11}
                  color={due.urgent ? '#dc2626' : 'hsl(var(--text-muted))'}
                />
                <Text className={`text-xs ${due.urgent ? 'text-red-700 font-medium' : 'text-muted-foreground'}`}>
                  {due.label}
                </Text>
              </View>
            ) : null}

            {/* Payment */}
            {payStr ? (
              <View className="flex-row items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5">
                <Ionicons name="cash-outline" size={11} color="#059669" />
                <Text className="text-xs font-medium text-emerald-700">{payStr}</Text>
              </View>
            ) : null}

            {/* Proof required */}
            {requirementCount > 0 && status === 'in_progress' ? (
              <View className="flex-row items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5">
                <Ionicons name="camera-outline" size={11} color="#4f46e5" />
                <Text className="text-xs text-indigo-700">
                  {requirementCount} proof req.
                </Text>
              </View>
            ) : null}
          </View>
        </View>

        <Ionicons name="chevron-forward" size={18} color="hsl(var(--text-muted))" />
      </View>
    </Pressable>
  );
}

// ─── Section header ───────────────────────────────────────────────────────────

function SectionHeader({ title, count, accent }: { title: string; count: number; accent?: string }) {
  return (
    <View className="flex-row items-center gap-2 pb-1 pt-3">
      <Text className={`text-xs font-bold uppercase tracking-widest ${accent ?? 'text-muted-foreground'}`}>
        {title}
      </Text>
      <View className="rounded-full bg-muted px-2 py-0.5">
        <Text className="text-xs font-medium text-muted-foreground">{count}</Text>
      </View>
    </View>
  );
}

// ─── Summary bar ─────────────────────────────────────────────────────────────

function SummaryBar({ tasks }: { tasks: TaskInstance[] }) {
  const inProgress = tasks.filter((t) => t.status === 'in_progress').length;
  const overdue = tasks.filter((t) => {
    if (!t.dueDate) return false;
    return new Date(t.dueDate) < new Date() && t.status !== 'completed' && t.status !== 'verified';
  }).length;
  const verified = tasks.filter((t) => t.status === 'verified').length;

  if (inProgress === 0 && overdue === 0 && verified === 0) return null;

  return (
    <View className="rounded-card border border-border bg-card mb-2 flex-row divide-x divide-border overflow-hidden">
      {inProgress > 0 ? (
        <View className="flex-1 items-center py-3 gap-0.5">
          <Text className="text-xl font-bold text-indigo-600">{inProgress}</Text>
          <Text variant="muted" className="text-xs">In progress</Text>
        </View>
      ) : null}
      {overdue > 0 ? (
        <View className="flex-1 items-center py-3 gap-0.5">
          <Text className="text-xl font-bold text-red-600">{overdue}</Text>
          <Text variant="muted" className="text-xs">Overdue</Text>
        </View>
      ) : null}
      {verified > 0 ? (
        <View className="flex-1 items-center py-3 gap-0.5">
          <Text className="text-xl font-bold text-emerald-600">{verified}</Text>
          <Text variant="muted" className="text-xs">Verified</Text>
        </View>
      ) : null}
    </View>
  );
}

// ─── Main screen ──────────────────────────────────────────────────────────────

export function TasksScreen() {
  const router = useRouter();
  const { activeCompanyId } = useActiveCompany();
  const query = useMyTasksQuery();

  const allTasks = Array.isArray(query.data) ? query.data : [];
  const active = allTasks.filter((t) => statusGroup(t.status) === 'active');
  const done   = allTasks.filter((t) => statusGroup(t.status) === 'done');

  function goToDetail(taskId: string) {
    router.push({ pathname: '/task-detail', params: { taskId } });
  }

  return (
    <ScreenContainer
      refreshing={query.isRefetching}
      onRefresh={() => query.refetch()}>
      {!activeCompanyId ? (
        <EmptyState
          icon="business-outline"
          title="No company selected"
          message="Select a company to see your tasks."
        />
      ) : query.isPending ? (
        <LoadingState rows={4} />
      ) : query.isError ? (
        <ErrorState error={query.error} onRetry={() => query.refetch()} />
      ) : allTasks.length === 0 ? (
        <EmptyState
          icon="checkbox-outline"
          title="No tasks assigned"
          message="Tasks your manager assigns to you will appear here."
        />
      ) : (
        <View className="gap-1">
          <SummaryBar tasks={allTasks} />

          {active.length > 0 ? (
            <>
              <SectionHeader title="Active" count={active.length} accent="text-foreground" />
              {active.map((task) => (
                <TaskCard key={task.id} task={task} onPress={() => goToDetail(task.id)} />
              ))}
            </>
          ) : null}

          {done.length > 0 ? (
            <>
              <SectionHeader title="Done" count={done.length} />
              {done.map((task) => (
                <TaskCard key={task.id} task={task} onPress={() => goToDetail(task.id)} />
              ))}
            </>
          ) : null}
        </View>
      )}
    </ScreenContainer>
  );
}
