import { MessageCircle } from 'lucide-react';
import { PageHeader } from '@/components/shared/page-header';
import { EmptyState } from '@/components/shared/empty-state';

export function ChatsPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="Messages" description="Platform-level conversations with company administrators." />
      <div className="rounded-xl border bg-card p-4">
        <EmptyState
          icon={<MessageCircle className="size-6" />}
          title="Messaging coming soon"
          description="Direct messaging with company admins will be available in a future release."
        />
      </div>
    </div>
  );
}
