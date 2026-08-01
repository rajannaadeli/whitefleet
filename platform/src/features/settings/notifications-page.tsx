import { useState } from 'react';
import { Save, Bell, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Button } from '@/components/ui/button';

interface NotifPref {
  label: string;
  description: string;
  key: string;
}

const PREFS: NotifPref[] = [
  { key: 'new_registration', label: 'New company registration', description: 'Alert when a new company registers for review.' },
  { key: 'approval_action', label: 'Approval actions', description: 'Notify when a registration is approved or rejected.' },
  { key: 'billing_event', label: 'Billing events', description: 'Stripe payment failures, new subscriptions, cancellations.' },
  { key: 'platform_posts', label: 'Platform posts', description: 'New announcements published to all companies.' },
  { key: 'worker_flags', label: 'Worker flags', description: 'Workers flagged for review or visibility changes.' },
];

export function NotificationSettings() {
  const [prefs, setPrefs] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(PREFS.map((p) => [p.key, true]))
  );
  const [saving, setSaving] = useState(false);

  const toggle = (key: string) => setPrefs((prev) => ({ ...prev, [key]: !prev[key] }));

  const handleSave = async () => {
    setSaving(true);
    await new Promise((r) => setTimeout(r, 600));
    setSaving(false);
    toast.success('Notification preferences saved');
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold">Notifications</h2>
        <p className="text-sm text-muted-foreground">Control which platform events trigger notifications for your account.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Bell className="size-4" />Notification Preferences
          </CardTitle>
        </CardHeader>
        <CardContent className="divide-y">
          {PREFS.map((pref) => (
            <div key={pref.key} className="flex items-center justify-between py-4 first:pt-0 last:pb-0">
              <div className="space-y-0.5 pr-8">
                <Label className="text-sm font-medium cursor-pointer" htmlFor={pref.key}>{pref.label}</Label>
                <p className="text-xs text-muted-foreground">{pref.description}</p>
              </div>
              <Switch
                id={pref.key}
                checked={prefs[pref.key]}
                onCheckedChange={() => toggle(pref.key)}
              />
            </div>
          ))}
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button size="sm" onClick={handleSave} disabled={saving}>
          {saving ? <><Loader2 className="mr-2 size-4 animate-spin" />Saving…</> : <><Save className="mr-2 size-4" />Save preferences</>}
        </Button>
      </div>
    </div>
  );
}
