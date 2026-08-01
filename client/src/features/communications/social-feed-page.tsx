import { useState } from 'react';
import { Heart, MessageCircle, Share2, Plus, Trash2 } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { toast } from 'sonner';
import { PageHeader } from '@/components/shared/page-header';
import { EmptyState } from '@/components/shared/empty-state';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { useApiQuery } from '@/hooks/use-api';
import { useAuth } from '@/hooks/use-auth';
import { useCompany } from '@/hooks/use-company';
import { invalidateCache } from '@/lib/api-cache';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { FormSheet } from '@/components/shared/form-sheet';
import { IconButton } from '@/components/shared/icon-button';

// ─── Types ─────────────────────────────────────────────────────────────────────

interface Post {
  id: string;
  title?: string | null;
  body?: string | null;
  category?: string | null;
  createdAt?: string | null;
  authorName?: string | null;
  authorId?: string | null;
  scope?: 'company' | 'global';
  canDelete?: boolean;
}

// ─── Post Card ─────────────────────────────────────────────────────────────────

function PostCard({ post, onDelete, isAdmin }: {
  post: Post;
  onDelete: (id: string) => void;
  isAdmin: boolean;
}) {
  const name = post.authorName || 'Team member';
  const initials = name.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase();
  const canDelete = isAdmin || post.canDelete;

  return (
    <Card className="transition-all hover:shadow-sm">
      <CardContent className="pt-5">
        <div className="flex gap-3">
          <Avatar className="size-9 shrink-0">
            <AvatarFallback className="bg-primary/10 text-primary text-sm">{initials}</AvatarFallback>
          </Avatar>
          <div className="flex-1 min-w-0">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                <p className="font-medium text-sm">{name}</p>
                {post.category && (
                  <Badge variant="secondary" className="text-xs capitalize">{post.category}</Badge>
                )}
                {post.createdAt && (
                  <span className="text-xs text-muted-foreground">
                    {formatDistanceToNow(new Date(post.createdAt), { addSuffix: true })}
                  </span>
                )}
              </div>
              {canDelete && (
                <IconButton
                  tooltip="Delete post"
                  className="shrink-0 -mt-1 text-destructive"
                  onClick={() => onDelete(post.id)}
                >
                  <Trash2 className="size-4" />
                </IconButton>
              )}
            </div>

            {post.title && post.title !== 'Team Update' && (
              <p className="mt-1.5 text-sm font-semibold">{post.title}</p>
            )}
            {post.body && (
              <p className="mt-1.5 text-sm whitespace-pre-line text-foreground/90">{post.body}</p>
            )}

            <div className="mt-3 flex items-center gap-4 text-muted-foreground">
              <button className="flex items-center gap-1.5 text-xs transition-colors hover:text-rose-500">
                <Heart className="size-4" />0
              </button>
              <button className="flex items-center gap-1.5 text-xs hover:text-primary">
                <MessageCircle className="size-4" />0
              </button>
              <button className="flex items-center gap-1.5 text-xs hover:text-primary">
                <Share2 className="size-4" />Share
              </button>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function PostSkeleton() {
  return (
    <Card>
      <CardContent className="pt-5">
        <div className="flex gap-3">
          <Skeleton className="size-9 rounded-full shrink-0" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-4 w-24" />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

// ─── Main Page ─────────────────────────────────────────────────────────────────

const CATEGORIES = ['general', 'announcement', 'safety', 'training', 'recognition', 'update'];
const MAX_BODY = 1000;
const CACHE_KEY_ADMIN = '/api/auth/company-operations-posts';
const CACHE_KEY_EMPLOYEE = '/api/auth/employee-posts';

export function SocialFeedPage() {
  const { api } = useAuth();
  const { companyId, role } = useCompany();
  const isAdmin = role === 'admin';

  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [category, setCategory] = useState('general');
  const [posting, setPosting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Admin uses the admin endpoint (returns {items, total}), others use employee endpoint (returns {data: []})
  const adminKey = `${CACHE_KEY_ADMIN}?companyId=${companyId}`;
  const employeeKey = `${CACHE_KEY_EMPLOYEE}?companyId=${companyId}`;

  const { data: adminRaw, loading: adminLoading, refetch: refetchAdmin } = useApiQuery<any>(
    api, isAdmin ? adminKey : null as any,
  );
  const { data: employeeRaw, loading: employeeLoading, refetch: refetchEmployee } = useApiQuery<any>(
    api, !isAdmin ? employeeKey : null as any,
  );

  const loading = isAdmin ? adminLoading : employeeLoading;

  const posts: Post[] = isAdmin
    ? ((adminRaw as any)?.data?.items ?? (adminRaw as any)?.items ?? []).map((p: any) => ({
        id: p.id,
        title: p.title,
        body: p.body,
        category: p.category,
        createdAt: p.createdAt,
        authorName: p.authorName,
        authorId: p.authorId,
        canDelete: true,
      }))
    : ((employeeRaw as any)?.data ?? []).map((p: any) => ({
        id: p.id,
        title: p.title,
        body: p.body,
        category: p.category,
        createdAt: p.createdAt,
        authorName: p.authorName,
        authorId: p.authorId,
        canDelete: p.canDelete ?? false,
      }));

  const handlePost = async () => {
    if (!body.trim()) { toast.error('Write something first'); return; }
    if (body.length > MAX_BODY) { toast.error(`Maximum ${MAX_BODY} characters`); return; }
    setPosting(true);
    const result = await api.post('/api/auth/company-operations-posts', {
      title: title.trim() || 'Team Update',
      body: body.trim(),
      category,
      companyId,
    });
    setPosting(false);
    if (result.ok) {
      toast.success('Post published!');
      setTitle(''); setBody(''); setCategory('general'); setOpen(false);
      invalidateCache(adminKey);
      invalidateCache(employeeKey);
      refetchAdmin?.();
    } else {
      toast.error((result as any).error || 'Failed to publish post');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    const result = await api.delete(`/api/auth/company-operations-posts/${deleteTarget}`);
    setDeleting(false);
    if (result.ok) {
      toast.success('Post deleted');
      setDeleteTarget(null);
      invalidateCache(adminKey);
      invalidateCache(employeeKey);
      isAdmin ? refetchAdmin?.() : refetchEmployee?.();
    } else {
      toast.error((result as any).error || 'Failed to delete post');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Social Feed"
        description="Company news and team updates"
        action={
          isAdmin
            ? <Button size="sm" onClick={() => setOpen(true)}><Plus className="mr-1.5 size-4" />New post</Button>
            : undefined
        }
      />

      <div className="space-y-4">
        {loading
          ? Array.from({ length: 3 }).map((_, i) => <PostSkeleton key={i} />)
          : posts.length === 0
            ? (
              <EmptyState
                icon={<MessageCircle className="size-6" />}
                title="No posts yet"
                description={isAdmin ? 'Share the first update with your team.' : 'No company updates yet. Check back later.'}
                action={isAdmin ? { label: 'Write a post', onClick: () => setOpen(true) } : undefined}
              />
            )
            : posts.map((p) => (
              <PostCard
                key={String(p.id)}
                post={p}
                isAdmin={isAdmin}
                onDelete={setDeleteTarget}
              />
            ))
        }
      </div>

      {/* Create post sheet */}
      <FormSheet
        open={open}
        onOpenChange={setOpen}
        title="New Post"
        onSave={handlePost}
        saving={posting}
        saveLabel="Publish"
      >
        <div className="py-2 space-y-4">
          <div className="space-y-1.5">
            <Label>Title <span className="text-muted-foreground text-xs">(optional)</span></Label>
            <Input
              placeholder="e.g. Safety reminder, Site update…"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={200}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Category</Label>
            <div className="flex flex-wrap gap-2">
              {CATEGORIES.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCategory(c)}
                  className={`rounded-full border px-3 py-1 text-xs capitalize transition-colors ${
                    category === c
                      ? 'bg-primary text-primary-foreground border-primary'
                      : 'hover:bg-muted'
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Message <span className="text-destructive">*</span></Label>
            <Textarea
              placeholder="What's on your mind? Share an update with your team…"
              value={body}
              onChange={(e) => setBody(e.target.value)}
              rows={5}
              className="resize-none"
              maxLength={MAX_BODY}
            />
            <p className={`text-xs text-right ${body.length > MAX_BODY * 0.9 ? 'text-amber-600' : 'text-muted-foreground'}`}>
              {body.length}/{MAX_BODY}
            </p>
          </div>
        </div>
      </FormSheet>

      {/* Delete confirmation */}
      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(v) => !v && setDeleteTarget(null)}
        title="Delete Post"
        description="This will permanently delete the post for everyone. This cannot be undone."
        confirmLabel="Delete"
        destructive
        loading={deleting}
        onConfirm={handleDelete}
      />
    </div>
  );
}
