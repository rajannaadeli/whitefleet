import { useState } from 'react';
import { RotateCw, UserPlus, Users } from 'lucide-react';
import { format } from 'date-fns';
import { PageHeader } from '@/components/shared/page-header';
import { EmptyState } from '@/components/shared/empty-state';
import { RosterWorkerAssignSheet } from '@/components/shared/roster-worker-assign-sheet';
import { useApiQuery } from '@/hooks/use-api';
import { useAuth } from '@/hooks/use-auth';
import { useCompany } from '@/hooks/use-company';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { invalidateCache } from '@/lib/api-cache';

interface RosterBlock {
  id: string;
  block_name?: string | null;
  pattern?: string[];
  sort_order?: number | null;
  template_id?: string | null;
}

interface RosterTemplate {
  id: string;
  name?: string | null;
  code?: string | null;
  created_at?: string | null;
  assignments?: number;
  status?: string | null;
  shiftTimes?: {
    dayStart?: string | null;
    dayEnd?: string | null;
    nightStart?: string | null;
    nightEnd?: string | null;
  };
  roster_blocks?: RosterBlock[];
  // blocks comes from the resource-center list endpoint
  blocks?: Array<{ id: string; name: string; days: number; pattern: string[] }>;
}

const DAY_COLORS: Record<string, string> = {
  D: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  N: 'bg-indigo-100 text-indigo-800 border-indigo-200',
  O: 'bg-muted text-muted-foreground border-border',
  S: 'bg-amber-100 text-amber-800 border-amber-200',
};

const DAY_LABELS: Record<string, string> = {
  D: 'Day',
  N: 'Night',
  O: 'Off',
  S: 'Split',
};

export function ShiftsPage() {
  const { api } = useAuth();
  const { companyId } = useCompany();
  const cacheKey = `/api/resource-center/rosters?companyId=${companyId}`;

  const { data, loading, refetch } = useApiQuery<RosterTemplate[]>(
    api,
    cacheKey,
  );
  const rosters: RosterTemplate[] = Array.isArray(data) ? data : (data as any)?.items ?? [];

  const [assignTarget, setAssignTarget] = useState<RosterTemplate | null>(null);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Shift Patterns"
        description="View and manage your company's shift roster templates and worker assignments."
      />

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-48 w-full rounded-xl" />
          ))}
        </div>
      ) : rosters.length === 0 ? (
        <EmptyState
          icon={<RotateCw className="size-6" />}
          title="No rosters created"
          description="Go to the Roster Builder to create shift patterns and assign workers."
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {rosters.map((roster) => {
            const blocks = (roster.blocks ?? roster.roster_blocks ?? []) as Array<{
              id: string;
              name?: string | null;
              block_name?: string | null;
              pattern?: string[];
            }>;

            return (
              <Card key={roster.id} className="overflow-hidden">
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <RotateCw className="size-4 text-primary shrink-0" />
                      <CardTitle className="text-base truncate">
                        {roster.name ?? 'Roster'}
                      </CardTitle>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {roster.status === 'active' || roster.status === 'start' ? (
                        <Badge variant="outline" className="text-[10px] border-emerald-200 text-emerald-700 bg-emerald-50">
                          Active
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="text-[10px] text-muted-foreground">
                          Inactive
                        </Badge>
                      )}
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 gap-1 text-xs"
                        onClick={() => setAssignTarget(roster)}
                      >
                        <UserPlus className="size-3" />
                        Assign
                      </Button>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 text-xs text-muted-foreground mt-1">
                    {roster.code && <span className="font-mono">{roster.code}</span>}
                    {roster.created_at && (
                      <span>Created {format(new Date(roster.created_at), 'd MMM yyyy')}</span>
                    )}
                    <span className="flex items-center gap-1">
                      <Users className="size-3" />
                      {(roster as any).assignments ?? 0} assigned
                    </span>
                  </div>

                  {/* Shift times summary */}
                  {roster.shiftTimes && (roster.shiftTimes.dayStart || roster.shiftTimes.nightStart) && (
                    <div className="flex flex-wrap gap-3 mt-2">
                      {roster.shiftTimes.dayStart && roster.shiftTimes.dayEnd && (
                        <span className="text-xs bg-emerald-50 text-emerald-700 border border-emerald-200 rounded px-2 py-0.5">
                          ☀️ Day: {roster.shiftTimes.dayStart} – {roster.shiftTimes.dayEnd}
                        </span>
                      )}
                      {roster.shiftTimes.nightStart && roster.shiftTimes.nightEnd && (
                        <span className="text-xs bg-indigo-50 text-indigo-700 border border-indigo-200 rounded px-2 py-0.5">
                          🌙 Night: {roster.shiftTimes.nightStart} – {roster.shiftTimes.nightEnd}
                        </span>
                      )}
                    </div>
                  )}
                </CardHeader>

                <CardContent className="space-y-3">
                  {blocks.length === 0 ? (
                    <p className="text-xs text-muted-foreground">No blocks configured</p>
                  ) : (
                    blocks.map((block, bi) => {
                      const bname = block.name ?? block.block_name ?? `Block ${bi + 1}`;
                      const pattern = block.pattern ?? [];
                      return (
                        <div key={block.id ?? bi}>
                          <p className="mb-1.5 text-xs font-medium text-muted-foreground">{bname}</p>
                          <div className="flex flex-wrap gap-1">
                            {pattern.map((shift, i) => (
                              <div
                                key={i}
                                title={DAY_LABELS[shift] ?? shift}
                                className={`flex size-7 items-center justify-center rounded border text-xs font-bold ${DAY_COLORS[shift] ?? 'bg-muted text-muted-foreground border-border'}`}
                              >
                                {shift}
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Legend */}
      <Card>
        <CardContent className="pt-5">
          <p className="mb-3 text-sm font-medium">Shift Code Legend</p>
          <div className="flex flex-wrap gap-4">
            {Object.entries(DAY_LABELS).map(([code, label]) => (
              <div key={code} className="flex items-center gap-2">
                <span className={`flex size-6 items-center justify-center rounded border text-xs font-bold ${DAY_COLORS[code]}`}>
                  {code}
                </span>
                <span className="text-xs text-muted-foreground">{label} shift</span>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Worker assignment sheet */}
      {assignTarget && (
        <RosterWorkerAssignSheet
          rosterId={assignTarget.id}
          rosterName={assignTarget.name ?? 'Roster'}
          companyId={companyId}
          open={assignTarget !== null}
          onClose={() => setAssignTarget(null)}
          onChanged={() => { invalidateCache(cacheKey); refetch(); }}
        />
      )}
    </div>
  );
}
