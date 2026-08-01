import { useState } from 'react';
import { Globe, Search, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/use-auth';
import { useCompany } from '@/hooks/use-company';
import { useApiQuery } from '@/hooks/use-api';
import { useDebounce } from '@/hooks/use-debounce';
import { FormSheet } from '@/components/shared/form-sheet';
import { EmptyState } from '@/components/shared/empty-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

// ─── Types ────────────────────────────────────────────────────────────────────

interface PoolWorker {
  id: string;
  user_id: string;
  headline: string | null;
  skills: string[];
  availability_note: string | null;
  user: {
    id: string;
    email: string | null;
    first_name: string | null;
    last_name: string | null;
  } | null;
}

interface PoolResponse {
  items: PoolWorker[];
  total: number;
}

// ─── Worker Pool Sheet ────────────────────────────────────────────────────────

/**
 * Admin-only browse of the global WhiteFleet worker pool (workers who opted in
 * to being visible to employers). Inviting a pool worker reuses the standard
 * invite-worker endpoint, so they get the normal in-app invitation.
 */
export function WorkerPoolSheet({
  open,
  onOpenChange,
  onInvited,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onInvited: () => void;
}) {
  const { api } = useAuth();
  const { companyId } = useCompany();

  const [search, setSearch] = useState('');
  const q = useDebounce(search, 300);

  const { data, loading } = useApiQuery<PoolResponse>(
    api,
    open ? `/api/auth/employer-worker-pool?companyId=${companyId}&take=50${q ? `&q=${encodeURIComponent(q)}` : ''}` : null,
  );
  const workers = data?.items ?? [];

  const [invitingId, setInvitingId] = useState<string | null>(null);
  const [invitedIds, setInvitedIds] = useState<Set<string>>(new Set());

  const handleInvite = async (w: PoolWorker) => {
    if (!w.user?.email) {
      toast.error('This worker has no email on file');
      return;
    }
    setInvitingId(w.id);
    const result = await api.post('/api/auth/invite-worker', {
      email: w.user.email,
      firstName: w.user.first_name ?? '',
      lastName: w.user.last_name ?? '',
      role: 'employee',
      companyId,
    });
    setInvitingId(null);
    if (result.ok) {
      setInvitedIds((prev) => new Set(prev).add(w.id));
      toast.success(`Invitation sent — they'll see it in their WhiteFleet app`);
      onInvited();
    } else {
      toast.error((result as { error?: string }).error ?? 'Failed to send invitation');
    }
  };

  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Browse Worker Pool"
      description="Workers on WhiteFleet who opted in to being discovered by employers. Invite them to join your organisation."
      hideSave
      size="default"
    >
      <div className="space-y-4">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground pointer-events-none" />
          <Input
            placeholder="Search by name, skill or headline…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-8"
            autoFocus
          />
        </div>

        {loading ? (
          <div className="space-y-2">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-20 rounded-lg bg-muted animate-pulse" />
            ))}
          </div>
        ) : workers.length === 0 ? (
          <EmptyState
            icon={<Globe className="size-6" />}
            title={q ? 'No matching workers' : 'No workers available'}
            description={
              q
                ? 'Try a different name, skill or keyword.'
                : 'No workers have opted in to the public pool yet. You can still invite anyone by email.'
            }
          />
        ) : (
          <div className="space-y-2">
            {workers.map((w) => {
              const name =
                [w.user?.first_name, w.user?.last_name].filter(Boolean).join(' ') ||
                w.user?.email ||
                'Worker';
              const initials = name.split(' ').map((p) => p[0]).join('').slice(0, 2).toUpperCase();
              const alreadyInvited = invitedIds.has(w.id);
              return (
                <div
                  key={w.id}
                  className="flex items-start gap-3 rounded-lg border bg-card p-3 hover:bg-muted/50 transition-colors"
                >
                  <div className="size-9 rounded-full bg-primary/10 text-primary text-xs font-semibold flex items-center justify-center shrink-0 mt-0.5">
                    {initials}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{name}</p>
                    {w.headline && (
                      <p className="text-xs text-muted-foreground truncate mt-0.5">{w.headline}</p>
                    )}
                    {w.skills.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-1.5">
                        {w.skills.slice(0, 5).map((s) => (
                          <Badge key={s} variant="outline" className="text-[10px] px-1.5">{s}</Badge>
                        ))}
                        {w.skills.length > 5 && (
                          <Badge variant="outline" className="text-[10px] px-1.5">+{w.skills.length - 5}</Badge>
                        )}
                      </div>
                    )}
                    {w.availability_note && (
                      <p className="text-xs text-emerald-700 mt-1">{w.availability_note}</p>
                    )}
                  </div>
                  <Button
                    size="sm"
                    variant={alreadyInvited ? 'outline' : 'secondary'}
                    disabled={alreadyInvited || invitingId === w.id}
                    onClick={() => handleInvite(w)}
                    className="shrink-0 gap-1.5"
                  >
                    <UserPlus className="size-3.5" />
                    {alreadyInvited ? 'Invited' : invitingId === w.id ? 'Inviting…' : 'Invite'}
                  </Button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </FormSheet>
  );
}
