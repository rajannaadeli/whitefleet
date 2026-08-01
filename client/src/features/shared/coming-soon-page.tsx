import { Construction } from 'lucide-react';

export function ComingSoonPage() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 py-20 text-center">
      <div className="flex size-16 items-center justify-center rounded-full bg-muted">
        <Construction className="size-8 text-muted-foreground" />
      </div>
      <div>
        <h2 className="text-lg font-semibold">Coming Soon</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          This module is being built. Check back soon.
        </p>
      </div>
    </div>
  );
}
