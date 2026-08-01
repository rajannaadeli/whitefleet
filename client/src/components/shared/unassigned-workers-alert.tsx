import { useState } from 'react';
import { AlertTriangle, X, ChevronRight, Users } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/use-auth';
import { useCompany } from '@/hooks/use-company';
import { useApiQuery } from '@/hooks/use-api';
import { useRole } from '@/hooks/use-role';
import { Button } from '@/components/ui/button';
import { ROUTES } from '@/lib/constants';

interface UnassignedWorker {
  id: string;
  name: string;
  email: string;
  suggestedGroupId: string | null;
  suggestedGroupName: string | null;
  suggestedByName: string | null;
}

/**
 * UnassignedWorkersAlert — shows admins a banner when there are workers
 * who have joined the company but haven't been assigned to any department.
 * Includes a quick-action link to the Employees page.
 */
export function UnassignedWorkersAlert() {
  const { api } = useAuth();
  const { companyId, userId } = useCompany();
  const { isAdmin } = useRole();
  const navigate = useNavigate();
  const [dismissed, setDismissed] = useState(false);

  const { data, loading } = useApiQuery<UnassignedWorker[]>(
    api,
    isAdmin ? `/api/auth/workers/unassigned?companyId=${companyId}` : null,
  );

  if (!isAdmin || dismissed || loading) return null;

  const workers = Array.isArray(data) ? data : [];
  if (workers.length === 0) return null;

  const hasSuggestion = workers.some((w) => w.suggestedGroupId);

  return (
    <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm">
      <AlertTriangle className="size-5 text-amber-600 shrink-0 mt-0.5" />
      <div className="flex-1 min-w-0">
        <p className="font-medium text-amber-900">
          {workers.length} worker{workers.length !== 1 ? 's' : ''} need{workers.length === 1 ? 's' : ''} department assignment
        </p>
        <p className="text-amber-700 text-xs mt-0.5">
          {hasSuggestion
            ? 'Some workers have supervisor-suggested departments waiting for your approval.'
            : 'These workers have joined but haven\'t been assigned to any department yet.'}
        </p>
        <div className="flex flex-wrap gap-1.5 mt-2">
          {workers.slice(0, 4).map((w) => (
            <span
              key={w.id}
              className="inline-flex items-center gap-1 rounded-full bg-amber-100 border border-amber-200 px-2 py-0.5 text-xs text-amber-800 font-medium"
            >
              <Users className="size-3" />
              {w.name} {w.id === String(userId) && '(you)'}
              {w.suggestedGroupName && (
                <span className="text-amber-600">→ {w.suggestedGroupName}</span>
              )}
            </span>
          ))}
          {workers.length > 4 && (
            <span className="text-xs text-amber-600 font-medium self-center">+{workers.length - 4} more</span>
          )}
        </div>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <Button
          size="sm"
          variant="outline"
          className="h-7 text-xs gap-1 border-amber-300 text-amber-800 hover:bg-amber-100"
          onClick={() => navigate(ROUTES.departments)}
        >
          Assign <ChevronRight className="size-3" />
        </Button>
        <button
          onClick={() => setDismissed(true)}
          className="text-amber-600 hover:text-amber-800 transition-colors"
          aria-label="Dismiss"
        >
          <X className="size-4" />
        </button>
      </div>
    </div>
  );
}
