import { useState, useMemo } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft, Mail, Phone, MapPin, Shield,
  Loader2, UserX, FileText, CheckCircle2, XCircle,
  Clock, AlertTriangle, ExternalLink, Users, CalendarClock, ClipboardList, Briefcase,
  X, Download, Wallet,
} from 'lucide-react';

import { format, differenceInDays } from 'date-fns';
import { toast } from 'sonner';
import { DesignationSelect } from '@/components/shared/designation-select';
import { PageHeader } from '@/components/shared/page-header';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { StatusBadge } from '@/components/shared/status-badge';
import { useApiQuery } from '@/hooks/use-api';
import { useAuth } from '@/hooks/use-auth';
import { useRole } from '@/hooks/use-role';
import { invalidateCache } from '@/lib/api-cache';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { IconButton } from '@/components/shared/icon-button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Label } from '@/components/ui/label';

import { ROUTES, COMPANY_ROLE_LABELS } from '@/lib/constants';
import type { EmployeeDetail, EmployeeDocumentRequirement, CompanyRole, CompanyGroup, TaskInstance } from '@/types';
import { useCompany } from '@/hooks/use-company';

// ─── Mini helpers ─────────────────────────────────────────────────────────────

function InfoRow({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value?: string | null;
  icon?: React.ComponentType<{ className?: string }>;
}) {
  if (!value) return null;
  return (
    <div className="flex items-start gap-3">
      {Icon && <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />}
      <div className="min-w-0">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="text-sm font-medium break-words">{value}</p>
      </div>
    </div>
  );
}


function FieldSkeleton() {
  return <Skeleton className="h-10 w-full" />;
}

// ─── Tab: Profile ─────────────────────────────────────────────────────────────

function ProfileTab({
  emp,
  loading,
  onRelease,
}: {
  emp?: EmployeeDetail;
  loading: boolean;
  onRelease?: () => void;
}) {
  const fullName = emp
    ? [emp.first_name, emp.last_name].filter(Boolean).join(' ') || emp.email || 'Unknown'
    : '';
  const initials =
    fullName.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase() || 'U';

  const status = emp?.user_details?.systemrole ? 'active' : 'invited';
  const memberSince = (emp as any)?.membership_since
    ? format(new Date((emp as any).membership_since), 'd MMM yyyy')
    : null;

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="flex flex-col sm:flex-row items-center sm:items-start gap-6 pt-6">
          {loading ? (
            <>
              <Skeleton className="size-20 rounded-full shrink-0" />
              <div className="space-y-2 flex-1">
                <Skeleton className="h-5 w-40" />
                <Skeleton className="h-4 w-56" />
                <Skeleton className="h-6 w-20" />
              </div>
            </>
          ) : (
            <>
              <Avatar className="size-20 shrink-0">
                <AvatarImage src={emp?.user_details?.profile_photo ?? undefined} />
                <AvatarFallback className="size-20 text-2xl font-bold bg-primary/10 text-primary">
                  {initials}
                </AvatarFallback>
              </Avatar>
              <div className="flex-1 min-w-0 text-center sm:text-left">
                <p className="text-xl font-semibold">{fullName}</p>
                <p className="text-sm text-muted-foreground mt-0.5">{emp?.email}</p>
                <div className="flex items-center justify-center sm:justify-start gap-2 mt-3 flex-wrap">
                  <StatusBadge status={status} label={status === 'invited' ? 'Invited' : 'Active'} />
                  {emp?.user_details?.job_type ? (
                    <Badge variant="secondary" className="font-normal capitalize text-xs bg-primary/10 text-primary">
                      {/* Note: In a complete implementation we'd fetch the designation name here, but falling back to system role as proxy if needed, though client requested to remove it */}
                      {COMPANY_ROLE_LABELS[emp.user_details.systemrole ?? ''] ?? emp.user_details.systemrole}
                    </Badge>
                  ) : emp?.user_details?.systemrole ? (
                    <Badge variant="secondary" className="font-normal capitalize text-xs bg-primary/10 text-primary">
                      {COMPANY_ROLE_LABELS[emp.user_details.systemrole ?? ''] ?? emp.user_details.systemrole}
                    </Badge>
                  ) : null}
                  {memberSince && (
                    <span className="text-xs text-muted-foreground">Member since {memberSince}</span>
                  )}
                </div>
              </div>
              {onRelease && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="shrink-0 text-destructive hover:text-destructive hover:bg-destructive/10"
                  onClick={onRelease}
                >
                  <UserX className="mr-1.5 size-4" />
                  Release
                </Button>
              )}
            </>
          )}
        </CardContent>
      </Card>

      {/* Quick contact */}
      {!loading && emp && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm text-muted-foreground font-medium">
              Contact
            </CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <InfoRow label="Email" value={emp.email} icon={Mail} />
            <InfoRow label="Phone" value={emp.user_details?.phone} icon={Phone} />
          </CardContent>
        </Card>
      )}
    </div>
  );
}

// ─── Tab: Personal ────────────────────────────────────────────────────────────
// READ-ONLY: All personal data is entered by the worker via the mobile app.

function PersonalTab({
  emp,
  loading,
}: {
  emp?: EmployeeDetail;
  loading: boolean;
}) {
  const d = emp?.user_details;
  const hasData = !!(d?.phone || d?.address || d?.dob || d?.gender);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Personal Information</CardTitle>
        <p className="text-xs text-muted-foreground">Entered and managed by the worker via the WhiteFleet mobile app.</p>
      </CardHeader>
      <CardContent className="space-y-4">
        {loading ? (
          Array.from({ length: 5 }).map((_, i) => <FieldSkeleton key={i} />)
        ) : hasData ? (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <InfoRow label="Phone" value={d?.phone} icon={Phone} />
              <InfoRow label="Gender" value={d?.gender} />
              <InfoRow
                label="Date of Birth"
                value={d?.dob ? format(new Date(d.dob), 'dd MMM yyyy') : undefined}
              />
            </div>
            {(d?.address || d?.city || d?.state || d?.country) && (
              <>
                <Separator />
                <div>
                  <p className="mb-3 text-sm font-medium text-muted-foreground">Address</p>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <InfoRow label="Street" value={d?.address} icon={MapPin} />
                    <InfoRow label="City" value={d?.city} />
                    <InfoRow label="State" value={d?.state} />
                    <InfoRow label="Postcode" value={d?.postal_code} />
                    <InfoRow label="Country" value={d?.country} />
                  </div>
                </div>
              </>
            )}
            {(d?.emergency_contact_name || d?.emergency_contact_phone) && (
              <>
                <Separator />
                <div>
                  <p className="mb-3 text-sm font-medium text-muted-foreground">Emergency Contact</p>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <InfoRow label="Name" value={d?.emergency_contact_name} />
                    <InfoRow label="Phone" value={d?.emergency_contact_phone} icon={Phone} />
                  </div>
                </div>
              </>
            )}
          </>
        ) : (
          <p className="text-sm text-muted-foreground italic">
            Personal details will be filled in by the worker on the WhiteFleet mobile app.
          </p>
        )}
      </CardContent>
    </Card>
  );
}

// ─── Tab: Financial ───────────────────────────────────────────────────────────
// READ-ONLY. Financial data is worker-owned; the company sees it ONLY while the
// worker has an active payroll grant. Backed by GET /api/wallet/shared/:id/payroll
// (grant-gated). See docs/WHITEFLEET_V1_UNDERSTANDING.md §10.5.

type SharedPayroll =
  | { shared: false }
  | {
      shared: true;
      grantedAt: string;
      bank: { accountName: string; bsb: string; accountNumber: string; bankName: string };
      tax: { tfn: string; abn: string };
      superDetails: { fundName: string; memberNumber: string; usi: string };
    };

function FinancialTab({ employeeId }: { employeeId: string }) {
  const { api } = useAuth();
  const { companyId } = useCompany();
  const path =
    employeeId && companyId
      ? `/api/wallet/shared/${employeeId}/payroll?companyId=${companyId}`
      : null;
  const { data, loading, error, refetch } = useApiQuery<SharedPayroll>(api, path);

  // Loading (cold)
  if (loading && !data) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Financial Details</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <FieldSkeleton />
          <FieldSkeleton />
          <FieldSkeleton />
        </CardContent>
      </Card>
    );
  }

  // Error
  if (error) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Financial Details</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 flex items-start gap-3">
            <AlertTriangle className="size-5 text-destructive mt-0.5 shrink-0" />
            <div className="space-y-2">
              <p className="text-sm font-medium">Couldn't load financial details</p>
              <p className="text-sm text-muted-foreground">{error}</p>
              <Button variant="outline" size="sm" onClick={() => refetch()}>
                Try again
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  // Not shared (default) — the worker controls this from the mobile app.
  if (!data || data.shared === false) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Financial Details</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="rounded-lg border bg-muted/40 p-4 flex items-start gap-3">
            <Shield className="size-5 text-muted-foreground mt-0.5 shrink-0" />
            <div className="space-y-1">
              <p className="text-sm font-medium">Not shared with your company</p>
              <p className="text-sm text-muted-foreground">
                Bank, tax, and super details are owned by the worker. They appear here
                only after the worker shares their payroll details with your company from
                the WhiteFleet mobile app. You can't request or edit this data.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  // Shared — show the worker's live financial details.
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Financial Details</CardTitle>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="rounded-lg border border-green-600/30 bg-green-600/5 p-3 flex items-start gap-3">
          <CheckCircle2 className="size-5 text-green-600 mt-0.5 shrink-0" />
          <div className="space-y-0.5">
            <p className="text-sm font-medium">Shared by the worker</p>
            <p className="text-xs text-muted-foreground">
              Granted {format(new Date(data.grantedAt), 'd MMM yyyy')}. The worker can revoke
              access at any time, which removes these details immediately.
            </p>
          </div>
        </div>

        <div className="space-y-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Bank</p>
          <InfoRow label="Account name" value={data.bank.accountName} />
          <InfoRow label="BSB" value={data.bank.bsb} />
          <InfoRow label="Account number" value={data.bank.accountNumber} />
          <InfoRow label="Bank" value={data.bank.bankName} />
        </div>

        <Separator />

        <div className="space-y-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Tax</p>
          <InfoRow label="Tax File Number (TFN)" value={data.tax.tfn} />
          <InfoRow label="ABN" value={data.tax.abn} />
        </div>

        <Separator />

        <div className="space-y-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Super</p>
          <InfoRow label="Fund name" value={data.superDetails.fundName} />
          <InfoRow label="Member number" value={data.superDetails.memberNumber} />
          <InfoRow label="USI" value={data.superDetails.usi} />
        </div>
      </CardContent>
    </Card>
  );
}


// ─── Tab: Access ─────────────────────────────────────────────────────────────
// Admin can change the company role. Cannot edit personal data or reset password.

function AccessTab({
  emp,
  loading,
  onRoleUpdate,
  onRelease,
}: {
  emp?: EmployeeDetail;
  loading: boolean;
  onRoleUpdate: () => void;
  onRelease: () => void;
}) {
  const { api } = useAuth();
  const { id } = useParams<{ id: string }>();

  const { companyId } = useCompany();
  const [saving, setSaving] = useState(false);
  const [changeRoleOpen, setChangeRoleOpen] = useState(false);
  const [designationId, setDesignationId] = useState<string | null>(emp?.user_details?.job_type ?? null);
  useMemo(() => setDesignationId(emp?.user_details?.job_type ?? null), [emp]);

  const handleRoleSave = async () => {
    setSaving(true);
    const result = await api.patch(`/api/auth/team-users/${id}`, { job_type: designationId });
    setSaving(false);
    if (result.ok) {
      toast.success('Role updated');
      setChangeRoleOpen(false);
      onRoleUpdate();
    } else {
      toast.error((result as { error?: string }).error ?? 'Failed to update role');
    }
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Role & Access</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {loading ? (
            <FieldSkeleton />
          ) : (
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground mb-1">Current role</p>
                <Badge variant="secondary" className="capitalize text-sm">
                  <Shield className="mr-1.5 size-3.5" />
                  {/* We display systemrole mapping or designation text here */}
                  {COMPANY_ROLE_LABELS[emp?.user_details?.systemrole ?? ''] ?? emp?.user_details?.systemrole ?? 'Employee'}
                </Badge>
              </div>
              <Button size="sm" variant="outline" onClick={() => setChangeRoleOpen(true)}>
                Change Role
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Account</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <InfoRow label="Email address" value={emp?.email} icon={Mail} />
          <p className="text-xs text-muted-foreground">
            The worker resets their own password via the mobile app or password reset email.
          </p>
          <Separator />
          <div>
            <p className="text-sm font-medium text-destructive mb-1">Danger Zone</p>
            <p className="text-xs text-muted-foreground mb-3">
              Releasing this worker revokes their access to your company. Their WhiteFleet account remains active.
            </p>
            <Button variant="destructive" size="sm" onClick={onRelease} disabled={loading}>
              <UserX className="mr-1.5 size-4" /> Release from company
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Change Role Dialog */}
      <ConfirmDialog
        open={changeRoleOpen}
        onOpenChange={setChangeRoleOpen}
        title="Change company role"
        description="Select the new role for this worker within your company."
        confirmLabel={saving ? 'Saving…' : 'Save Role'}
        loading={saving}
        onConfirm={handleRoleSave}
      >
        <div className="mt-3 space-y-1.5">
          <Label>Designation</Label>
          <DesignationSelect
            companyId={companyId ?? ''}
            value={designationId}
            onChange={(v) => v && setDesignationId(v)}
            placeholder="Select new designation..."
          />
        </div>
      </ConfirmDialog>
    </div>
  );
}


// ─── Skeleton ──────────────────────────────────────────────────────────────────

function EmployeeDetailSkeleton() {
  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Skeleton className="size-8 rounded-md" />
        <div>
          <Skeleton className="h-7 w-48 mb-1" />
          <Skeleton className="h-4 w-32" />
        </div>
      </div>
      <div className="space-y-4">
        <Skeleton className="h-10 w-full max-w-[400px]" />
        <Card>
          <CardHeader>
            <Skeleton className="h-5 w-32" />
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="flex items-center gap-6">
              <Skeleton className="size-20 rounded-full" />
              <div className="space-y-2">
                <Skeleton className="h-6 w-40" />
                <Skeleton className="h-4 w-64" />
                <Skeleton className="h-4 w-48" />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export function EmployeeDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { api } = useAuth();
  const { isAdmin } = useRole();
  const navigate = useNavigate();

  const { data: emp, loading, refetch } = useApiQuery<EmployeeDetail>(
    api,
    id ? `/api/auth/team-users/${id}` : null,
  );

  const [releaseOpen, setReleaseOpen] = useState(false);
  const [releasing, setReleasing] = useState(false);

  const handleRelease = async () => {
    setReleasing(true);
    const result = await api.patch(`/api/auth/team-users/${id}/release`, {});
    setReleasing(false);
    setReleaseOpen(false);
    if (result.ok) {
      toast.success('Worker released from company');
      navigate(ROUTES.employees);
    } else {
      toast.error((result as { error?: string }).error ?? 'Failed to release worker');
    }
  };

  const fullName = emp
    ? [emp.first_name, emp.last_name].filter(Boolean).join(' ') || emp.email || 'Unknown'
    : '';

  if (loading && !emp) {
    return <EmployeeDetailSkeleton />;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <IconButton
          tooltip="Back to employees"
          variant="ghost"
          onClick={() => navigate(ROUTES.employees)}
          className="shrink-0"
        >
          <ArrowLeft className="size-4" />
        </IconButton>
        <PageHeader
          title={loading ? 'Loading…' : fullName}
          description="Employee profile"
        />
      </div>

      <Tabs defaultValue="profile" className="space-y-4">
        <TabsList className="flex-wrap">
          <TabsTrigger value="profile">Profile</TabsTrigger>
          <TabsTrigger value="personal">Personal</TabsTrigger>
          <TabsTrigger value="documents">Documents</TabsTrigger>
          {/* <TabsTrigger value="roles-groups" className="gap-1.5"><Briefcase className="size-3.5" />Designations &amp; Departments</TabsTrigger> */}
          <TabsTrigger value="attendance" className="gap-1.5"><CalendarClock className="size-3.5" />Attendance</TabsTrigger>
          <TabsTrigger value="tasks" className="gap-1.5"><ClipboardList className="size-3.5" />Tasks</TabsTrigger>
          {/* Inventory tab hidden for Phase 1 — module out of scope */}
          <TabsTrigger value="financial">Financial</TabsTrigger>
          {isAdmin && <TabsTrigger value="access">Access</TabsTrigger>}
        </TabsList>

        <TabsContent value="profile">
          <ProfileTab
            emp={emp ?? undefined}
            loading={loading}
            onRelease={isAdmin ? () => setReleaseOpen(true) : undefined}
          />
        </TabsContent>

        <TabsContent value="personal">
          <PersonalTab
            emp={emp ?? undefined}
            loading={loading}
          />
        </TabsContent>

        <TabsContent value="documents">
          <DocumentsTab employeeId={id ?? ''} />
        </TabsContent>

        <TabsContent value="roles-groups">
          <RolesGroupsTab employeeId={id ?? ''} />
        </TabsContent>

        <TabsContent value="attendance">
          <AttendanceTab employeeId={id ?? ''} />
        </TabsContent>

        <TabsContent value="tasks">
          <TasksTab employeeId={id ?? ''} />
        </TabsContent>

        <TabsContent value="financial">
          <FinancialTab employeeId={id ?? ''} />
        </TabsContent>

        {isAdmin && (
          <TabsContent value="access">
            <AccessTab
              emp={emp ?? undefined}
              loading={loading}
              onRoleUpdate={refetch}
              onRelease={() => setReleaseOpen(true)}
            />
          </TabsContent>
        )}
      </Tabs>

      {/* Release confirmation */}
      <ConfirmDialog
        open={releaseOpen}
        onOpenChange={setReleaseOpen}
        title={`Release ${fullName}?`}
        description="They will lose access to your company's data and tasks. Their WhiteFleet account remains active."
        confirmLabel="Release Employee"
        destructive
        loading={releasing}
        onConfirm={handleRelease}
      />
    </div>
  );
}

// ─── Documents Tab ────────────────────────────────────────────────────────────

function WalletVerificationBadge({ status }: { status: string }) {
  if (status === 'verified') return <Badge className="text-xs bg-emerald-50 text-emerald-700 border-emerald-200" variant="outline"><CheckCircle2 className="mr-1 size-3" />Verified</Badge>;
  if (status === 'rejected') return <Badge className="text-xs bg-red-50 text-red-600 border-red-200" variant="outline"><XCircle className="mr-1 size-3" />Rejected</Badge>;
  return <Badge className="text-xs bg-amber-50 text-amber-700 border-amber-200" variant="outline"><Clock className="mr-1 size-3" />Pending review</Badge>;
}

function DocSubmissionBadge({ status }: { status?: string | null }) {
  if (!status) return <Badge variant="outline" className="text-xs text-muted-foreground">Not submitted</Badge>;
  if (status === 'approved') return <Badge className="text-xs bg-emerald-50 text-emerald-700 border-emerald-200" variant="outline"><CheckCircle2 className="mr-1 size-3" />Approved</Badge>;
  if (status === 'rejected') return <Badge className="text-xs bg-red-50 text-red-600 border-red-200" variant="outline"><XCircle className="mr-1 size-3" />Rejected</Badge>;
  if (status === 'pending') return <Badge className="text-xs bg-amber-50 text-amber-700 border-amber-200" variant="outline"><Clock className="mr-1 size-3" />Pending review</Badge>;
  return <Badge variant="secondary" className="text-xs capitalize">{status}</Badge>;
}

// ─── Inline Document Viewer ───────────────────────────────────────────────────

function openDocumentInline(
  url: string,
  name: string,
  setViewer: (v: { url: string; name: string; blobUrl: string; mime: string } | null) => void,
) {
  if (!url) return;
  if (url.startsWith('data:')) {
    try {
      const [header, base64] = url.split(',');
      const mime = header.split(':')[1]?.split(';')[0] ?? 'application/octet-stream';
      const binary = atob(base64);
      const arr = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) arr[i] = binary.charCodeAt(i);
      const blob = new Blob([arr], { type: mime });
      const blobUrl = URL.createObjectURL(blob);
      setViewer({ url, name, blobUrl, mime });
    } catch {
      window.open(url, '_blank');
    }
  } else {
    // Real Supabase https:// URL — open directly in new tab
    window.open(url, '_blank');
  }
}

function DocViewerModal({
  viewer,
  onClose,
}: {
  viewer: { url: string; name: string; blobUrl: string; mime: string } | null;
  onClose: () => void;
}) {
  if (!viewer) return null;
  const isImage = viewer.mime.startsWith('image/');
  const isPdf = viewer.mime === 'application/pdf';

  const handleDownload = () => {
    const a = document.createElement('a');
    a.href = viewer.blobUrl;
    a.download = viewer.name.replace(/[^a-z0-9.\_\-]/gi, '_');
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="bg-white rounded-2xl w-full max-w-3xl flex flex-col shadow-2xl"
        style={{ maxHeight: '90vh' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3 border-b flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <FileText className="size-4 text-primary" />
            <p className="font-semibold text-sm truncate max-w-[400px]">{viewer.name}</p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={handleDownload}>
              <Download className="mr-1 size-3" /> Download
            </Button>
            <button onClick={onClose} className="p-1.5 rounded-full hover:bg-slate-100">
              <X className="size-4 text-muted-foreground" />
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-auto">
          {isImage && (
            <div className="flex items-center justify-center p-4 bg-slate-50 min-h-[400px]">
              <img src={viewer.blobUrl} alt={viewer.name} className="max-w-full max-h-[70vh] object-contain rounded-lg" />
            </div>
          )}
          {isPdf && (
            <iframe
              src={viewer.blobUrl}
              title={viewer.name}
              className="w-full"
              style={{ height: '75vh', border: 'none' }}
            />
          )}
          {!isImage && !isPdf && (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <FileText className="size-12 text-muted-foreground mb-3" />
              <p className="font-medium">This file type cannot be previewed</p>
              <p className="text-sm text-muted-foreground mb-4">Use the Download button to open it.</p>
              <Button onClick={handleDownload}><Download className="mr-1 size-4" /> Download File</Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function DocumentsTab({ employeeId }: { employeeId: string }) {
  const { api } = useAuth();
  const cacheKey = `/api/resource-center/users/${employeeId}/documents`;
  const { data, loading, refetch } = useApiQuery<EmployeeDocumentRequirement[]>(api, employeeId ? cacheKey : null);
  const docs: EmployeeDocumentRequirement[] = Array.isArray(data) ? data : [];

  const [reviewing, setReviewing] = useState<string | null>(null); // documentId being reviewed
  const [viewDoc, setViewDoc] = useState<{ url: string; name: string; blobUrl: string; mime: string } | null>(null);
  async function handleReview(doc: EmployeeDocumentRequirement, status: 'approved' | 'rejected') {
    if (!doc.submission) return;
    setReviewing(doc.documentId);
    try {
      const result = await api.patch(`/api/resource-center/users/${employeeId}/documents/${doc.documentId}`, { status });
      if (result.ok) {
        invalidateCache(cacheKey);
        refetch();
        toast.success(status === 'approved' ? 'Document approved' : 'Document rejected');
      } else {
        toast.error((result as any).error ?? 'Failed to update document status');
      }
    } catch {
      toast.error('Failed to update document status');
    } finally {
      setReviewing(null);
    }
  }

  if (loading) {
    return (
      <div className="space-y-3">
        {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-24 rounded-xl" />)}
      </div>
    );
  }

  if (docs.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-center">
        <FileText className="size-8 text-muted-foreground mb-3" />
        <p className="font-medium">No document requirements</p>
        <p className="text-sm text-muted-foreground mt-1">This employee has no roles with document requirements yet.</p>
      </div>
    );
  }

  const pending = docs.filter((d) => !d.submission || d.submission.status === 'pending');
  const approved = docs.filter((d) => d.submission?.status === 'approved');

  return (
    <div className="space-y-4">
      {/* Summary */}
      <div className="grid grid-cols-3 gap-3">
        {[
          { label: 'Total Required', value: docs.length, color: '' },
          { label: 'Approved', value: approved.length, color: 'text-emerald-600' },
          { label: 'Pending / Missing', value: pending.length, color: 'text-amber-600' },
        ].map(({ label, value, color }) => (
          <Card key={label}>
            <CardContent className="pt-4">
              <p className="text-xs text-muted-foreground">{label}</p>
              <p className={`text-2xl font-bold ${color}`}>{value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Document cards */}
      <div className="space-y-3">
        {docs.map((doc) => {
          const isExpiringSoon = doc.submission?.expiryDate &&
            differenceInDays(new Date(doc.submission.expiryDate), new Date()) <= 30;
          return (
            <Card key={doc.documentId} className="transition-all hover:shadow-sm">
              <CardContent className="pt-4">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10">
                      <FileText className="size-4 text-primary" />
                    </div>
                    <div className="space-y-1">
                      <p className="font-medium text-sm">{doc.name}</p>
                      <div className="flex flex-wrap gap-1.5">
                        <p className="text-xs text-muted-foreground">Required by: <span className="font-medium">{doc.requiredByRole}</span></p>
                        {doc.expiryRequired && <Badge variant="outline" className="text-xs">Expiry required</Badge>}
                        {isExpiringSoon && (
                          <Badge className="text-xs bg-red-50 text-red-600 border-red-200" variant="outline">
                            <AlertTriangle className="mr-1 size-3" />Expiring soon
                          </Badge>
                        )}
                      </div>
                      {doc.submission?.expiryDate && (
                        <p className="text-xs text-muted-foreground">
                          Expires: {format(new Date(doc.submission.expiryDate), 'd MMM yyyy')}
                        </p>
                      )}
                      {doc.submission?.uploadedAt && (
                        <p className="text-xs text-muted-foreground">
                          Submitted: {format(new Date(doc.submission.uploadedAt), 'd MMM yyyy')}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-col items-end gap-2">
                    {doc.satisfiedFromWallet ? (
                      <div className="flex flex-col items-end gap-1">
                        <Badge className="text-xs bg-blue-50 text-blue-700 border-blue-200" variant="outline"><Wallet className="mr-1 size-3" />Met from wallet</Badge>
                        <WalletVerificationBadge status={doc.satisfiedFromWallet.verificationStatus} />
                      </div>
                    ) : (
                      <DocSubmissionBadge status={doc.submission?.status} />
                    )}
                    <div className="flex gap-1">
                      {doc.satisfiedFromWallet?.fileUrl && (
                        <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => openDocumentInline(doc.satisfiedFromWallet!.fileUrl!, doc.satisfiedFromWallet!.name ?? doc.name, setViewDoc)}>
                          <ExternalLink className="mr-1 size-3" />View
                        </Button>
                      )}
                      {doc.submission?.filePath && !doc.satisfiedFromWallet && (
                        <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => openDocumentInline(doc.submission!.filePath!, doc.name, setViewDoc)}>
                          <ExternalLink className="mr-1 size-3" />View
                        </Button>
                      )}
                      {doc.submission && doc.submission.status === 'pending' && (
                        <>
                          <Button
                            size="sm"
                            className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700"
                            disabled={reviewing === doc.documentId}
                            onClick={() => handleReview(doc, 'approved')}
                          >
                            {reviewing === doc.documentId
                              ? <Loader2 className="mr-1 size-3 animate-spin" />
                              : <CheckCircle2 className="mr-1 size-3" />}
                            Approve
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-7 text-xs text-red-600 border-red-200 hover:bg-red-50"
                            disabled={reviewing === doc.documentId}
                            onClick={() => handleReview(doc, 'rejected')}
                          >
                            {reviewing === doc.documentId
                              ? <Loader2 className="mr-1 size-3 animate-spin" />
                              : <XCircle className="mr-1 size-3" />}
                            Reject
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <DocViewerModal viewer={viewDoc} onClose={() => setViewDoc(null)} />
    </div>
  );
}

// ─── Roles & Groups Tab ───────────────────────────────────────────────────────

function RolesGroupsTab({ employeeId }: { employeeId: string }) {
  const { api } = useAuth();
  const { companyId } = useCompany();

  const { data: allRolesData, loading: rolesLoading } = useApiQuery<CompanyRole[]>(
    api, `/api/resource-center/roles?companyId=${companyId}`
  );
  const allRoles: CompanyRole[] = Array.isArray(allRolesData) ? allRolesData : [];

  const { data: assignedData, loading: assignedLoading, refetch: refetchAssigned } = useApiQuery<CompanyRole[]>(
    api, employeeId ? `/api/resource-center/users/${employeeId}/roles` : null
  );
  const assignedRoles: CompanyRole[] = Array.isArray(assignedData) ? assignedData : [];
  const assignedIds = new Set(assignedRoles.map((r) => r.id));

  const { data: allGroupsData, loading: groupsLoading } = useApiQuery<CompanyGroup[]>(
    api, `/api/resource-center/groups?companyId=${companyId}`
  );
  const allGroups: CompanyGroup[] = Array.isArray(allGroupsData) ? allGroupsData : [];
  const memberGroups = allGroups.filter((g) =>
    g.members.some((m) => m.id === employeeId) ||
    g.leaders.some((m) => m.id === employeeId) ||
    g.owner?.id === employeeId
  );

  const [toggling, setToggling] = useState<string | null>(null);

  const handleToggle = async (role: CompanyRole) => {
    if (!employeeId) return;
    setToggling(role.id);
    const isAssigned = assignedIds.has(role.id);
    const result = isAssigned
      ? await api.delete(`/api/resource-center/users/${employeeId}/roles/${role.id}`)
      : await api.post(`/api/resource-center/users/${employeeId}/roles`, { roleId: role.id });
    setToggling(null);
    if (result.ok) {
      toast.success(isAssigned ? `Removed from ${role.name}` : `Assigned to ${role.name}`);
      refetchAssigned();
    } else {
      toast.error((result as any).error ?? 'Failed to update role assignment');
    }
  };

  const loading = rolesLoading || assignedLoading;

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader><CardTitle className="text-base flex items-center gap-2"><Briefcase className="size-4 text-primary" />Assigned Designations</CardTitle></CardHeader>
        <CardContent>
          {loading ? (
            <div className="space-y-2">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-12 rounded-lg" />)}</div>
          ) : allRoles.length === 0 ? (
            <p className="text-sm text-muted-foreground py-2">No designations assigned to this worker. Manage designations in People → Designations.</p>
          ) : (
            <div className="space-y-2">
              {allRoles.map((role) => {
                const isAssigned = assignedIds.has(role.id);
                return (
                  <div key={role.id} className={`flex items-center justify-between rounded-lg border p-3 transition-colors ${isAssigned ? 'bg-primary/5 border-primary/20' : 'hover:bg-muted/30'}`}>
                    <div className="flex items-center gap-3">
                      <div className={`flex size-8 items-center justify-center rounded-full ${isAssigned ? 'bg-primary/10' : 'bg-muted'}`}>
                        <Shield className={`size-4 ${isAssigned ? 'text-primary' : 'text-muted-foreground'}`} />
                      </div>
                      <div>
                        <p className="text-sm font-medium">{role.name}</p>
                        {role.permissionCount > 0 && <p className="text-xs text-muted-foreground">{role.permissionCount} requirement{role.permissionCount !== 1 ? 's' : ''}</p>}
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant={isAssigned ? 'default' : 'outline'}
                      className={`text-xs h-7 min-w-20 ${isAssigned ? '' : ''}`}
                      disabled={toggling === role.id}
                      onClick={() => handleToggle(role)}
                    >
                      {toggling === role.id ? <Loader2 className="size-3 animate-spin" /> : isAssigned ? 'Assigned ✓' : 'Assign'}
                    </Button>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base flex items-center gap-2"><Users className="size-4 text-primary" />Department Membership</CardTitle></CardHeader>
        <CardContent>
          {groupsLoading ? (
            <Skeleton className="h-10 w-48 rounded-full" />
          ) : memberGroups.length === 0 ? (
            <p className="text-sm text-muted-foreground py-2">Not a member of any department. Manage departments in People → Departments.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {memberGroups.map((g) => {
                const myRole = g.owner?.id === employeeId ? 'Owner' :
                  g.leaders.some((m) => m.id === employeeId) ? 'Leader' : 'Member';
                return (
                  <Badge key={g.id} variant="outline" className="text-sm py-1 px-3 gap-1.5">
                    <Users className="size-3" />{g.name}
                    <span className="text-muted-foreground text-xs">· {myRole}</span>
                  </Badge>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

// ─── Attendance Tab ───────────────────────────────────────────────────────────

interface AttendanceRecord {
  id: string;
  date: string;
  checkInTime: string | null;
  checkOutTime: string | null;
  durationMinutes: number | null;
  locationName: string | null;
  status: string;
}

function AttendanceTab({ employeeId }: { employeeId: string }) {
  const { api } = useAuth();
  const { companyId } = useCompany();

  // Load attendance from the team attendance endpoint, filtered by this employee
  const { data, loading } = useApiQuery<{ attendance?: AttendanceRecord[] }>(
    api,
    `/api/auth/employee-work-context?userId=${employeeId}&companyId=${companyId}`
  );
  const records: AttendanceRecord[] = data?.attendance ?? [];

  function formatDuration(mins: number | null): string {
    if (!mins) return '—';
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return `${h}h ${m > 0 ? `${m}m` : ''}`.trim();
  }

  if (loading) {
    return <div className="space-y-2">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-14 rounded-lg" />)}</div>;
  }

  if (records.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-center">
        <CalendarClock className="size-8 text-muted-foreground mb-3" />
        <p className="font-medium">No attendance records</p>
        <p className="text-sm text-muted-foreground mt-1">This worker hasn't clocked in yet.</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">{records.length} record{records.length !== 1 ? 's' : ''}</p>
      <div className="rounded-xl border overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 border-b">
            <tr>
              <th className="text-left px-4 py-2.5 text-xs font-medium text-muted-foreground">Date</th>
              <th className="text-left px-4 py-2.5 text-xs font-medium text-muted-foreground">Clock In</th>
              <th className="text-left px-4 py-2.5 text-xs font-medium text-muted-foreground">Clock Out</th>
              <th className="text-left px-4 py-2.5 text-xs font-medium text-muted-foreground">Duration</th>
              <th className="text-left px-4 py-2.5 text-xs font-medium text-muted-foreground">Location</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {records.map((r, i) => (
              <tr key={r.id ?? i} className="hover:bg-muted/20">
                <td className="px-4 py-2.5 text-xs">{r.date ? format(new Date(r.date), 'd MMM yyyy') : '—'}</td>
                <td className="px-4 py-2.5 text-xs">{r.checkInTime ? format(new Date(r.checkInTime), 'h:mm a') : '—'}</td>
                <td className="px-4 py-2.5 text-xs">{r.checkOutTime ? format(new Date(r.checkOutTime), 'h:mm a') : <span className="text-amber-600">Active</span>}</td>
                <td className="px-4 py-2.5 text-xs font-mono">{formatDuration(r.durationMinutes)}</td>
                <td className="px-4 py-2.5 text-xs text-muted-foreground truncate max-w-32">{r.locationName ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ─── Tasks Tab ────────────────────────────────────────────────────────────────

function TasksTab({ employeeId }: { employeeId: string }) {
  const { api } = useAuth();
  const { companyId } = useCompany();

  const { data, loading } = useApiQuery<TaskInstance[]>(
    api, `/api/resource-center/tasks/instances/all?companyId=${companyId}`
  );
  const allInstances: TaskInstance[] = Array.isArray(data) ? data : [];
  const myTasks = allInstances.filter((t) => t.assignees?.some((a) => a.id === employeeId));

  function statusColor(status: string): string {
    const map: Record<string, string> = {
      pending: 'bg-amber-50 text-amber-700 border-amber-200',
      in_progress: 'bg-blue-50 text-blue-700 border-blue-200',
      done: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      cancelled: 'bg-slate-50 text-slate-500 border-slate-200',
    };
    return map[status] ?? '';
  }

  if (loading) {
    return <div className="space-y-2">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-14 rounded-lg" />)}</div>;
  }

  if (myTasks.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-center">
        <ClipboardList className="size-8 text-muted-foreground mb-3" />
        <p className="font-medium">No tasks assigned</p>
        <p className="text-sm text-muted-foreground mt-1">Go to Operations → Tasks and use "Assign Task" to assign tasks to this worker.</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">{myTasks.length} task{myTasks.length !== 1 ? 's' : ''} assigned</p>
      {myTasks.map((t) => (
        <Card key={t.id} className="hover:shadow-sm transition-all">
          <CardContent className="pt-4 pb-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm font-medium">{t.name}</p>
                {t.templateName && <p className="text-xs text-muted-foreground mt-0.5">{t.templateName}</p>}
                {t.dueDate && (
                  <p className="text-xs text-muted-foreground mt-1">
                    Due: {format(new Date(t.dueDate), 'd MMM yyyy')}
                  </p>
                )}
              </div>
              <div className="flex flex-col items-end gap-1.5 shrink-0">
                <Badge variant="outline" className={`text-xs capitalize ${statusColor(t.status)}`}>
                  {t.status.replace('_', ' ')}
                </Badge>
                {t.priority && (
                  <Badge variant="outline" className="text-xs capitalize">{t.priority}</Badge>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
