import { useState } from 'react';
import { Moon, Sun, Laptop, Save, Loader2, Palette } from 'lucide-react';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

const THEMES = [
  { value: 'system', label: 'System', icon: Laptop, description: 'Follow your OS preference' },
  { value: 'light', label: 'Light', icon: Sun, description: 'Always light mode' },
  { value: 'dark', label: 'Dark', icon: Moon, description: 'Always dark mode' },
];

const DENSITIES = [
  { value: 'comfortable', label: 'Comfortable', description: 'More spacing, easier to read' },
  { value: 'compact', label: 'Compact', description: 'Less whitespace, more content' },
];

export function AppearanceSettings() {
  const [theme, setTheme] = useState('system');
  const [density, setDensity] = useState('comfortable');
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    // Apply theme
    if (theme === 'dark') document.documentElement.classList.add('dark');
    else if (theme === 'light') document.documentElement.classList.remove('dark');
    else {
      if (window.matchMedia('(prefers-color-scheme: dark)').matches) document.documentElement.classList.add('dark');
      else document.documentElement.classList.remove('dark');
    }
    setSaving(true);
    await new Promise((r) => setTimeout(r, 500));
    setSaving(false);
    toast.success('Appearance preferences saved');
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold">Appearance</h2>
        <p className="text-sm text-muted-foreground">Customise how the platform looks for you.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Palette className="size-4" />Theme
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {THEMES.map((t) => (
              <button
                key={t.value}
                type="button"
                onClick={() => setTheme(t.value)}
                className={cn(
                  'flex flex-col items-center gap-3 rounded-xl border-2 p-4 transition-all',
                  theme === t.value
                    ? 'border-primary bg-primary/5'
                    : 'border-border hover:border-primary/40 hover:bg-muted/50',
                )}
              >
                <div className={cn('flex size-12 items-center justify-center rounded-full', theme === t.value ? 'bg-primary text-primary-foreground' : 'bg-muted')}>
                  <t.icon className="size-6" />
                </div>
                <div className="text-center">
                  <p className="font-medium text-sm">{t.label}</p>
                  <p className="text-xs text-muted-foreground">{t.description}</p>
                </div>
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Display Density</CardTitle></CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {DENSITIES.map((d) => (
              <button
                key={d.value}
                type="button"
                onClick={() => setDensity(d.value)}
                className={cn(
                  'flex flex-col items-start gap-1 rounded-xl border-2 p-4 text-left transition-all',
                  density === d.value ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/40 hover:bg-muted/50',
                )}
              >
                <p className="font-medium text-sm">{d.label}</p>
                <p className="text-xs text-muted-foreground">{d.description}</p>
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button size="sm" onClick={handleSave} disabled={saving}>
          {saving ? <><Loader2 className="mr-2 size-4 animate-spin" />Applying…</> : <><Save className="mr-2 size-4" />Apply theme</>}
        </Button>
      </div>
    </div>
  );
}
