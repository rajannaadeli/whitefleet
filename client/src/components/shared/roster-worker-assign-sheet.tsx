import { useState } from 'react';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/use-auth';
import { useApiQuery } from '@/hooks/use-api';
import { invalidateCache } from '@/lib/api-cache';
import { FormSheet } from '@/components/shared/form-sheet';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';

interface Worker {
  id: string;
  name: string;
  email: string;
  profilePhoto: string | null;
}

interface RosterWorkerAssignSheetProps {
  rosterId: string;
  rosterName: string;
  companyId: string;
  open: boolean;
  onClose: () => void;
  onChanged?: () => void;
}

/**
 * Shared component for assigning / unassigning workers from a roster.
 * Used in both the Roster Builder page and the Shifts page.
 */
export function RosterWorkerAssignSheet({
  rosterId,
  rosterName,
  companyId,
  open,
  onClose,
  onChanged,
}: RosterWorkerAssignSheetProps) {
  const { api } = useAuth();
  const [toggling, setToggling] = useState<string | null>(null);

  const apiWorkersCacheKey = `/api/resource-center/rosters/${rosterId}/workers`;

  const { data: assignedData, loading: assignedLoading, refetch: refetchAssigned } = useApiQuery<Worker[]>(
    api,
    open ? apiWorkersCacheKey : null,
  );
  const assignedWorkers: Worker[] = Array.isArray(assignedData) ? assignedData : [];
  const assignedIds = new Set(assignedWorkers.map((w) => w.id));

  const { data: allUsersData } = useApiQuery<Worker[]>(
    api,
    open ? `/api/resource-center/users?companyId=${companyId}` : null,
  );
  const allWorkers: Worker[] = Array.isArray(allUsersData)
    ? allUsersData
    : (allUsersData as any)?.items ?? [];

  const handleToggle = async (worker: Worker) => {
    setToggling(worker.id);
    const isAssigned = assignedIds.has(worker.id);
    const result = isAssigned
      ? await api.delete(`/api/resource-center/rosters/${rosterId}/workers/${worker.id}`)
      : await api.post(`/api/resource-center/rosters/${rosterId}/workers`, { userId: worker.id });
    setToggling(null);

    if (result.ok) {
      toast.success(isAssigned ? `${worker.name} removed from roster` : `${worker.name} assigned to roster`);
      invalidateCache(apiWorkersCacheKey);
      refetchAssigned();
      onChanged?.();
    } else {
      toast.error((result as any).error ?? 'Failed to update assignment');
    }
  };

  return (
    <FormSheet
      open={open}
      onOpenChange={(v) => !v && onClose()}
      title={`Assign Workers — ${rosterName}`}
      description="Toggle workers on/off to assign or unassign them from this roster."
      onSave={onClose}
      saveLabel="Done"
      saving={false}
    >
      <div className="space-y-3">
        {assignedLoading ? (
          <div className="space-y-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-12 rounded-lg bg-muted animate-pulse" />
            ))}
          </div>
        ) : allWorkers.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-6">
            No workers found in your company.
          </p>
        ) : (
          <div className="space-y-1.5 max-h-[60vh] overflow-y-auto">
            {allWorkers.map((worker) => {
              const isAssigned = assignedIds.has(worker.id);
              return (
                <div
                  key={worker.id}
                  className={`flex items-center justify-between rounded-lg border p-2.5 transition-colors ${
                    isAssigned ? 'bg-primary/5 border-primary/20' : 'hover:bg-muted/30'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Avatar className="size-7">
                      <AvatarImage src={worker.profilePhoto ?? undefined} />
                      <AvatarFallback className="text-[10px] bg-primary/10 text-primary">
                        {worker.name
                          .split(' ')
                          .map((w) => w[0])
                          .join('')
                          .slice(0, 2)
                          .toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <div>
                      <p className="text-sm font-medium">{worker.name}</p>
                      <p className="text-xs text-muted-foreground">{worker.email}</p>
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant={isAssigned ? 'default' : 'outline'}
                    className="text-xs h-7 min-w-20"
                    disabled={toggling === worker.id}
                    onClick={() => handleToggle(worker)}
                  >
                    {toggling === worker.id ? (
                      <span className="animate-spin">⏳</span>
                    ) : isAssigned ? (
                      'Assigned ✓'
                    ) : (
                      'Assign'
                    )}
                  </Button>
                </div>
              );
            })}
          </div>
        )}
        {assignedWorkers.length > 0 && (
          <p className="text-xs text-muted-foreground pt-1">
            {assignedWorkers.length} worker{assignedWorkers.length !== 1 ? 's' : ''} currently assigned
          </p>
        )}
      </div>
    </FormSheet>
  );
}
