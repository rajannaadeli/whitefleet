import { useState } from 'react';
import { Loader2, Save, User } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/use-auth';
import { usePlatformSession } from '@/hooks/use-platform-session';
import { PLATFORM_ROLE_LABELS } from '@/lib/constants';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const TIMEZONES = ['UTC', 'Australia/Sydney', 'Australia/Melbourne', 'Australia/Brisbane', 'Asia/Kolkata', 'America/New_York', 'Europe/London'];
const LANGUAGES = [{ value: 'en', label: 'English' }, { value: 'ar', label: 'العربية' }];

export function GeneralSettings() {
  const { user } = useAuth();
  const { role, email } = usePlatformSession();
  const [tz, setTz] = useState('Australia/Sydney');
  const [lang, setLang] = useState('en');
  const [saving, setSaving] = useState(false);

  const fullName = user?.user_metadata?.full_name ?? (user?.email ?? email).split('@')[0];
  const roleLabel = PLATFORM_ROLE_LABELS[role] ?? 'Platform';

  const handleSave = async () => {
    setSaving(true);
    await new Promise((r) => setTimeout(r, 600));
    setSaving(false);
    toast.success('Preferences saved');
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold">General Settings</h2>
        <p className="text-sm text-muted-foreground">Manage your profile information and locale preferences.</p>
      </div>

      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2 text-base"><User className="size-4" />Profile Information</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Display name</Label>
              <Input value={fullName} readOnly className="bg-muted" />
            </div>
            <div className="space-y-1.5">
              <Label>Email</Label>
              <Input value={user?.email ?? email} readOnly className="bg-muted" type="email" />
            </div>
            <div className="space-y-1.5">
              <Label>Role</Label>
              <Input value={roleLabel} readOnly className="bg-muted" />
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Locale Preferences</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Language</Label>
              <Select value={lang} onValueChange={(v) => setLang(v ?? 'en')}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {LANGUAGES.map((l) => <SelectItem key={l.value} value={l.value}>{l.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Time zone</Label>
              <Select value={tz} onValueChange={(v) => setTz(v ?? 'UTC')}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {TIMEZONES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="flex justify-end pt-2">
            <Button size="sm" onClick={handleSave} disabled={saving}>
              {saving ? <><Loader2 className="mr-2 size-4 animate-spin" />Saving…</> : <><Save className="mr-2 size-4" />Save preferences</>}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
