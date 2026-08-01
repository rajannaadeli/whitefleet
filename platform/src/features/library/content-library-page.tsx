import { BookOpen, GraduationCap } from 'lucide-react';
import { PageHeader } from '@/components/shared/page-header';
import { EmptyState } from '@/components/shared/empty-state';

export function InformationLibrary() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Information Library"
        description="Platform-wide information articles and guides available to all companies."
      />
      <div className="rounded-xl border bg-card p-4">
        <EmptyState
          icon={<BookOpen className="size-6" />}
          title="Information library coming soon"
          description="This section will host knowledge base articles and policies for all WhiteFleet tenants."
        />
      </div>
    </div>
  );
}

export function TrainingLibrary() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Training Library"
        description="Platform-wide training materials and compliance modules for companies."
      />
      <div className="rounded-xl border bg-card p-4">
        <EmptyState
          icon={<GraduationCap className="size-6" />}
          title="Training library coming soon"
          description="Training videos, modules, and compliance courses will appear here."
        />
      </div>
    </div>
  );
}
