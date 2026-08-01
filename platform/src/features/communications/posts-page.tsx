import { useState } from 'react';
import { Megaphone, Plus, Clock } from 'lucide-react';
import { toast } from 'sonner';
import { formatDistanceToNow } from 'date-fns';
import { useAuth } from '@/hooks/use-auth';
import { useApiQuery } from '@/hooks/use-api';
import { usePlatformSession } from '@/hooks/use-platform-session';
import { createPlatformPost, type PlatformPost } from '../library/api';
import { PageHeader } from '@/components/shared/page-header';
import { EmptyState } from '@/components/shared/empty-state';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Card, CardContent } from '@/components/ui/card';
import { FormSheet } from '@/components/shared';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';

const CATEGORIES = ['general', 'news', 'update', 'celebration'] as const;

const CATEGORY_STYLES: Record<string, string> = {
  news: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400',
  update: 'bg-cyan-100 text-cyan-700 dark:bg-cyan-900/30 dark:text-cyan-400',
  celebration: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400',
  general: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
};

function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function relativeTime(iso: string | undefined) {
  if (!iso) return '';
  try { return formatDistanceToNow(new Date(iso), { addSuffix: true }); } catch { return ''; }
}

export function PlatformPosts() {
  const { api } = useAuth();
  const { role } = usePlatformSession();
  const [refreshKey, setRefreshKey] = useState(0);
  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState({ title: '', body: '', category: 'general' });

  const { data, loading } = useApiQuery<{ items: PlatformPost[] }>(
    api,
    `/api/platform/operations-posts?take=50&_k=${refreshKey}`,
  );
  const posts = data?.items ?? [];

  const handleCreate = async () => {
    if (!draft.title.trim() || !draft.body.trim()) { toast.error('Title and content are required'); return; }
    setCreating(true);
    const result = await createPlatformPost(api, { title: draft.title.trim(), body: draft.body.trim(), category: draft.category });
    setCreating(false);
    if (result.ok) {
      toast.success('Post published');
      setShowCreate(false);
      setDraft({ title: '', body: '', category: 'general' });
      setRefreshKey((k) => k + 1);
    } else {
      toast.error((result as { error?: string }).error ?? 'Failed to publish');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Platform Posts"
        description="Announcements and updates broadcast to all WhiteFleet companies."
        action={
          role === 'super_admin' ? (
            <Button size="sm" onClick={() => setShowCreate(true)}>
              <Plus className="mr-2 size-4" />New post
            </Button>
          ) : undefined
        }
      />

      {loading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((i) => <div key={i} className="h-36 animate-pulse rounded-xl bg-muted" />)}
        </div>
      ) : posts.length === 0 ? (
        <EmptyState
          icon={<Megaphone className="size-6" />}
          title="No posts yet"
          description="Platform-wide announcements will appear here."
          action={role === 'super_admin' ? { label: 'Write first post', onClick: () => setShowCreate(true) } : undefined}
        />
      ) : (
        <div className="space-y-4">
          {posts.map((post) => (
            <Card key={post.id} className="overflow-hidden">
              <CardContent className="p-5">
                <div className="flex items-start gap-4">
                  <Avatar className="size-10 shrink-0">
                    <AvatarFallback className="bg-primary/10 text-primary font-semibold text-sm">
                      {initials(post.authorName ?? 'Platform')}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <span className="font-semibold">{post.authorName ?? 'Platform'}</span>
                      <Badge
                        variant="secondary"
                        className={`capitalize text-xs ${CATEGORY_STYLES[post.category] ?? CATEGORY_STYLES.general}`}
                      >
                        {post.category || 'general'}
                      </Badge>
                      <span className="flex items-center gap-1 text-xs text-muted-foreground ml-auto">
                        <Clock className="size-3" />
                        {relativeTime(post.createdAt ?? post.created_at)}
                      </span>
                    </div>
                    <h3 className="font-semibold text-base mb-1">{post.title}</h3>
                    <p className="text-sm text-muted-foreground whitespace-pre-line line-clamp-4">{post.body}</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <FormSheet
        open={showCreate}
        onOpenChange={setShowCreate}
        title="New Platform Post"
        onSave={handleCreate}
        saving={creating}
        saveLabel="Publish post"
      >
        <div className="space-y-4 px-6">
          <div className="space-y-1.5">
            <Label>Title <span className="text-destructive">*</span></Label>
            <Input placeholder="Post title…" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label>Content <span className="text-destructive">*</span></Label>
            <Textarea placeholder="What would you like to announce?" rows={5} value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label>Category</Label>
            <div className="flex flex-wrap gap-2">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setDraft({ ...draft, category: cat })}
                  className={`rounded-full px-3 py-1 text-xs font-medium capitalize transition-all ${
                    draft.category === cat
                      ? 'ring-2 ring-primary ' + (CATEGORY_STYLES[cat] ?? CATEGORY_STYLES.general)
                      : 'border ' + (CATEGORY_STYLES[cat] ?? CATEGORY_STYLES.general)
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>
        </div>
      </FormSheet>
    </div>
  );
}
