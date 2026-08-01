import { useState, useCallback } from 'react';
import { Building2, Phone, FileCheck, CheckCircle2, ChevronRight, ChevronLeft, Loader2, LogOut } from 'lucide-react';
import { useAuth } from '@/hooks/use-auth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useNavigate } from 'react-router-dom';
import { ROUTES } from '@/lib/constants';
import { toast } from 'sonner';

// ─── Types ────────────────────────────────────────────────────────────────────

interface CompanyRegistrationPageProps {
  /** Called after successful registration so CompanyGate can re-check the gate. */
  onRegistered: () => void;
}

interface FormData {
  // Step 1 — Company
  companyName: string;
  abn: string;
  suburb: string;
  // Step 2 — Admin contact
  phoneNumber: string;
  address: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  // Step 3 — Consents
  privacyPolicy: boolean;
  termsAndConditions: boolean;
}

type Step = 1 | 2 | 3 | 'done';

const INITIAL: FormData = {
  companyName: '',
  abn: '',
  suburb: '',
  phoneNumber: '',
  address: '',
  city: '',
  state: '',
  postalCode: '',
  country: 'Australia',
  privacyPolicy: false,
  termsAndConditions: false,
};

// ─── Helpers ─────────────────────────────────────────────────────────────────

/** Normalise phone to E.164.  Accepts 04xx, +614xx, 614xx */
function toE164(raw: string): string | null {
  const digits = raw.replace(/\D/g, '');
  if (digits.startsWith('614') && digits.length === 11) return `+${digits}`;
  if (digits.startsWith('04') && digits.length === 10) return `+61${digits.slice(1)}`;
  if (digits.startsWith('0') && digits.length >= 9) return `+61${digits.slice(1)}`;
  if (digits.length >= 10) return `+${digits}`;
  return null;
}

function validateAbn(abn: string): boolean {
  const digits = abn.replace(/\s/g, '');
  if (digits.length !== 11) return false;
  const weights = [10, 1, 3, 5, 7, 9, 11, 13, 15, 17, 19];
  let sum = (parseInt(digits[0]) - 1) * weights[0];
  for (let i = 1; i < 11; i++) sum += parseInt(digits[i]) * weights[i];
  return sum % 89 === 0;
}

// ─── Step Indicator ───────────────────────────────────────────────────────────

function StepIndicator({ current }: { current: Step }) {
  const steps = [
    { n: 1, label: 'Company', icon: Building2 },
    { n: 2, label: 'Contact', icon: Phone },
    { n: 3, label: 'Confirm', icon: FileCheck },
  ];

  return (
    <div className="flex items-center justify-center gap-0 mb-8">
      {steps.map((s, idx) => {
        const done = typeof current === 'number' ? s.n < current : true;
        const active = current === s.n;
        const Icon = s.icon;
        return (
          <div key={s.n} className="flex items-center">
            <div className="flex flex-col items-center gap-1.5">
              <div
                className={`flex size-10 items-center justify-center rounded-full border-2 transition-all duration-300 ${
                  done
                    ? 'border-primary bg-primary text-primary-foreground'
                    : active
                    ? 'border-primary bg-primary/10 text-primary'
                    : 'border-muted-foreground/30 bg-muted text-muted-foreground'
                }`}
              >
                {done ? (
                  <CheckCircle2 className="size-4" />
                ) : (
                  <Icon className="size-4" />
                )}
              </div>
              <span className={`text-xs font-medium ${active ? 'text-primary' : done ? 'text-primary' : 'text-muted-foreground'}`}>
                {s.label}
              </span>
            </div>
            {idx < steps.length - 1 && (
              <div className={`mb-5 h-px w-16 mx-2 transition-colors ${s.n < (typeof current === 'number' ? current : 4) ? 'bg-primary' : 'bg-muted-foreground/20'}`} />
            )}
          </div>
        );
      })}
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

export function CompanyRegistrationPage({ onRegistered }: CompanyRegistrationPageProps) {
  const { api, signOut } = useAuth();
  const navigate = useNavigate();
  const [step, setStep] = useState<Step>(1);
  const [form, setForm] = useState<FormData>(INITIAL);
  const [errors, setErrors] = useState<Partial<Record<keyof FormData, string>>>({});
  const [submitting, setSubmitting] = useState(false);

  const set = (key: keyof FormData, value: string | boolean) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => { const n = { ...e }; delete n[key]; return n; });
  };

  // ── Step validation ────────────────────────────────────────────────────────

  const validateStep1 = useCallback((): boolean => {
    const errs: typeof errors = {};
    if (!form.companyName.trim()) errs.companyName = 'Company name is required';
    if (!form.abn.trim()) {
      errs.abn = 'ABN is required';
    } else if (!validateAbn(form.abn)) {
      errs.abn = 'Invalid ABN — must be 11 digits and pass the checksum';
    }
    if (!form.suburb.trim()) errs.suburb = 'Suburb is required';
    setErrors(errs);
    return Object.keys(errs).length === 0;
  }, [form]);

  const validateStep2 = useCallback((): boolean => {
    const errs: typeof errors = {};
    if (!form.phoneNumber.trim()) {
      errs.phoneNumber = 'Phone number is required';
    } else if (!toE164(form.phoneNumber)) {
      errs.phoneNumber = 'Enter a valid Australian mobile or landline (e.g. 0412 345 678)';
    }
    setErrors(errs);
    return Object.keys(errs).length === 0;
  }, [form]);

  const validateStep3 = useCallback((): boolean => {
    const errs: typeof errors = {};
    if (!form.privacyPolicy) errs.privacyPolicy = 'You must accept the Privacy Policy';
    if (!form.termsAndConditions) errs.termsAndConditions = 'You must accept the Terms & Conditions';
    setErrors(errs);
    return Object.keys(errs).length === 0;
  }, [form]);

  // ── Navigation ─────────────────────────────────────────────────────────────

  const next = () => {
    if (step === 1 && !validateStep1()) return;
    if (step === 2 && !validateStep2()) return;
    setStep((s) => (s as number) + 1 as Step);
  };

  const back = () => setStep((s) => (s as number) - 1 as Step);

  // ── Submit ─────────────────────────────────────────────────────────────────

  const submit = async () => {
    if (!validateStep3()) return;

    const phone = toE164(form.phoneNumber)!;
    setSubmitting(true);

    const result = await api.post<{ company: { id: string } }>('/api/auth/register-company', {
      company: {
        name: form.companyName.trim(),
        abn: form.abn.replace(/\s/g, ''),
        suburb: form.suburb.trim(),
      },
      admin: {
        phoneNumber: phone,
        address: form.address.trim() || undefined,
        city: form.city.trim() || undefined,
        state: form.state.trim() || undefined,
        postalCode: form.postalCode.trim() || undefined,
        country: form.country.trim() || undefined,
      },
      consents: {
        privacyPolicy: form.privacyPolicy,
        termsAndConditions: form.termsAndConditions,
      },
    });

    setSubmitting(false);

    if (!result.ok) {
      toast.error(result.error ?? 'Registration failed. Please try again.');
      return;
    }

    if (result.data?.company?.id) {
      localStorage.setItem('wf_selected_company_id', result.data.company.id);
    }

    setStep('done');
    // Give the toast a moment, then re-trigger the gate check
    setTimeout(() => onRegistered(), 2000);
  };

  // ── Sign out ───────────────────────────────────────────────────────────────

  const handleSignOut = async () => {
    await signOut();
    navigate(ROUTES.signIn, { replace: true });
  };

  // ── Success screen ─────────────────────────────────────────────────────────

  if (step === 'done') {
    return (
      <div className="flex min-h-svh flex-col items-center justify-center gap-5 px-4 text-center">
        <div className="flex size-20 items-center justify-center rounded-full bg-emerald-100">
          <CheckCircle2 className="size-10 text-emerald-600" />
        </div>
        <div>
          <h1 className="text-2xl font-bold">Registration submitted!</h1>
          <p className="mt-2 max-w-sm text-sm text-muted-foreground">
            Your company <strong>{form.companyName}</strong> has been registered. A WhiteFleet admin will review and
            approve your application — you'll be notified via email.
          </p>
        </div>
        <Loader2 className="size-5 animate-spin text-muted-foreground" />
        <p className="text-xs text-muted-foreground">Checking your access…</p>
      </div>
    );
  }

  // ── Form layout ────────────────────────────────────────────────────────────

  return (
    <div className="flex min-h-svh items-center justify-center bg-gradient-to-br from-background via-muted/20 to-background p-4">
      <div className="w-full max-w-lg">

        {/* Header */}
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-lg">
            <Building2 className="size-7" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight">Register your company</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Your account is linked to Supabase. Complete your company profile to access the dashboard.
          </p>
        </div>

        <StepIndicator current={step} />

        {/* Card */}
        <div className="rounded-2xl border bg-card shadow-md p-6 sm:p-8">

          {/* ── Step 1: Company details ── */}
          {step === 1 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-lg font-semibold">Company details</h2>
                <p className="text-sm text-muted-foreground mt-0.5">Tell us about your business</p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="companyName">Company name <span className="text-destructive">*</span></Label>
                <Input
                  id="companyName"
                  placeholder="Acme Pty Ltd"
                  value={form.companyName}
                  onChange={(e) => set('companyName', e.target.value)}
                  className={errors.companyName ? 'border-destructive' : ''}
                />
                {errors.companyName && <p className="text-xs text-destructive">{errors.companyName}</p>}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="abn">ABN (Australian Business Number) <span className="text-destructive">*</span></Label>
                <Input
                  id="abn"
                  placeholder="51 824 753 556"
                  value={form.abn}
                  onChange={(e) => set('abn', e.target.value)}
                  className={errors.abn ? 'border-destructive' : ''}
                />
                {errors.abn ? (
                  <p className="text-xs text-destructive">{errors.abn}</p>
                ) : (
                  <p className="text-xs text-muted-foreground">11-digit number from the ABR</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="suburb">Suburb / Area <span className="text-destructive">*</span></Label>
                <Input
                  id="suburb"
                  placeholder="e.g. Sydney CBD, Melbourne"
                  value={form.suburb}
                  onChange={(e) => set('suburb', e.target.value)}
                  className={errors.suburb ? 'border-destructive' : ''}
                />
                {errors.suburb && <p className="text-xs text-destructive">{errors.suburb}</p>}
              </div>
            </div>
          )}

          {/* ── Step 2: Admin contact ── */}
          {step === 2 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-lg font-semibold">Your contact details</h2>
                <p className="text-sm text-muted-foreground mt-0.5">Used to link you as the company admin</p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="phone">Mobile / Phone number <span className="text-destructive">*</span></Label>
                <Input
                  id="phone"
                  type="tel"
                  placeholder="0412 345 678"
                  value={form.phoneNumber}
                  onChange={(e) => set('phoneNumber', e.target.value)}
                  className={errors.phoneNumber ? 'border-destructive' : ''}
                />
                {errors.phoneNumber ? (
                  <p className="text-xs text-destructive">{errors.phoneNumber}</p>
                ) : (
                  <p className="text-xs text-muted-foreground">Australian mobile or landline</p>
                )}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="address">Street address</Label>
                  <Input id="address" placeholder="123 Main St" value={form.address} onChange={(e) => set('address', e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="city">City</Label>
                  <Input id="city" placeholder="Sydney" value={form.city} onChange={(e) => set('city', e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="state">State</Label>
                  <Input id="state" placeholder="NSW" value={form.state} onChange={(e) => set('state', e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="postalCode">Postcode</Label>
                  <Input id="postalCode" placeholder="2000" value={form.postalCode} onChange={(e) => set('postalCode', e.target.value)} />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="country">Country</Label>
                <Input id="country" value={form.country} onChange={(e) => set('country', e.target.value)} />
              </div>
            </div>
          )}

          {/* ── Step 3: Consents + review ── */}
          {step === 3 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-lg font-semibold">Review & confirm</h2>
                <p className="text-sm text-muted-foreground mt-0.5">Check your details and accept the terms</p>
              </div>

              {/* Summary */}
              <div className="rounded-xl border bg-muted/40 p-4 space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Company</span>
                  <span className="font-medium">{form.companyName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">ABN</span>
                  <span className="font-medium">{form.abn}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Suburb</span>
                  <span className="font-medium">{form.suburb}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Phone</span>
                  <span className="font-medium">{toE164(form.phoneNumber) ?? form.phoneNumber}</span>
                </div>
              </div>

              {/* Consents */}
              <div className="space-y-3">
                <label className="flex items-start gap-3 cursor-pointer group">
                  <input
                    type="checkbox"
                    checked={form.privacyPolicy}
                    onChange={(e) => set('privacyPolicy', e.target.checked)}
                    className="mt-0.5 size-4 rounded border-border accent-primary"
                  />
                  <span className="text-sm leading-snug">
                    I have read and agree to the{' '}
                    <a href="#" className="text-primary underline-offset-2 hover:underline" onClick={(e) => e.preventDefault()}>
                      Privacy Policy
                    </a>
                  </span>
                </label>
                {errors.privacyPolicy && <p className="text-xs text-destructive ml-7">{errors.privacyPolicy}</p>}

                <label className="flex items-start gap-3 cursor-pointer group">
                  <input
                    type="checkbox"
                    checked={form.termsAndConditions}
                    onChange={(e) => set('termsAndConditions', e.target.checked)}
                    className="mt-0.5 size-4 rounded border-border accent-primary"
                  />
                  <span className="text-sm leading-snug">
                    I agree to the{' '}
                    <a href="#" className="text-primary underline-offset-2 hover:underline" onClick={(e) => e.preventDefault()}>
                      Terms & Conditions
                    </a>
                  </span>
                </label>
                {errors.termsAndConditions && <p className="text-xs text-destructive ml-7">{errors.termsAndConditions}</p>}
              </div>
            </div>
          )}

          {/* ── Navigation buttons ── */}
          <div className="mt-8 flex items-center justify-between gap-3">
            {step > 1 ? (
              <Button variant="outline" onClick={back} disabled={submitting} className="gap-1.5">
                <ChevronLeft className="size-4" /> Back
              </Button>
            ) : (
              <Button variant="ghost" size="sm" onClick={handleSignOut} className="gap-1.5 text-muted-foreground">
                <LogOut className="size-3.5" /> Sign out
              </Button>
            )}

            {step < 3 ? (
              <Button onClick={next} className="gap-1.5 ml-auto">
                Continue <ChevronRight className="size-4" />
              </Button>
            ) : (
              <Button onClick={submit} disabled={submitting} className="gap-1.5 ml-auto">
                {submitting ? <Loader2 className="size-4 animate-spin" /> : <FileCheck className="size-4" />}
                {submitting ? 'Submitting…' : 'Submit registration'}
              </Button>
            )}
          </div>
        </div>

        <p className="mt-4 text-center text-xs text-muted-foreground">
          Already registered?{' '}
          <button onClick={handleSignOut} className="text-primary hover:underline underline-offset-2">
            Try a different account
          </button>
        </p>
      </div>
    </div>
  );
}
