import { useState, useEffect } from 'react';
import { Camera, Loader2, Save, User, Mail, Phone, MapPin, Briefcase, HeartPulse } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/shared/page-header';
import { useApiQuery } from '@/hooks/use-api';
import { useAuth } from '@/hooks/use-auth';
import { useCompany } from '@/hooks/use-company';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { IconButton } from '@/components/shared/icon-button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';

interface UserProfile {
  userId: number;
  email: string;
  firstName: string;
  middleName: string;
  lastName: string;
  scopeCompanyId?: string;
  detail: {
    phoneNumber: string;
    dateOfBirth: string | null;
    gender: string;
    address: string;
    city: string;
    state: string;
    postalCode: string;
    country: string;
    emergencyContactName: string;
    emergencyContactPhone: string;
  };
}

export function ProfilePage() {
  const { api } = useAuth();
  const { companyId, role: companyRole, profilePhoto, name: companyNameFallback } = useCompany();
  const [saving, setSaving] = useState(false);

  const { data: profile, loading } = useApiQuery<UserProfile>(api, `/api/auth/employee-profile-details?companyId=${companyId}`);

  const name = profile ? [profile.firstName, profile.lastName].filter(Boolean).join(' ') : companyNameFallback;
  const initials = name.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase() || 'U';
  const role = companyRole ?? 'Employee';
  const [form, setForm] = useState({
    firstName: '',
    middleName: '',
    lastName: '',
    phoneNumber: '',
    dateOfBirth: '',
    gender: '',
    address: '',
    city: '',
    state: '',
    postalCode: '',
    country: '',
    emergencyContactName: '',
    emergencyContactPhone: '',
  });

  // Populate form when data loads
  useEffect(() => {
    if (profile) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setForm({
        firstName: profile.firstName ?? '',
        middleName: profile.middleName ?? '',
        lastName: profile.lastName ?? '',
        phoneNumber: profile.detail?.phoneNumber ?? '',
        dateOfBirth: profile.detail?.dateOfBirth?.split('T')[0] ?? profile.detail?.dateOfBirth ?? '',
        gender: profile.detail?.gender ?? '' as string,
        address: profile.detail?.address ?? '',
        city: profile.detail?.city ?? '',
        state: profile.detail?.state ?? '',
        postalCode: profile.detail?.postalCode ?? '',
        country: profile.detail?.country ?? '',
        emergencyContactName: profile.detail?.emergencyContactName ?? '',
        emergencyContactPhone: profile.detail?.emergencyContactPhone ?? '',
      });
    }
  }, [profile]);

  const handleSave = async () => {
    setSaving(true);
    const result = await api.patch('/api/auth/employee-profile-details', { ...form, companyId });
    setSaving(false);
    if (result.ok) { toast.success('Profile updated'); }
    else { toast.error('Failed to update profile'); }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <PageHeader title="My Profile" description="Update your personal and contact information" />

      {/* Avatar card */}
      <Card>
        <CardContent className="pt-6">
          <div className="flex items-center gap-5">
            <div className="relative">
              {loading ? (
                <Skeleton className="size-20 rounded-full" />
              ) : (
                <Avatar className="size-20">
                  <AvatarImage src={profilePhoto ?? undefined} />
                  <AvatarFallback className="text-xl bg-primary/10 text-primary font-semibold">{initials}</AvatarFallback>
                </Avatar>
              )}
              <div className="absolute -bottom-1 -right-1">
                <IconButton
                  tooltip="Update photo"
                  className="size-7 rounded-full"
                  onClick={() => toast.info('Photo upload coming soon')}
                >
                  <Camera className="size-3.5" />
                </IconButton>
              </div>
            </div>
            <div>
              {loading ? (
                <div className="space-y-2"><Skeleton className="h-5 w-32" /><Skeleton className="h-4 w-48" /></div>
              ) : (
                <>
                  <p className="text-lg font-semibold">{name}</p>
                  <p className="text-sm text-muted-foreground">{profile?.email}</p>
                  <div className="mt-1.5 flex gap-2">
                    <Badge variant="secondary" className="text-xs capitalize">{role}</Badge>
                  </div>
                </>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Personal info form */}
      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2 text-base"><User className="size-4" />Personal Information</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label>First name</Label>
              <Input value={form.firstName} onChange={(e) => setForm((f) => ({ ...f, firstName: e.target.value }))} placeholder="First name" />
            </div>
            <div className="space-y-1.5">
              <Label>Middle name</Label>
              <Input value={form.middleName} onChange={(e) => setForm((f) => ({ ...f, middleName: e.target.value }))} placeholder="Middle name" />
            </div>
            <div className="space-y-1.5">
              <Label>Last name</Label>
              <Input value={form.lastName} onChange={(e) => setForm((f) => ({ ...f, lastName: e.target.value }))} placeholder="Last name" />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label className="flex items-center gap-1.5"><Mail className="size-3.5" />Email</Label>
              <Input value={profile?.email ?? ''} disabled className="text-muted-foreground" />
              <p className="text-xs text-muted-foreground">Contact your administrator to change your email.</p>
            </div>
            <div className="space-y-1.5">
              <Label className="flex items-center gap-1.5"><Phone className="size-3.5" />Phone</Label>
              <Input value={form.phoneNumber} onChange={(e) => setForm((f) => ({ ...f, phoneNumber: e.target.value }))} placeholder="+61 400 000 000" />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Date of birth</Label>
              <Input type="date" value={form.dateOfBirth} onChange={(e) => setForm((f) => ({ ...f, dateOfBirth: e.target.value }))} />
            </div>
            <div className="space-y-1.5">
              <Label>Gender</Label>
              <Select value={form.gender} onValueChange={(v) => setForm((f) => ({ ...f, gender: v ?? '' }))}>
                <SelectTrigger><SelectValue placeholder="Select gender" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="male">Male</SelectItem>
                  <SelectItem value="female">Female</SelectItem>
                  <SelectItem value="non-binary">Non-binary</SelectItem>
                  <SelectItem value="prefer-not-to-say">Prefer not to say</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          
          <Separator className="my-6" />
          <h3 className="text-sm font-medium flex items-center gap-2 mb-4"><MapPin className="size-4" />Address</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Street address</Label>
              <Input value={form.address} onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))} placeholder="123 Main St" />
            </div>
            <div className="space-y-1.5">
              <Label>City / Suburb</Label>
              <Input value={form.city} onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))} placeholder="Sydney" />
            </div>
            <div className="space-y-1.5">
              <Label>State</Label>
              <Input value={form.state} onChange={(e) => setForm((f) => ({ ...f, state: e.target.value }))} placeholder="NSW" />
            </div>
            <div className="space-y-1.5">
              <Label>Postal code</Label>
              <Input value={form.postalCode} onChange={(e) => setForm((f) => ({ ...f, postalCode: e.target.value }))} placeholder="2000" />
            </div>
            <div className="space-y-1.5">
              <Label>Country</Label>
              <Input value={form.country} onChange={(e) => setForm((f) => ({ ...f, country: e.target.value }))} placeholder="Australia" />
            </div>
          </div>
          
          <Separator className="my-6" />
          <h3 className="text-sm font-medium flex items-center gap-2 mb-4"><HeartPulse className="size-4" />Emergency Contact</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Contact name</Label>
              <Input value={form.emergencyContactName} onChange={(e) => setForm((f) => ({ ...f, emergencyContactName: e.target.value }))} placeholder="Jane Doe" />
            </div>
            <div className="space-y-1.5">
              <Label>Contact phone</Label>
              <Input value={form.emergencyContactPhone} onChange={(e) => setForm((f) => ({ ...f, emergencyContactPhone: e.target.value }))} placeholder="+61 400 000 000" />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Work info */}
      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2 text-base"><Briefcase className="size-4" />Work Details</CardTitle></CardHeader>
        <CardContent>
          <div className="grid gap-4 sm:grid-cols-2">
            {[
              { label: 'Role', value: role },
              { label: 'Company Base', value: profile?.scopeCompanyId ? 'Local Scope' : 'Global Scope' },
            ].map(({ label, value }) => (
              <div key={label} className="rounded-lg border p-3">
                <p className="text-xs text-muted-foreground">{label}</p>
                <p className="mt-0.5 text-sm font-medium capitalize">{value ?? '—'}</p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Button onClick={handleSave} disabled={saving || loading} className="w-full sm:w-auto">
        {saving ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Save className="mr-2 size-4" />}
        {saving ? 'Saving…' : 'Save profile details'}
      </Button>
    </div>
  );
}
