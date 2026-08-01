import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { ArrowLeft, Loader2, AlertTriangle, Save } from 'lucide-react';
import { toast } from 'sonner';
import { format } from 'date-fns';
import { useAuth } from '@/hooks/use-auth';
import { useApiQuery } from '@/hooks/use-api';
import { usePlatformSession } from '@/hooks/use-platform-session';
import { updateDocument } from '../companies/api';
import { ROUTES } from '@/lib/constants';
import { PageHeader } from '@/components/shared/page-header';
import { ButtonLink } from '@/components/shared/button-link';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Skeleton } from '@/components/ui/skeleton';
import type { PlatformDocument } from '@/types';

const DOC_TYPES = ['compliance', 'induction', 'policy', 'training', 'contract', 'other'];

function fmt(d: string | null | undefined) {
  if (!d) return '—';
  try { return format(new Date(d), 'dd MMM yyyy, HH:mm'); } catch { return '—'; }
}

export function DocumentDetail() {
  const { id } = useParams<{ id: string }>();
  const { api } = useAuth();
  const { role } = usePlatformSession();

  const { data: data, loading, error } = useApiQuery<{ item: PlatformDocument }>(
    api,
    id ? `/api/platform/documents/${id}` : null,
  );

  const doc = data?.item;
  const [draft, setDraft] = useState<Partial<PlatformDocument>>({});
  const [saving, setSaving] = useState(false);
  const [initialized, setInitialized] = useState(false);

  useEffect(() => {
    if (doc && !initialized) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setDraft({ name: doc.name, type: doc.type ?? 'compliance', expiry_required: doc.expiry_required ?? false });
      setInitialized(true);
    }
  }, [doc, initialized]);

  const isDirty = doc && (
    draft.name !== doc.name ||
    draft.type !== doc.type ||
    draft.expiry_required !== doc.expiry_required
  );

  const handleSave = async () => {
    if (!id) return;
    setSaving(true);
    const result = await updateDocument(api, id, draft);
    setSaving(false);
    if (result.ok) { toast.success('Document updated'); }
    else { toast.error((result as { error: string }).error); }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-9 w-48" />
        <Skeleton className="h-64" />
      </div>
    );
  }

  if (error || !doc) {
    return (
      <div className="flex flex-col items-center gap-4 py-24">
        <AlertTriangle className="size-10 text-destructive" />
        <p>{error || 'Document not found'}</p>
        <ButtonLink to={ROUTES.documents} variant="outline">
          <AlertTriangle className="size-10 text-destructive" />
          Back to Documents
        </ButtonLink>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <ButtonLink to={ROUTES.documents} variant="outline" size="sm">
          <ArrowLeft className="mr-1 size-4" />Back
        </ButtonLink>
        <PageHeader title={doc.name} description={`Last updated ${fmt(doc.updated_at)}`} />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm font-medium text-muted-foreground">Document Details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1.5">
                <Label>Name</Label>
                {role === 'super_admin' ? (
                  <Input value={draft.name ?? ''} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
                ) : (
                  <p className="text-sm font-medium">{doc.name}</p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label>Type</Label>
                {role === 'super_admin' ? (
                  <Select value={draft.type ?? 'compliance'} onValueChange={(v) => setDraft({ ...draft, type: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {DOC_TYPES.map((t) => <SelectItem key={t} value={t} className="capitalize">{t}</SelectItem>)}
                    </SelectContent>
                  </Select>
                ) : (
                  <p className="text-sm font-medium capitalize">{doc.type || '—'}</p>
                )}
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <Label>Expiry Required</Label>
                  <p className="text-xs text-muted-foreground">Workers must provide an expiry date for this document</p>
                </div>
                {role === 'super_admin' ? (
                  <Switch
                    checked={draft.expiry_required ?? false}
                    onCheckedChange={(v) => setDraft({ ...draft, expiry_required: v })}
                  />
                ) : (
                  <p className="text-sm">{doc.expiry_required ? 'Yes' : 'No'}</p>
                )}
              </div>
              {role === 'super_admin' && (
                <div className="flex justify-end border-t pt-4">
                  <Button onClick={handleSave} disabled={saving || !isDirty} size="sm">
                    {saving ? <><Loader2 className="mr-2 size-4 animate-spin" />Saving…</> : <><Save className="mr-2 size-4" />Save changes</>}
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader><CardTitle className="text-sm">Document Info</CardTitle></CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div><p className="text-muted-foreground">Document ID</p><p className="font-mono text-xs break-all">{doc.id}</p></div>
            <div><p className="text-muted-foreground">Created</p><p>{fmt(doc.created_at)}</p></div>
            <div><p className="text-muted-foreground">Last updated</p><p>{fmt(doc.updated_at)}</p></div>
            <div><p className="text-muted-foreground">Status</p><p className="capitalize">{doc.status || '—'}</p></div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
