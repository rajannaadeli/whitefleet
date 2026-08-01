import { useState } from 'react';
import { useParams } from "react-router-dom";
import { ArrowLeft, Building2, Loader2, AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';
import { format } from 'date-fns';
import { useAuth } from '@/hooks/use-auth';
import { useApiQuery } from '@/hooks/use-api';
import { usePlatformSession } from '@/hooks/use-platform-session';
import { patchCompanyBilling, patchCompanyBusinessType } from './api';
import { ROUTES, BILLING_LABELS } from '@/lib/constants';
import { BillingBadge, RegistrationBadge } from '@/components/shared/status-badge';
import { Button } from '@/components/ui/button';
import { ButtonLink } from '@/components/shared/button-link';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';

function formatWhen(iso: string | null | undefined) {
  if (!iso) return '—';
  try { return format(new Date(iso), 'dd MMM yyyy, HH:mm'); } catch { return String(iso); }
}

function isoToLocal(iso: string | null | undefined) {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 16);
}

function localToIso(local: string) {
  if (!local.trim()) return null;
  const d = new Date(local);
  return isNaN(d.getTime()) ? null : d.toISOString();
}

function fullName(u: Record<string, unknown> | null | undefined): string {
  if (!u) return '—';
  return [u.first_name, u.last_name].filter(Boolean).join(' ') || '—';
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyCompany = Record<string, any>;

export function CompanyDetail() {
  const { id } = useParams<{ id: string }>();
  const { api } = useAuth();
  const { role } = usePlatformSession();

  const { data: company, loading, error } = useApiQuery<AnyCompany>(
    api,
    id ? `/api/platform/companies/${id}` : null,
  );

  // Billing draft
  const [billingDraft, setBillingDraft] = useState('');
  const [periodEndDraft, setPeriodEndDraft] = useState('');
  const [graceDraft, setGraceDraft] = useState('');
  const [noteDraft, setNoteDraft] = useState('');
  const [businessTypeDraft, setBusinessTypeDraft] = useState('');
  const [savingBilling, setSavingBilling] = useState(false);
  const [savingBiz, setSavingBiz] = useState(false);

  // Initialise drafts when company loads
  const initBilling = (c: AnyCompany) => {
    setBillingDraft(c.billing_status || 'unpaid');
    setPeriodEndDraft(isoToLocal(c.subscription_current_period_end));
    setGraceDraft(isoToLocal(c.subscription_grace_until));
    setNoteDraft(c.access_override_note || '');
    setBusinessTypeDraft(c.business_type || '');
  };

  // Only init once when first loaded
  const [initialized, setInitialized] = useState(false);
  if (company && !initialized) {
    initBilling(company);
    setInitialized(true);
  }

  const billingDirty = company && (
    billingDraft !== (company.billing_status || 'unpaid') ||
    periodEndDraft !== isoToLocal(company.subscription_current_period_end) ||
    graceDraft !== isoToLocal(company.subscription_grace_until) ||
    noteDraft !== (company.access_override_note || '')
  );

  const bizDirty = company && businessTypeDraft !== (company.business_type || '');

  const saveBilling = async () => {
    if (!id) return;
    setSavingBilling(true);
    const result = await patchCompanyBilling(api, id, {
      billing_status: billingDraft,
      subscription_current_period_end: localToIso(periodEndDraft),
      subscription_grace_until: localToIso(graceDraft),
      access_override_note: noteDraft.trim() || null,
    });
    setSavingBilling(false);
    if (result.ok) { toast.success('Billing updated'); }
    else { toast.error(result.error); }
  };

  const saveBizType = async () => {
    if (!id) return;
    setSavingBiz(true);
    const result = await patchCompanyBusinessType(api, id, businessTypeDraft.trim() || null);
    setSavingBiz(false);
    if (result.ok) { toast.success('Business type saved'); }
    else { toast.error(result.error); }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-9 w-48" />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2 space-y-4">
            {[1, 2, 3].map((i) => <Skeleton key={i} className="h-48" />)}
          </div>
          <Skeleton className="h-96" />
        </div>
      </div>
    );
  }

  if (error || !company) {
    return (
      <div className="flex flex-col items-center gap-4 py-24">
        <AlertTriangle className="size-10 text-destructive" />
        <p className="font-medium">{error || 'Company not found'}</p>
        <ButtonLink to={ROUTES.companies} variant="outline">Back to Companies</ButtonLink>
      </div>
    );
  }

  const userDetails: AnyCompany[] = company.user_details ?? [];
  const invitedAdmins: AnyCompany[] = company.invited_admins ?? [];

  return (
    <div className="space-y-6">
      {/* Back + title */}
      <div className="flex items-center gap-4">
        <ButtonLink to={ROUTES.companies} variant="outline" size="sm">
          <ArrowLeft className="mr-1 size-4" />
          Back
        </ButtonLink>
        <div className="flex items-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Building2 className="size-5" />
          </div>
          <div>
            <h1 className="font-heading text-xl font-semibold">{company.name}</h1>
            <p className="text-sm text-muted-foreground">{company.suburb || '—'} · ABN {company.abn || '—'}</p>
          </div>
        </div>
        <div className="ml-auto flex gap-2">
          <RegistrationBadge status={company.registration_approval_status} />
          <BillingBadge status={company.billing_status} />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* LEFT — main info */}
        <div className="space-y-6 lg:col-span-2">
          <Tabs defaultValue="overview">
            <TabsList>
              <TabsTrigger value="overview">Overview</TabsTrigger>
              <TabsTrigger value="team">Team ({userDetails.length})</TabsTrigger>
              <TabsTrigger value="invites">Invited Admins ({invitedAdmins.length})</TabsTrigger>
              <TabsTrigger value="consents">Legal & Consents</TabsTrigger>
            </TabsList>

            {/* Overview tab */}
            <TabsContent value="overview" className="mt-4 space-y-4">
              <Card>
                <CardHeader><CardTitle className="text-sm font-medium text-muted-foreground">Company Details</CardTitle></CardHeader>
                <CardContent className="grid grid-cols-2 gap-4 text-sm">
                  <div><p className="text-muted-foreground">Legal name</p><p className="font-medium">{company.name || '—'}</p></div>
                  <div><p className="text-muted-foreground">ABN</p><p className="font-mono font-medium">{company.abn || '—'}</p></div>
                  <div><p className="text-muted-foreground">Suburb / Region</p><p className="font-medium">{company.suburb || '—'}</p></div>
                  <div><p className="text-muted-foreground">Created</p><p className="font-medium">{formatWhen(company.created_at)}</p></div>
                  <div><p className="text-muted-foreground">Business type</p><p className="font-medium">{company.business_type || '—'}</p></div>
                  <div><p className="text-muted-foreground">Plan tier</p><p className="font-medium">{company.plan_tier || '—'}</p></div>
                </CardContent>
              </Card>

              {/* Primary contact */}
              {userDetails.length > 0 && (() => {
                const primary = userDetails.find((u) => String(u.systemrole).toLowerCase() === 'admin') ?? userDetails[0];
                return (
                  <Card>
                    <CardHeader><CardTitle className="text-sm font-medium text-muted-foreground">Primary Contact</CardTitle></CardHeader>
                    <CardContent className="grid grid-cols-2 gap-4 text-sm">
                      <div><p className="text-muted-foreground">Name</p><p className="font-medium">{fullName(primary.users)}</p></div>
                      <div><p className="text-muted-foreground">Email</p><p>{primary.users?.email || '—'}</p></div>
                      <div><p className="text-muted-foreground">Phone</p><p>{primary.phone_number || '—'}</p></div>
                      <div>
                        <p className="text-muted-foreground">Profile</p>
                        <Badge variant="secondary" className={primary.profile_completed ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}>
                          {primary.profile_completed ? 'Complete' : 'Incomplete'}
                        </Badge>
                      </div>
                    </CardContent>
                  </Card>
                );
              })()}
            </TabsContent>

            {/* Team tab */}
            <TabsContent value="team" className="mt-4">
              <Card>
                <CardContent className="p-0">
                  <table className="w-full text-sm">
                    <thead className="border-b">
                      <tr>
                        {['Name', 'Email', 'Phone', 'Role', 'Location'].map((h) => (
                          <th key={h} className="px-4 py-3 text-left text-xs font-medium text-muted-foreground">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {userDetails.length === 0 ? (
                        <tr><td colSpan={5} className="py-12 text-center text-muted-foreground">No contacts linked</td></tr>
                      ) : userDetails.slice(0, 50).map((u, i) => (
                        <tr key={u.user_id ?? i} className="border-b last:border-0 hover:bg-muted/50">
                          <td className="px-4 py-3 font-medium">{fullName(u.users)}</td>
                          <td className="px-4 py-3 text-muted-foreground">{u.users?.email || '—'}</td>
                          <td className="px-4 py-3 text-muted-foreground">{u.phone_number || '—'}</td>
                          <td className="px-4 py-3"><Badge variant="secondary" className="text-xs">{u.systemrole}</Badge></td>
                          <td className="px-4 py-3 text-muted-foreground">{[u.city, u.state].filter(Boolean).join(', ') || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </CardContent>
              </Card>
            </TabsContent>

            {/* Invited admins tab */}
            <TabsContent value="invites" className="mt-4">
              <Card>
                <CardContent className="p-0">
                  <table className="w-full text-sm">
                    <thead className="border-b">
                      <tr>
                        {['Name', 'Email', 'Status', 'Sent'].map((h) => (
                          <th key={h} className="px-4 py-3 text-left text-xs font-medium text-muted-foreground">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {invitedAdmins.length === 0 ? (
                        <tr><td colSpan={4} className="py-12 text-center text-muted-foreground">No additional admins invited at registration</td></tr>
                      ) : invitedAdmins.map((inv) => (
                        <tr key={inv.id} className="border-b last:border-0 hover:bg-muted/50">
                          <td className="px-4 py-3 font-medium">{[inv.first_name, inv.last_name].filter(Boolean).join(' ') || '—'}</td>
                          <td className="px-4 py-3 text-muted-foreground">{inv.email || '—'}</td>
                          <td className="px-4 py-3"><Badge variant="secondary" className="text-xs">{inv.status}</Badge></td>
                          <td className="px-4 py-3 text-muted-foreground">{formatWhen(inv.sent_at || inv.created_at)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </CardContent>
              </Card>
            </TabsContent>

            {/* Consents tab */}
            <TabsContent value="consents" className="mt-4">
              <Card>
                <CardContent className="grid grid-cols-2 gap-4 p-6 text-sm">
                  <div><p className="text-muted-foreground">Registration completed</p><p className="font-medium">{formatWhen(company.registration_completed_at)}</p></div>
                  <div>
                    <p className="text-muted-foreground">Privacy policy</p>
                    <p className={company.registration_consents?.privacyPolicy ? 'text-emerald-600 font-medium' : 'text-muted-foreground'}>
                      {company.registration_consents?.privacyPolicy == null ? 'Not recorded' : company.registration_consents.privacyPolicy ? 'Accepted' : 'Not accepted'}
                    </p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Terms & conditions</p>
                    <p className={company.registration_consents?.termsAndConditions ? 'text-emerald-600 font-medium' : 'text-muted-foreground'}>
                      {company.registration_consents?.termsAndConditions == null ? 'Not recorded' : company.registration_consents.termsAndConditions ? 'Accepted' : 'Not accepted'}
                    </p>
                  </div>
                  <div><p className="text-muted-foreground">Company ID</p><p className="font-mono text-xs break-all">{company.id}</p></div>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </div>

        {/* RIGHT — billing sidebar */}
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle className="text-sm">Billing & Subscription</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              {role === 'super_admin' ? (
                <>
                  <div className="space-y-1.5">
                    <Label className="text-xs">Billing status</Label>
                    <Select value={billingDraft} onValueChange={(v) => setBillingDraft(v ?? 'unpaid')}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {Object.entries(BILLING_LABELS).map(([k, label]) => (
                          <SelectItem key={k} value={k}>{label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">Current period ends</Label>
                    <Input type="datetime-local" value={periodEndDraft} onChange={(e) => setPeriodEndDraft(e.target.value)} className="text-sm" />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">Grace / extension until</Label>
                    <Input type="datetime-local" value={graceDraft} onChange={(e) => setGraceDraft(e.target.value)} className="text-sm" />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">Override note</Label>
                    <Textarea rows={2} value={noteDraft} onChange={(e) => setNoteDraft(e.target.value)} placeholder="Manual comp, payment issue, etc." className="text-sm" />
                  </div>
                  <Button className="w-full" size="sm" disabled={savingBilling || !billingDirty} onClick={saveBilling}>
                    {savingBilling ? <><Loader2 className="mr-2 size-4 animate-spin" />Saving…</> : 'Save billing'}
                  </Button>

                  <div className="border-t pt-4 space-y-3">
                    <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Reporting</p>
                    <div className="space-y-1.5">
                      <Label className="text-xs">Business type</Label>
                      <Input value={businessTypeDraft} onChange={(e) => setBusinessTypeDraft(e.target.value)} placeholder="e.g. logistics, construction" className="text-sm" />
                    </div>
                    <Button variant="outline" className="w-full" size="sm" disabled={savingBiz || !bizDirty} onClick={saveBizType}>
                      {savingBiz ? <><Loader2 className="mr-2 size-4 animate-spin" />Saving…</> : 'Save business type'}
                    </Button>
                  </div>
                </>
              ) : (
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between"><span className="text-muted-foreground">Billing</span><BillingBadge status={company.billing_status} /></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">Registration</span><RegistrationBadge status={company.registration_approval_status} /></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">Period ends</span><span>{formatWhen(company.subscription_current_period_end)}</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">Business type</span><span>{company.business_type || '—'}</span></div>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4 space-y-2 text-sm">
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Plan</p>
              <p className="font-medium">{company.plan_tier || 'No plan assigned'}</p>
              <p className="text-muted-foreground">Stripe: {company.stripe_customer_id || '—'}</p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
