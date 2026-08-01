import { useLocation } from 'react-router-dom';
import { Card, CardContent } from '@/components/ui/card';
import { Settings } from 'lucide-react';

export function SettingsPlaceholder() {
  const { pathname } = useLocation();
  const label = pathname.split('/').filter(Boolean).pop() ?? 'Settings';
  const title = label.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

  return (
    <Card>
      <CardContent className="flex flex-col items-center gap-3 py-16 text-center text-muted-foreground">
        <Settings className="size-10" />
        <p className="font-medium">{title}</p>
        <p className="text-sm">This settings section is coming soon.</p>
      </CardContent>
    </Card>
  );
}
