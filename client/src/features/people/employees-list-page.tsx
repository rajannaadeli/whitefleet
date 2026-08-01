import { useState, useCallback, useMemo } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Users, Mail, UserPlus, RotateCcw, XCircle,
  Loader2, Lock, Globe, ExternalLink, ChevronDown, ChevronUp, ChevronsUpDown,
  Clock, CheckSquare, Package, ShieldCheck, ShieldAlert, AlertCircle,
  ChevronsLeft, ChevronsRight, ChevronLeft, ChevronRight,
  Search, X,
} from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/shared/page-header';
import { EmptyState } from '@/components/shared/empty-state';
import { StepWizard } from '@/components/shared/step-wizard';
import { useApiQuery } from '@/hooks/use-api';
import { useAuth } from '@/hooks/use-auth';
import { useCompany } from '@/hooks/use-company';
import { useFormValidation } from '@/hooks/use-form-validation';
import { usePersistedFilters } from '@/hooks/use-persisted-filter';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';

import {
  useReactTable,
  getCoreRowModel,
  getFilteredRowModel,
  getSortedRowModel,
  getPaginationRowModel,
  flexRender,
  type ColumnDef,
  type SortingState,
} from '@tanstack/react-table';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Popover, PopoverContent, PopoverTrigger,
} from '@/components/ui/popover';
import { ROUTES } from '@/lib/constants';
import { useDebounce } from '@/hooks/use-debounce';
import { useRole } from '@/hooks/use-role';
import { useDepartmentScope } from '@/hooks/use-department-scope';
import { DesignationSelect } from '@/components/shared/designation-select';
import { WorkerPoolSheet } from './worker-pool-sheet';
import { TeamMemberDrawer } from './team-member-drawer';

// ─── Types ────────────────────────────────────────────────────────────────────

/** Manager-centric team member row from GET /api/auth/my-team */
interface MyTeamMember {
  id: string;
  name: string;
  email: string;
  profilePhoto: string | null;
  systemrole: string;
  designationName: string | null;
  department: { id: string; name: string } | null;
  clockStatus: 'clocked_in' | 'completed' | 'not_in';
  checkInTime: string | null;
  checkOutTime: string | null;
  totalMinutesToday: number | null;
  lastLat: number | null;
  lastLng: number | null;
  activeTaskCount: number;
  awaitingApprovalCount: number;
  assetCount: number;
  docsPending: number;
  docsExpiringSoon: number;
}

interface CompanyInvitation {
  id: string;
  email: string | null;
  first_name: string | null;
  last_name: string | null;
  phone: string | null;
  role: string | null;
  status: 'invited';
  sentAt: string | null;
}

/** When editing an existing pending invitation before resending */
interface ExistingInvite {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  role: string;
  designation_id?: string | null;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function getInitials(name: string, email: string): string {
  const base = name || email || 'U';
  return base.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase() || 'U';
}

function formatTime(iso: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function formatDuration(min: number | null): string {
  if (min == null) return '—';
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

function SortIcon({ direction }: { direction: 'asc' | 'desc' | false }) {
  if (direction === 'asc') return <ChevronUp className="ml-1 size-3.5 text-primary" />;
  if (direction === 'desc') return <ChevronDown className="ml-1 size-3.5 text-primary" />;
  return <ChevronsUpDown className="ml-1 size-3.5 opacity-30" />;
}

function SortableHeader({ label, onClick, direction }: { label: string; onClick: () => void; direction: 'asc' | 'desc' | false }) {
  return (
    <button
      className="flex items-center text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
      onClick={onClick}
    >
      {label}
      <SortIcon direction={direction} />
    </button>
  );
}

function ClockStatusBadge({ m }: { m: MyTeamMember }) {
  if (m.clockStatus === 'clocked_in') {
    return (
      <div className="flex flex-col gap-0.5">
        <Badge variant="outline" className="w-fit gap-1 text-xs text-emerald-700 border-emerald-200 bg-emerald-50">
          <span className="size-1.5 rounded-full bg-emerald-500 animate-pulse" /> Clocked in
        </Badge>
        <span className="text-[11px] text-muted-foreground">since {formatTime(m.checkInTime)}</span>
      </div>
    );
  }
  if (m.clockStatus === 'completed') {
    return (
      <div className="flex flex-col gap-0.5">
        <Badge variant="outline" className="w-fit gap-1 text-xs text-slate-600 border-slate-200 bg-slate-50">
          <CheckSquare className="size-3" /> Shift done
        </Badge>
        <span className="text-[11px] text-muted-foreground">{formatDuration(m.totalMinutesToday)} today</span>
      </div>
    );
  }
  return (
    <Badge variant="outline" className="w-fit gap-1 text-xs text-muted-foreground border-muted-foreground/20 bg-muted/40">
      <Clock className="size-3" /> Not in
    </Badge>
  );
}

function ComplianceBadge({ m }: { m: MyTeamMember }) {
  if (m.docsPending > 0) {
    return (
      <Badge variant="outline" className="gap-1 text-xs text-amber-700 border-amber-200 bg-amber-50">
        <ShieldAlert className="size-3" /> {m.docsPending} pending
      </Badge>
    );
  }
  if (m.docsExpiringSoon > 0) {
    return (
      <Badge variant="outline" className="gap-1 text-xs text-orange-700 border-orange-200 bg-orange-50">
        <AlertCircle className="size-3" /> {m.docsExpiringSoon} expiring
      </Badge>
    );
  }
  return (
    <Badge variant="outline" className="gap-1 text-xs text-emerald-700 border-emerald-200 bg-emerald-50">
      <ShieldCheck className="size-3" /> Clear
    </Badge>
  );
}

// ─── Invite / Edit-Invitation Sheet ───────────────────────────────────────────

interface InviteSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onInvited: () => void;
  /** When present, the sheet is in "Edit & Resend" mode for an existing invitation */
  existingInvitation?: ExistingInvite | null;
}

function InviteWorkerSheet({ open, onOpenChange, onInvited, existingInvitation }: InviteSheetProps) {
  const { api } = useAuth();
  const { companyId } = useCompany();
  const { isAdmin, isSupervisor } = useRole();
  const { departments: supervisorDepts } = useDepartmentScope();

  const isEditMode = !!existingInvitation;
  const [email, setEmail] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [role, setRole] = useState<'employee' | 'supervisor' | 'admin'>('employee');
  const [designationId, setDesignationId] = useState<string | null>(null);
  const [intendedGroupId, setIntendedGroupId] = useState<string | null>(null);
  const [expiresInDays, setExpiresInDays] = useState<string>('30');
  const [sending, setSending] = useState(false);
  const [wizardStep, setWizardStep] = useState(0);

  // Map admin-facing access role → system_role for designation picker filtering
  const roleToSystemRole: Record<string, string> = { employee: 'worker', supervisor: 'staff', admin: 'admin' };
  const designationSystemRole = roleToSystemRole[role] ?? 'worker';

  const effectiveEmail = isEditMode ? existingInvitation!.email : email;
  const effectiveFirstName = isEditMode ? firstName || existingInvitation!.firstName || '' : firstName;
  const effectiveLastName = isEditMode ? lastName || existingInvitation!.lastName || '' : lastName;

  const { validateAll, clearError, getError } = useFormValidation<{ email: string; designation: string }>({
    email: {
      required: true,
      pattern: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
      message: 'Please enter a valid email address.',
    },
    designation: { required: true, message: 'Please select a designation.' },
  });

  const handleOpenChange = (v: boolean) => {
    if (v && isEditMode) {
      setFirstName(existingInvitation?.firstName ?? '');
      setLastName(existingInvitation?.lastName ?? '');
      setDesignationId((existingInvitation as any)?.designation_id ?? null);
    }
    if (!v) { setEmail(''); setFirstName(''); setLastName(''); setRole('employee'); setDesignationId(null); setIntendedGroupId(null); setExpiresInDays('30'); setWizardStep(0); }
    onOpenChange(v);
  };

  const handleSend = async () => {
    setSending(true);
    try {
      const result = await api.post('/api/auth/invite-worker', {
        email: effectiveEmail.trim().toLowerCase(),
        firstName: effectiveFirstName.trim(),
        lastName: effectiveLastName.trim(),
        role: isAdmin ? role : 'employee',
        designationId: designationId ?? undefined,
        intendedGroupId: intendedGroupId ?? undefined,
        companyId,
        expiresInDays: expiresInDays ? Number(expiresInDays) : undefined,
      });
      if (result.ok) {
        const { isNewUser } = (result as any).data ?? {};
        toast.success(isEditMode
          ? `Invitation updated and resent to ${effectiveEmail.trim()}`
          : isNewUser
            ? `Invitation sent! ${effectiveEmail.trim()} will receive a registration link.`
            : `Invitation sent! They'll see it in their WhiteFleet app.`,
        );
        onOpenChange(false);
        onInvited();
      } else {
        toast.error((result as any).error ?? 'Failed to send invitation');
      }
    } catch {
      toast.error('Failed to send invitation');
    } finally {
      setSending(false);
    }
  };

  const supervisorDept = isSupervisor && supervisorDepts.length > 0 ? supervisorDepts[0] : null;

  const wizardSteps = [
    {
      id: 'contact',
      title: 'Contact Info',
      description: isEditMode ? 'Update the name for this invitation.' : 'Enter the worker\'s email and name.',
      validate: () => {
        if (isEditMode) return true;
        const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(effectiveEmail.trim());
        if (!effectiveEmail.trim()) return 'Email address is required.';
        if (!emailOk) return 'Please enter a valid email address.';
        return true;
      },
    },
    {
      id: 'role',
      title: 'Role & Department',
      description: 'Set their access role, job designation and department.',
      validate: () => {
        if (!designationId) return 'Please select a designation.';
        return true;
      },
    },
  ];

  return (
    <StepWizard
      open={open}
      onOpenChange={handleOpenChange}
      title={isEditMode ? 'Edit & Resend Invitation' : 'Invite Worker'}
      steps={wizardSteps}
      currentStep={wizardStep}
      onStepChange={setWizardStep}
      onComplete={handleSend}
      saving={sending}
      saveLabel={isEditMode ? 'Resend Invitation' : 'Send Invitation'}
    >
      {/* ── Step 1: Contact Info ── */}
      <div className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="invite-email">
            Worker's Email <span className="text-destructive">*</span>
            {isEditMode && <Lock className="inline ml-1 size-3 text-muted-foreground" />}
          </Label>
          {isEditMode ? (
            <div className="flex h-9 w-full items-center rounded-md border border-input bg-muted px-3 text-sm text-muted-foreground select-none">
              {existingInvitation!.email}
            </div>
          ) : (
            <Input
              id="invite-email"
              type="email"
              placeholder="worker@email.com"
              value={email}
              onChange={(e) => { setEmail(e.target.value); clearError('email'); }}
              onBlur={() => validateAll({ email: email, designation: 'placeholder' })}
              className={getError('email') ? 'border-destructive focus-visible:ring-destructive/30' : ''}
              autoFocus
            />
          )}
          {getError('email') && (
            <p className="text-xs text-destructive mt-1 flex items-center gap-1">
              <span className="size-1.5 rounded-full bg-destructive shrink-0 inline-block" />{getError('email')}
            </p>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="invite-first">First Name</Label>
            <Input id="invite-first" placeholder="Jane" value={effectiveFirstName} onChange={(e) => setFirstName(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="invite-last">Last Name</Label>
            <Input id="invite-last" placeholder="Smith" value={effectiveLastName} onChange={(e) => setLastName(e.target.value)} />
          </div>
        </div>

        <div className="rounded-lg border bg-muted/40 px-4 py-3 text-sm text-muted-foreground space-y-1 mt-2">
          <p className="font-medium text-foreground">How it works</p>
          <p>• New to WhiteFleet → they receive a registration link</p>
          <p>• Existing account → they'll see it in their app</p>
          <p>• Once accepted → appears as <strong className="text-foreground">Active</strong></p>
        </div>
      </div>

      {/* ── Step 2: Role & Department ── */}
      <div className="space-y-4">
        {isAdmin && (
          <div className="space-y-1.5">
            <Label>Access Role <span className="text-destructive">*</span></Label>
            <Select
              value={role}
              onValueChange={(v) => {
                setRole((v as typeof role) ?? 'employee');
                // Clear designation — filtered list changes when role changes
                setDesignationId(null);
              }}
            >
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="employee">Worker — mobile app only</SelectItem>
                <SelectItem value="supervisor">Staff — manages their departments</SelectItem>
                <SelectItem value="admin">Admin — full organisation access</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">Controls what they can access. Most invitees are workers.</p>
          </div>
        )}

        <div className="space-y-1.5">
          <Label>Job Designation <span className="text-destructive">*</span></Label>
          <DesignationSelect
            companyId={companyId}
            value={designationId}
            onChange={(id) => { setDesignationId(id); clearError('designation'); }}
            placeholder="Select designation…"
            systemRole={isAdmin ? designationSystemRole : 'worker'}
          />
          {getError('designation') && (
            <p className="text-xs text-destructive mt-1 flex items-center gap-1">
              <span className="size-1.5 rounded-full bg-destructive shrink-0 inline-block" />{getError('designation')}
            </p>
          )}
        </div>

        {isAdmin && (
          <div className="space-y-1.5">
            <Label>Department <span className="text-xs text-muted-foreground">(optional)</span></Label>
            <Select value={intendedGroupId ?? '__none__'} onValueChange={(v) => setIntendedGroupId(v === '__none__' ? null : v)}>
              <SelectTrigger id="invite-dept-select">
                <SelectValue placeholder="No department" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__">No department yet</SelectItem>
                {supervisorDepts.map((d) => (
                  <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">Assigned automatically when the worker accepts. Without one, they appear in your unassigned queue.</p>
          </div>
        )}

        {isSupervisor && supervisorDept && (
          <div className="space-y-1.5">
            <Label>Your Department</Label>
            <div className="flex h-9 items-center rounded-md border border-input bg-muted/50 px-3 text-sm font-medium">
              {supervisorDept.name}
            </div>
            <p className="text-xs text-muted-foreground">The worker joins your team automatically once they accept.</p>
          </div>
        )}

        <div className="space-y-1.5">
          <Label>Invitation Expiry</Label>
          <Select value={expiresInDays} onValueChange={setExpiresInDays}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="7">7 days</SelectItem>
              <SelectItem value="14">14 days</SelectItem>
              <SelectItem value="30">30 days</SelectItem>
              <SelectItem value="60">60 days</SelectItem>
              <SelectItem value="90">90 days</SelectItem>
              <SelectItem value="">No expiry</SelectItem>
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">After this period, the invite will no longer be visible to the worker.</p>
        </div>
      </div>
    </StepWizard>
  );
}

// ─── Revoke Popover ───────────────────────────────────────────────────────────

function RevokePopover({ onRevoke, loading }: { onRevoke: () => void; loading: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger render={
        <button
          className="inline-flex items-center justify-center whitespace-nowrap rounded-md text-sm font-medium transition-colors hover:bg-accent size-7 text-muted-foreground hover:text-destructive"
          onClick={(e) => { e.stopPropagation(); setOpen(true); }}
          title="Revoke invitation"
        >
          <XCircle className="size-3.5" />
        </button>
      } />
      <PopoverContent className="w-64 p-4" align="end" onClick={(e) => e.stopPropagation()}>
        <p className="text-sm font-medium mb-1">Revoke invitation?</p>
        <p className="text-xs text-muted-foreground mb-3">
          The invite link will no longer work. You can re-invite them at any time.
        </p>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" className="flex-1" onClick={() => setOpen(false)}>Cancel</Button>
          <Button size="sm" variant="destructive" className="flex-1" disabled={loading} onClick={() => { onRevoke(); setOpen(false); }}>
            {loading ? <Loader2 className="size-3 animate-spin" /> : 'Revoke'}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

// ─── Pending Invitations Section ──────────────────────────────────────────────

function PendingInvitations({
  invites, onEditResend, onRevoke, revokingId,
}: {
  invites: CompanyInvitation[];
  onEditResend: (inv: CompanyInvitation) => void;
  onRevoke: (id: string) => void;
  revokingId: string | null;
}) {
  if (invites.length === 0) return null;
  return (
    <div className="rounded-xl border bg-amber-50/40 border-amber-200/60 overflow-hidden">
      <div className="px-4 py-2.5 border-b border-amber-200/60 flex items-center gap-2">
        <Mail className="size-3.5 text-amber-600" />
        <span className="text-sm font-medium text-amber-900">Pending invitations</span>
        <Badge variant="outline" className="text-xs text-amber-700 border-amber-300 bg-amber-100">{invites.length}</Badge>
      </div>
      <div className="divide-y divide-amber-200/40">
        {invites.map((inv) => (
          <div key={inv.id} className="flex items-center gap-3 px-4 py-2.5">
            <Avatar className="size-8 shrink-0">
              <AvatarFallback className="text-xs bg-amber-100 text-amber-700">
                {getInitials([inv.first_name, inv.last_name].filter(Boolean).join(' '), inv.email ?? '')}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{[inv.first_name, inv.last_name].filter(Boolean).join(' ') || inv.email}</p>
              <p className="truncate text-xs text-muted-foreground">{inv.email}</p>
            </div>
            <Button size="sm" variant="ghost" className="text-xs h-7 gap-1 text-muted-foreground hover:text-foreground" onClick={() => onEditResend(inv)}>
              <RotateCcw className="size-3" /> Edit & Resend
            </Button>
            <RevokePopover onRevoke={() => onRevoke(inv.id)} loading={revokingId === inv.id} />
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Table Skeleton ───────────────────────────────────────────────────────────

function TableSkeleton() {
  return (
    <div className="space-y-1">
      {Array.from({ length: 5 }).map((_, i) => (
        <div key={i} className="flex items-center gap-4 px-4 py-3 border-b">
          <Skeleton className="size-9 rounded-full shrink-0" />
          <div className="flex-1 space-y-1.5">
            <Skeleton className="h-3.5 w-36" />
            <Skeleton className="h-3 w-48" />
          </div>
          <Skeleton className="h-5 w-24 rounded-full" />
          <Skeleton className="h-5 w-16 rounded-full" />
          <Skeleton className="h-5 w-16 rounded-full" />
        </div>
      ))}
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export function EmployeesListPage() {
  const { api } = useAuth();
  const { canInviteWorkers, isAdmin } = useRole();
  const { departments } = useDepartmentScope();

  const [searchQ, setSearchQ] = useState('');
  const debouncedSearchQ = useDebounce(searchQ, 300);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [poolOpen, setPoolOpen] = useState(false);
  const [editInvite, setEditInvite] = useState<ExistingInvite | null>(null);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [sorting, setSorting] = useState<SortingState>([]);

  // Deep-linkable drawer: /team/:id keeps the drawer open across reloads.
  const navigate = useNavigate();
  const { id: selectedId } = useParams<{ id: string }>();

  const { filters, setFilter } = usePersistedFilters('my-team', {
    department: 'all',
    clock: 'all',
  });
  const deptFilter = filters.department;
  const clockFilter = filters.clock;

  // ── Fetch team members (manager aggregates) ──
  const teamUrl = `/api/auth/my-team${deptFilter !== 'all' ? `?departmentId=${encodeURIComponent(deptFilter)}` : ''}`;
  const { data: teamData, loading: teamLoading, refetch: refetchTeam } = useApiQuery<MyTeamMember[]>(api, teamUrl);

  // ── Fetch pending invitations ──
  const { data: invitesData, loading: invitesLoading, refetch: refetchInvites } = useApiQuery<CompanyInvitation[]>(
    api,
    '/api/auth/company-invitations',
  );

  const members = useMemo(() => (Array.isArray(teamData) ? teamData : []), [teamData]);
  const invites = useMemo(() => (Array.isArray(invitesData) ? invitesData : []), [invitesData]);
  const loading = teamLoading || invitesLoading;

  // Resolve the member for the deep-linked drawer (/team/:id).
  const selectedMember = useMemo(() => members.find((m) => m.id === selectedId) ?? null, [members, selectedId]);
  const openMember = useCallback((id: string) => navigate(ROUTES.teamMember(id)), [navigate]);
  const closeMember = useCallback(() => navigate(ROUTES.team), [navigate]);

  const refetch = useCallback(() => { refetchTeam(); refetchInvites(); }, [refetchTeam, refetchInvites]);

  // ── Client-side filtering (search + clock status) ──
  const filteredData = useMemo(() => {
    let rows = members;
    if (clockFilter !== 'all') rows = rows.filter((m) => m.clockStatus === clockFilter);
    if (debouncedSearchQ) {
      const q = debouncedSearchQ.toLowerCase();
      rows = rows.filter((m) =>
        m.name.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q) ||
        (m.designationName ?? '').toLowerCase().includes(q),
      );
    }
    return rows;
  }, [members, clockFilter, debouncedSearchQ]);

  // ── Stats strip ──
  const stats = useMemo(() => ({
    total: members.length,
    clockedIn: members.filter((m) => m.clockStatus === 'clocked_in').length,
    activeTasks: members.reduce((s, m) => s + m.activeTaskCount, 0),
    needsAttention: members.filter((m) => m.docsPending > 0 || m.docsExpiringSoon > 0).length,
  }), [members]);

  // ── Invitation handlers ──
  const handleEditResend = (inv: CompanyInvitation) => {
    setEditInvite({
      id: inv.id,
      email: inv.email ?? '',
      firstName: inv.first_name,
      lastName: inv.last_name,
      role: inv.role ?? 'employee',
    });
    setInviteOpen(true);
  };

  const handleRevoke = async (id: string) => {
    setRevokingId(id);
    try {
      const result = await api.delete(`/api/auth/invitations/${id}`);
      if (result.ok) { toast.success('Invitation revoked'); refetch(); }
      else toast.error((result as any).error ?? 'Failed to revoke invitation');
    } catch {
      toast.error('Failed to revoke invitation');
    } finally {
      setRevokingId(null);
    }
  };

  // ── TanStack Columns (manager-centric) ──
  const columns: ColumnDef<MyTeamMember>[] = useMemo(() => [
    {
      id: 'member',
      accessorFn: (row) => row.name,
      header: ({ column }) => <SortableHeader label="Member" onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')} direction={column.getIsSorted()} />,
      cell: ({ row }) => {
        const m = row.original;
        return (
          <div className="flex items-center gap-3 min-w-0">
            <Avatar className="size-9 shrink-0">
              <AvatarImage src={m.profilePhoto ?? undefined} />
              <AvatarFallback className="text-xs font-semibold bg-primary/10 text-primary">{getInitials(m.name, m.email)}</AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <p className="truncate text-sm font-medium leading-tight">{m.name}</p>
              <p className="truncate text-xs text-muted-foreground">
                {m.designationName ?? '—'}{m.department ? ` · ${m.department.name}` : ''}
              </p>
            </div>
          </div>
        );
      },
    },
    {
      id: 'clock',
      accessorFn: (row) => row.clockStatus,
      header: ({ column }) => <SortableHeader label="Clock Status" onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')} direction={column.getIsSorted()} />,
      cell: ({ row }) => <ClockStatusBadge m={row.original} />,
    },
    {
      id: 'tasks',
      accessorFn: (row) => row.activeTaskCount,
      header: ({ column }) => <SortableHeader label="Active Tasks" onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')} direction={column.getIsSorted()} />,
      cell: ({ row }) => {
        const m = row.original;
        return (
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium tabular-nums">{m.activeTaskCount}</span>
            {m.awaitingApprovalCount > 0 && (
              <Badge variant="outline" className="text-[11px] text-amber-700 border-amber-200 bg-amber-50">{m.awaitingApprovalCount} to approve</Badge>
            )}
          </div>
        );
      },
    },
    {
      id: 'assets',
      accessorFn: (row) => row.assetCount,
      header: ({ column }) => <SortableHeader label="Assets" onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')} direction={column.getIsSorted()} />,
      cell: ({ row }) => (
        <span className="inline-flex items-center gap-1.5 text-sm tabular-nums">
          <Package className="size-3.5 text-muted-foreground" />{row.original.assetCount}
        </span>
      ),
    },
    {
      id: 'compliance',
      accessorFn: (row) => (row.docsPending > 0 ? 2 : row.docsExpiringSoon > 0 ? 1 : 0),
      header: ({ column }) => <SortableHeader label="Compliance" onClick={() => column.toggleSorting(column.getIsSorted() === 'desc')} direction={column.getIsSorted()} />,
      cell: ({ row }) => <ComplianceBadge m={row.original} />,
    },
    {
      id: 'actions',
      header: () => null,
      cell: ({ row }) => (
        <div className="flex items-center justify-end gap-1">
          <Button
            size="sm" variant="ghost" className="text-xs h-7 gap-1"
            onClick={(e) => { e.stopPropagation(); window.open(ROUTES.employeeDetail(row.original.id), '_blank', 'noopener'); }}
            title="Open full profile in new tab"
          >
            Profile <ExternalLink className="size-3" />
          </Button>
        </div>
      ),
    },
  ], []);

  const table = useReactTable({
    data: filteredData,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: { pagination: { pageSize: 15 } },
  });

  const subtitle = loading
    ? 'Loading…'
    : `${stats.total} team member${stats.total !== 1 ? 's' : ''}${stats.clockedIn > 0 ? ` · ${stats.clockedIn} clocked in` : ''}`;

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Team"
        description={subtitle}
        action={
          canInviteWorkers ? (
            <div className="flex items-center gap-2">
              {isAdmin && (
                <Button size="sm" variant="outline" onClick={() => setPoolOpen(true)} className="gap-1.5">
                  <Globe className="size-4" /> Browse Worker Pool
                </Button>
              )}
              <Button size="sm" onClick={() => { setEditInvite(null); setInviteOpen(true); }} className="gap-1.5">
                <UserPlus className="size-4" /> Invite Worker
              </Button>
            </div>
          ) : undefined
        }
      />

      {/* Manager stats strip */}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-lg border bg-card px-4 py-2.5">
        {[
          { label: 'Team size', value: stats.total, tone: 'text-foreground' },
          { label: 'Clocked in now', value: stats.clockedIn, tone: 'text-emerald-600' },
          { label: 'Active tasks', value: stats.activeTasks, tone: 'text-indigo-600' },
          { label: 'Needs attention', value: stats.needsAttention, tone: stats.needsAttention > 0 ? 'text-amber-600' : 'text-foreground' },
        ].map(({ label, value, tone }) => (
          <div key={label} className="flex items-baseline gap-1.5">
            <span className="text-xs text-muted-foreground">{label}</span>
            <span className={`text-sm font-semibold tabular-nums ${tone}`}>{loading ? <Skeleton className="h-4 w-6 inline-block" /> : value}</span>
          </div>
        ))}
      </div>

      {/* Pending invitations */}
      {!loading && (
        <PendingInvitations
          invites={invites}
          onEditResend={handleEditResend}
          onRevoke={handleRevoke}
          revokingId={revokingId}
        />
      )}

      <div className="rounded-xl border bg-card overflow-hidden">
        {/* Toolbar */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 px-4 py-3 border-b bg-muted/20">
          <div className="relative flex-1 min-w-0 w-full sm:max-w-xs">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground pointer-events-none" />
            <Input
              placeholder="Search name, email, designation…"
              value={searchQ}
              onChange={(e) => setSearchQ(e.target.value)}
              className="pl-8 h-8 text-sm bg-background"
            />
            {searchQ && (
              <button onClick={() => setSearchQ('')} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                <X className="size-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <Select value={clockFilter} onValueChange={(v) => setFilter('clock', v || 'all')}>
              <SelectTrigger className="h-8 text-xs w-[130px] bg-background"><SelectValue placeholder="Clock status" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="clocked_in">Clocked in</SelectItem>
                <SelectItem value="completed">Shift done</SelectItem>
                <SelectItem value="not_in">Not in</SelectItem>
              </SelectContent>
            </Select>

            {isAdmin && departments.length > 0 && (
              <Select value={deptFilter} onValueChange={(v) => setFilter('department', v || 'all')}>
                <SelectTrigger className="h-8 text-xs w-[150px] bg-background"><SelectValue placeholder="Department" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All departments</SelectItem>
                  {departments.map((d) => <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>)}
                </SelectContent>
              </Select>
            )}
          </div>

          <div className="hidden sm:flex items-center text-xs text-muted-foreground ml-auto whitespace-nowrap">
            {table.getFilteredRowModel().rows.length} of {members.length}
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              {table.getHeaderGroups().map((hg) => (
                <TableRow key={hg.id} className="hover:bg-transparent border-b bg-muted/10">
                  {hg.headers.map((header) => (
                    <TableHead key={header.id} className="h-10 px-4">
                      {header.isPlaceholder ? null : flexRender(header.column.columnDef.header, header.getContext())}
                    </TableHead>
                  ))}
                </TableRow>
              ))}
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow><TableCell colSpan={columns.length} className="p-0"><TableSkeleton /></TableCell></TableRow>
              ) : table.getRowModel().rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={columns.length} className="py-16 text-center">
                    <EmptyState
                      icon={<Users className="size-6" />}
                      title={searchQ || clockFilter !== 'all' ? 'No matches found' : 'No team members yet'}
                      description={searchQ || clockFilter !== 'all' ? 'Try adjusting your filters.' : 'Invite your first team member to get started.'}
                      action={(!searchQ && clockFilter === 'all' && canInviteWorkers) ? { label: 'Invite Worker', onClick: () => { setEditInvite(null); setInviteOpen(true); } } : undefined}
                    />
                  </TableCell>
                </TableRow>
              ) : (
                table.getRowModel().rows.map((row) => (
                  <TableRow
                    key={row.id}
                    className="cursor-pointer hover:bg-muted/40 transition-colors border-b last:border-0"
                    onClick={() => openMember(row.original.id)}
                  >
                    {row.getVisibleCells().map((cell) => (
                      <TableCell key={cell.id} className="px-4 py-3">{flexRender(cell.column.columnDef.cell, cell.getContext())}</TableCell>
                    ))}
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        {/* Pagination */}
        {!loading && table.getPageCount() > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t bg-muted/10">
            <p className="text-xs text-muted-foreground">
              Page <span className="font-medium text-foreground">{table.getState().pagination.pageIndex + 1}</span> of{' '}
              <span className="font-medium text-foreground">{table.getPageCount()}</span>
            </p>
            <div className="flex items-center gap-1">
              <Button variant="outline" size="icon" className="size-7" onClick={() => table.setPageIndex(0)} disabled={!table.getCanPreviousPage()}><ChevronsLeft className="size-3.5" /></Button>
              <Button variant="outline" size="icon" className="size-7" onClick={() => table.previousPage()} disabled={!table.getCanPreviousPage()}><ChevronLeft className="size-3.5" /></Button>
              <Button variant="outline" size="icon" className="size-7" onClick={() => table.nextPage()} disabled={!table.getCanNextPage()}><ChevronRight className="size-3.5" /></Button>
              <Button variant="outline" size="icon" className="size-7" onClick={() => table.setPageIndex(table.getPageCount() - 1)} disabled={!table.getCanNextPage()}><ChevronsRight className="size-3.5" /></Button>
            </div>
          </div>
        )}
      </div>

      {/* Member detail drawer */}
      <TeamMemberDrawer
        open={!!selectedId}
        member={selectedMember}
        userId={selectedId ?? null}
        loading={loading}
        onOpenChange={(open) => { if (!open) closeMember(); }}
      />

      {/* Invite / Edit & Resend Sheet */}
      <InviteWorkerSheet
        open={inviteOpen}
        onOpenChange={(open) => { setInviteOpen(open); if (!open) setEditInvite(null); }}
        onInvited={refetch}
        existingInvitation={editInvite}
      />

      {/* Global worker pool browse (admin only) */}
      {isAdmin && (
        <WorkerPoolSheet open={poolOpen} onOpenChange={setPoolOpen} onInvited={refetch} />
      )}
    </div>
  );
}
