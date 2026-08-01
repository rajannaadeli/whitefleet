import { useState } from 'react';
import { ShieldCheck, CheckCircle2, XCircle, ExternalLink, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { format } from 'date-fns';
import { useAuth } from '@/hooks/use-auth';
import { useApiQuery } from '@/hooks/use-api';
import { PageHeader } from '@/components/shared/page-header';
import { EmptyState } from '@/components/shared/empty-state';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

// The manual exception desk: worker wallet documents awaiting WhiteFleet review.
// Verified-once trust travels with the worker across every company (docs §10.6).
type VerificationItem = {
  id: string;
  name: string | null;
  category: string | null;
  values: Record<string, string>;
  uploadUrl: string | null;
  verificationStatus: string;
  addedAt: string;
  worker: { name: string | null; email: string | null };
};

export function WalletVerifications() {
  const { api } = useAuth();
  const [refreshKey, setRefreshKey] = useState(0);
  const [acting, setActing] = useState<string | null>(null);

  const { data, loading } = useApiQuery<{ items: VerificationItem[] } | VerificationItem[]>(
    api,
    `/api/platform/wallet-verifications?_k=${refreshKey}`,
  );
  const items: VerificationItem[] = Array.isArray(data) ? data : (data?.items ?? []);

  async function review(id: string, status: 'verified' | 'rejected') {
    setActing(id);
    const result = await api.patch(`/api/platform/wallet-verifications/${id}`, { status });
    setActing(null);
    if (result.ok) {
      toast.success(status === 'verified' ? 'Document verified' : 'Document rejected');
      setRefreshKey((k) => k + 1);
    } else {
      toast.error(result.error ?? 'Action failed');
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Document Verifications"
        description="Review worker wallet documents awaiting WhiteFleet verification. Verified once, trusted across every company."
      />

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-28 rounded-xl" />)}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<ShieldCheck className="size-6" />}
          title="Nothing to review"
          description="Worker wallet documents awaiting verification will appear here."
        />
      ) : (
        <div className="space-y-3">
          {items.map((it) => (
            <Card key={it.id}>
              <CardContent className="pt-4">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-medium">{it.name ?? 'Document'}</p>
                      {it.category && <Badge variant="outline" className="text-xs capitalize">{it.category}</Badge>}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {it.worker.name ?? '—'}{it.worker.email ? ` · ${it.worker.email}` : ''}
                    </p>
                    {Object.keys(it.values ?? {}).length > 0 && (
                      <div className="flex flex-wrap gap-x-4 gap-y-1 pt-1">
                        {Object.entries(it.values).map(([k, v]) => (
                          <p key={k} className="text-xs">
                            <span className="text-muted-foreground capitalize">{k}:</span> <span className="font-medium">{v}</span>
                          </p>
                        ))}
                      </div>
                    )}
                    <p className="pt-0.5 text-xs text-muted-foreground">
                      Submitted {format(new Date(it.addedAt), 'd MMM yyyy')}
                    </p>
                  </div>

                  <div className="flex shrink-0 flex-col items-end gap-2">
                    {it.uploadUrl && (
                      <a href={it.uploadUrl} target="_blank" rel="noreferrer">
                        <Button variant="outline" size="sm" className="h-7 text-xs">
                          <ExternalLink className="mr-1 size-3" />View file
                        </Button>
                      </a>
                    )}
                    <div className="flex gap-1">
                      <Button
                        size="sm"
                        className="h-7 bg-emerald-600 text-xs hover:bg-emerald-700"
                        disabled={acting === it.id}
                        onClick={() => review(it.id, 'verified')}
                      >
                        {acting === it.id ? <Loader2 className="mr-1 size-3 animate-spin" /> : <CheckCircle2 className="mr-1 size-3" />}
                        Verify
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 border-red-200 text-xs text-red-600 hover:bg-red-50"
                        disabled={acting === it.id}
                        onClick={() => review(it.id, 'rejected')}
                      >
                        <XCircle className="mr-1 size-3" />Reject
                      </Button>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
