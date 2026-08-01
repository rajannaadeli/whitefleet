import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';

import type { WorkerDocument } from '@/src/api/types/documents';
import type { TaskInstance } from '@/src/api/types/tasks';
import type { AttendanceStatus } from '@/src/api/types/attendance';
import type { WorkContextInvitation } from '@/src/api/types/work-context';
import { useMyDocumentsQuery } from '@/src/features/documents/hooks/use-my-documents';
import { useAttendanceStatusQuery } from '@/src/features/home/hooks/use-attendance-status';
import { useWorkContextQuery } from '@/src/features/home/hooks/use-work-context';
import { useMyTasksQuery } from '@/src/features/tasks/hooks/use-tasks';
import { useActiveCompany } from '@/src/providers/active-company';

// ─── Types ────────────────────────────────────────────────────────────────────

export type NotificationSeverity = 'info' | 'success' | 'warning' | 'danger';
export type NotificationCategory = 'invite' | 'task' | 'document' | 'shift';

export interface AppNotification {
  /** Stable, content-derived id. A state change yields a new id (so it re-alerts). */
  id: string;
  category: NotificationCategory;
  severity: NotificationSeverity;
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  message: string;
  /** ms epoch, best-effort, for recency sorting within a severity band. */
  timestamp: number;
  /** expo-router path to open on tap. */
  route?: string;
  routeParams?: Record<string, string>;
}

// ─── Read-state persistence (non-sensitive → AsyncStorage) ──────────────────────

const READ_KEY = 'wf:notifications:read-ids';

async function loadReadIds(): Promise<Set<string>> {
  try {
    const raw = await AsyncStorage.getItem(READ_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return new Set(Array.isArray(arr) ? (arr as string[]) : []);
  } catch {
    return new Set();
  }
}

async function persistReadIds(ids: Set<string>): Promise<void> {
  try {
    await AsyncStorage.setItem(READ_KEY, JSON.stringify([...ids]));
  } catch {
    // best-effort; a failed write just means the badge reappears next launch
  }
}

// ─── Derivation helpers ─────────────────────────────────────────────────────────

const SEVERITY_RANK: Record<NotificationSeverity, number> = { danger: 0, warning: 1, success: 2, info: 3 };

function toMs(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  return Number.isFinite(t) ? t : null;
}

function deriveFromInvitations(pending: WorkContextInvitation[] | undefined): AppNotification[] {
  const list = Array.isArray(pending) ? pending : [];
  return list.map((inv) => ({
    id: `invite:${inv.invitationId}`,
    category: 'invite' as const,
    severity: 'info' as const,
    icon: 'mail-unread-outline' as const,
    title: `Invitation to ${inv.companyName}`,
    message: 'You’ve been invited to join. Tap to review and accept.',
    timestamp: toMs(inv.expiresAt) ?? Date.now(),
    route: '/invitations',
  }));
}

function deriveFromDocuments(docs: WorkerDocument[]): AppNotification[] {
  const out: AppNotification[] = [];
  for (const d of docs) {
    const base = { category: 'document' as const, route: '/compliance-document', routeParams: { documentLibraryId: d.documentLibraryId } };
    const ts = toMs(d.submission?.expiryDate) ?? toMs(d.submission?.uploadedAt) ?? Date.now();
    switch (d.displayStatus) {
      case 'rejected':
        out.push({ ...base, id: `doc:${d.documentLibraryId}:rejected`, severity: 'danger', icon: 'close-circle-outline', title: 'Document rejected', message: `Your ${d.name} was rejected. Re-upload to stay compliant.`, timestamp: ts });
        break;
      case 'expired':
        out.push({ ...base, id: `doc:${d.documentLibraryId}:expired`, severity: 'danger', icon: 'alert-circle-outline', title: 'Document expired', message: `Your ${d.name} has expired. Upload a current version.`, timestamp: ts });
        break;
      case 'expiring':
        out.push({ ...base, id: `doc:${d.documentLibraryId}:expiring`, severity: 'warning', icon: 'time-outline', title: 'Document expiring soon', message: `Your ${d.name} is expiring soon. Renew it before it lapses.`, timestamp: ts });
        break;
      case 'missing':
        if (d.required) {
          out.push({ ...base, id: `doc:${d.documentLibraryId}:missing`, severity: 'warning', icon: 'cloud-upload-outline', title: 'Document required', message: `Upload your ${d.name} to meet this company’s requirements.`, timestamp: ts });
        }
        break;
      default:
        break; // pending / approved → no alert
    }
  }
  return out;
}

function deriveFromTasks(tasks: TaskInstance[]): AppNotification[] {
  const out: AppNotification[] = [];
  const now = Date.now();
  for (const t of tasks) {
    const status = (t.status ?? '').toLowerCase();
    const name = t.name || t.templateName || 'a task';
    const base = { category: 'task' as const, route: '/task-detail', routeParams: { taskId: t.id } };
    const ts = toMs(t.dueDate) ?? toMs(t.createdAt) ?? now;

    if (status === 'rejected') {
      out.push({ ...base, id: `task:${t.id}:rejected`, severity: 'danger', icon: 'close-circle-outline', title: 'Task rejected', message: `“${name}” was rejected. Tap to review and retry.`, timestamp: ts });
    } else if (status === 'verified') {
      out.push({ ...base, id: `task:${t.id}:verified`, severity: 'success', icon: 'shield-checkmark-outline', title: 'Task verified', message: `“${name}” was approved by your supervisor.`, timestamp: ts });
    } else if (status === 'assigned' || status === 'pending') {
      out.push({ ...base, id: `task:${t.id}:assigned`, severity: 'info', icon: 'clipboard-outline', title: 'New task assigned', message: `You’ve been assigned “${name}”.`, timestamp: ts });
    }

    // Overdue is independent of the above (an assigned task can also be overdue).
    const due = toMs(t.dueDate);
    const terminal = status === 'completed' || status === 'verified' || status === 'cancelled';
    if (due != null && due < now && !terminal) {
      out.push({ ...base, id: `task:${t.id}:overdue`, severity: 'warning', icon: 'alarm-outline', title: 'Task overdue', message: `“${name}” is past its due date.`, timestamp: due });
    }
  }
  return out;
}

function deriveFromAttendance(att: AttendanceStatus | undefined): AppNotification[] {
  if (!att) return [];
  if (att.hasRosterAssignment && !att.isClockedIn && !att.isClockedOut) {
    const dayKey = new Date().toISOString().slice(0, 10);
    return [{
      id: `shift:clock-in:${dayKey}`,
      category: 'shift',
      severity: 'info',
      icon: 'time-outline',
      title: 'You’re rostered today',
      message: 'Don’t forget to clock in when you start your shift.',
      timestamp: Date.now(),
      route: '/clock',
    }];
  }
  return [];
}

// ─── Public hook ────────────────────────────────────────────────────────────────

export interface UseNotificationsResult {
  items: (AppNotification & { read: boolean })[];
  unreadCount: number;
  isLoading: boolean;
  isError: boolean;
  refetch: () => void;
  markAllRead: () => void;
}

/**
 * Derives a unified notification feed from data the app already loads — no new
 * backend. Read-state is persisted locally (AsyncStorage); opening the feed
 * marks everything currently shown as read so the badge clears.
 */
const EMPTY_READ_IDS: Set<string> = new Set();

export function useNotifications(): UseNotificationsResult {
  const { activeCompanyId } = useActiveCompany();
  const qc = useQueryClient();
  const work = useWorkContextQuery();
  const docs = useMyDocumentsQuery();
  const tasks = useMyTasksQuery();
  const attendance = useAttendanceStatusQuery();

  // Read-state lives in the query cache so the bell badge and the feed screen
  // share ONE source of truth and update reactively when items are marked read.
  const { data: readIds = EMPTY_READ_IDS } = useQuery({
    queryKey: ['notification-read-ids'],
    queryFn: loadReadIds,
    staleTime: Infinity,
  });

  const derived = useMemo(() => {
    const all: AppNotification[] = [
      ...deriveFromInvitations(work.data?.pendingInvitations),
      ...deriveFromDocuments(Array.isArray(docs.data) ? docs.data : []),
      ...deriveFromTasks(Array.isArray(tasks.data) ? tasks.data : []),
      ...deriveFromAttendance(attendance.data),
    ];
    all.sort((a, b) => {
      const sev = SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity];
      if (sev !== 0) return sev;
      return b.timestamp - a.timestamp;
    });
    return all;
  }, [work.data, docs.data, tasks.data, attendance.data]);

  const items = useMemo(
    () => derived.map((n) => ({ ...n, read: readIds.has(n.id) })),
    [derived, readIds],
  );

  const unreadCount = items.reduce((acc, n) => (n.read ? acc : acc + 1), 0);

  const markAllRead = useCallback(() => {
    qc.setQueryData<Set<string>>(['notification-read-ids'], (prev) => {
      const next = new Set(prev ?? []);
      derived.forEach((n) => next.add(n.id));
      void persistReadIds(next);
      return next;
    });
  }, [qc, derived]);

  const refetch = useCallback(() => {
    void work.refetch();
    void docs.refetch();
    void tasks.refetch();
    void attendance.refetch();
  }, [work, docs, tasks, attendance]);

  // Company-scoped queries are disabled until a company is picked; don't block on them then.
  const scopedPending = !!activeCompanyId && (docs.isPending || tasks.isPending || attendance.isPending);
  const isLoading = work.isPending || scopedPending;
  const isError = work.isError || docs.isError || tasks.isError || attendance.isError;

  return { items, unreadCount, isLoading, isError, refetch, markAllRead };
}
