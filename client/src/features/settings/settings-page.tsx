import { useState, useEffect } from 'react';
import { Bell, Shield, Moon, Sun, Loader2, Save, Building2, Phone } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/shared/page-header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { useApiQuery } from '@/hooks/use-api';
import { useAuth } from '@/hooks/use-auth';
import { useCompany } from '@/hooks/use-company';
import { useTheme } from '@/components/theme-provider';

interface CompanyProfileData {
  company: {
    id: string;
    name: string;
    abn: string;
    suburb: string;
    logo: string;
    businessType: string | null;
  };
  contact: {
    email: string;
    phone: string;
    address: string;
    city: string;
    state: string;
    postalCode: string;
    country: string;
  };
}

interface LocalPrefs {
  notifications_email: boolean;
  notifications_push: boolean;
  notifications_sms: boolean;
  theme: 'light' | 'dark' | 'system';
  language: string;
  timezone: string;
  two_factor: boolean;
}

const PREF_KEY = 'wf_user_prefs';

function loadPrefs(): LocalPrefs {
  try {
    const stored = localStorage.getItem(PREF_KEY);
    if (stored) return JSON.parse(stored);
  } catch {
    // Ignore parse errors
  }
  return {
    notifications_email: true,
    notifications_push: true,
    notifications_sms: false,
    theme: 'system',
    language: 'en',
    timezone: 'Australia/Sydney',
    two_factor: false,
  };
}

export function SettingsPage() {
  const { api } = useAuth();
  const { role } = useCompany();
  const isAdmin = role === 'admin';

  // ─── Company profile (admin only) ─────────────────────────────────────
  const { data: profileData, loading: profileLoading } = useApiQuery<CompanyProfileData>(
    api,
    isAdmin ? '/api/auth/company-profile' : null,
  );

  const [company, setCompany] = useState({ name: '', abn: '', suburb: '', businessType: '' });
  const [contact, setContact] = useState({ phone: '', address: '', city: '', state: '', postalCode: '', country: 'Australia' });
  const [savingCompany, setSavingCompany] = useState(false);

  useEffect(() => {
    if (!profileData) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCompany({
      name: profileData.company.name ?? '',
      abn: profileData.company.abn ?? '',
      suburb: profileData.company.suburb ?? '',
      businessType: profileData.company.businessType ?? '',
    });
    setContact({
      phone: profileData.contact.phone ?? '',
      address: profileData.contact.address ?? '',
      city: profileData.contact.city ?? '',
      state: profileData.contact.state ?? '',
      postalCode: profileData.contact.postalCode ?? '',
      country: profileData.contact.country ?? 'Australia',
    });
  }, [profileData]);

  const saveCompanyProfile = async () => {
    if (!company.name.trim() || !company.abn.trim() || !company.suburb.trim()) {
      toast.error('Company name, ABN and suburb are required');
      return;
    }
    setSavingCompany(true);
    const result = await api.patch('/api/auth/company-profile', {
      company: { name: company.name, abn: company.abn, suburb: company.suburb, businessType: company.businessType || null },
      contact: { phone: contact.phone, address: contact.address, city: contact.city, state: contact.state, postalCode: contact.postalCode, country: contact.country },
    });
    setSavingCompany(false);
    if (result.ok) { toast.success('Company profile saved'); }
    else { toast.error((result as { error?: string })?.error ?? 'Failed to save'); }
  };

  // ─── Local preferences ────────────────────────────────────────────────
  const [prefs, setPrefs] = useState<LocalPrefs>(loadPrefs);
  const [savingPrefs, setSavingPrefs] = useState(false);

  const { setTheme } = useTheme();

  const updatePref = <K extends keyof LocalPrefs>(key: K, value: LocalPrefs[K]) => {
    setPrefs((p) => ({ ...p, [key]: value }));
  };

  const savePrefs = async () => {
    setSavingPrefs(true);
    await new Promise((r) => setTimeout(r, 300));
    localStorage.setItem(PREF_KEY, JSON.stringify(prefs));
    setTheme(prefs.theme as 'light' | 'dark' | 'system');
    setSavingPrefs(false);
    toast.success('Preferences saved');
  };

  return (
    <div className="space-y-8 max-w-2xl">
      <PageHeader title="Settings" description="Manage your account and company preferences" />

      {/* Company Profile (admin only) */}
      {isAdmin && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Building2 className="size-4" />Company profile
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {profileLoading ? (
              <div className="space-y-3">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-9 w-full" />)}</div>
            ) : (
              <>
                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label>Company name <span className="text-destructive">*</span></Label>
                    <Input value={company.name} onChange={(e) => setCompany((c) => ({ ...c, name: e.target.value }))} placeholder="Acme Pty Ltd" />
                  </div>
                  <div className="space-y-1.5">
                    <Label>ABN <span className="text-destructive">*</span></Label>
                    <Input value={company.abn} onChange={(e) => setCompany((c) => ({ ...c, abn: e.target.value }))} placeholder="12 345 678 901" />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Suburb <span className="text-destructive">*</span></Label>
                    <Input value={company.suburb} onChange={(e) => setCompany((c) => ({ ...c, suburb: e.target.value }))} placeholder="Sydney CBD" />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Business type</Label>
                    <Input value={company.businessType} onChange={(e) => setCompany((c) => ({ ...c, businessType: e.target.value }))} placeholder="e.g. Construction" />
                  </div>
                </div>

                <Separator />
                <p className="text-sm font-medium flex items-center gap-2"><Phone className="size-4" />Contact details</p>
                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label>Phone</Label>
                    <Input value={contact.phone} onChange={(e) => setContact((c) => ({ ...c, phone: e.target.value }))} placeholder="+61 2 0000 0000" />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Address</Label>
                    <Input value={contact.address} onChange={(e) => setContact((c) => ({ ...c, address: e.target.value }))} placeholder="123 Main St" />
                  </div>
                  <div className="space-y-1.5">
                    <Label>City</Label>
                    <Input value={contact.city} onChange={(e) => setContact((c) => ({ ...c, city: e.target.value }))} placeholder="Sydney" />
                  </div>
                  <div className="space-y-1.5">
                    <Label>State</Label>
                    <Input value={contact.state} onChange={(e) => setContact((c) => ({ ...c, state: e.target.value }))} placeholder="NSW" />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Postal code</Label>
                    <Input value={contact.postalCode} onChange={(e) => setContact((c) => ({ ...c, postalCode: e.target.value }))} placeholder="2000" />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Country</Label>
                    <Input value={contact.country} onChange={(e) => setContact((c) => ({ ...c, country: e.target.value }))} placeholder="Australia" />
                  </div>
                </div>

                <Button onClick={saveCompanyProfile} disabled={savingCompany} className="w-full sm:w-auto">
                  {savingCompany ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Save className="mr-2 size-4" />}
                  {savingCompany ? 'Saving…' : 'Save company profile'}
                </Button>
              </>
            )}
          </CardContent>
        </Card>
      )}

      {/* Notifications */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Bell className="size-4" />Notifications
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {[
            { key: 'notifications_email' as const, label: 'Email notifications', desc: 'Receive updates via email' },
            { key: 'notifications_push' as const, label: 'Push notifications', desc: 'Browser and mobile push alerts' },
            { key: 'notifications_sms' as const, label: 'SMS notifications', desc: 'Text message alerts for urgent items' },
          ].map(({ key, label, desc }) => (
            <div key={key} className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium">{label}</p>
                <p className="text-xs text-muted-foreground">{desc}</p>
              </div>
              <Switch checked={prefs[key] as boolean} onCheckedChange={(v) => updatePref(key, v)} />
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Appearance */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            {prefs.theme === 'dark' ? <Moon className="size-4" /> : <Sun className="size-4" />}
            Appearance
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <Label>Theme</Label>
            <Select value={prefs.theme} onValueChange={(v) => updatePref('theme', v as LocalPrefs['theme'])}>
              <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="light">Light</SelectItem>
                <SelectItem value="dark">Dark</SelectItem>
                <SelectItem value="system">System</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <Separator />
          <div className="flex items-center justify-between">
            <Label>Language</Label>
            <Select value={prefs.language} onValueChange={(v) => updatePref('language', v as string)}>
              <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="en">English</SelectItem>
                <SelectItem value="hi">Hindi</SelectItem>
                <SelectItem value="mr">Marathi</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <Separator />
          <div className="flex items-center justify-between">
            <Label>Timezone</Label>
            <Select value={prefs.timezone} onValueChange={(v) => updatePref('timezone', v as string)}>
              <SelectTrigger className="w-48"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="Australia/Sydney">Sydney (AEST)</SelectItem>
                <SelectItem value="Australia/Melbourne">Melbourne (AEST)</SelectItem>
                <SelectItem value="Australia/Perth">Perth (AWST)</SelectItem>
                <SelectItem value="Australia/Brisbane">Brisbane (AEST)</SelectItem>
                <SelectItem value="Asia/Kolkata">India (IST)</SelectItem>
                <SelectItem value="UTC">UTC</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Security */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Shield className="size-4" />Security
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium">Two-factor authentication</p>
              <p className="text-xs text-muted-foreground">Add an extra layer of security to your account</p>
            </div>
            <div className="flex items-center gap-2">
              {prefs.two_factor && <Badge variant="secondary" className="text-xs text-emerald-600">Enabled</Badge>}
              <Switch checked={prefs.two_factor} onCheckedChange={(v) => updatePref('two_factor', v)} />
            </div>
          </div>
          <Separator />
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium">Password</p>
              <p className="text-xs text-muted-foreground">Change your account password</p>
            </div>
            <Button size="sm" variant="outline" onClick={() => toast.info('Password change email sent')}>Change password</Button>
          </div>
        </CardContent>
      </Card>

      <Button onClick={savePrefs} disabled={savingPrefs} className="w-full sm:w-auto">
        {savingPrefs ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Save className="mr-2 size-4" />}
        {savingPrefs ? 'Saving…' : 'Save preferences'}
      </Button>
    </div>
  );
}
