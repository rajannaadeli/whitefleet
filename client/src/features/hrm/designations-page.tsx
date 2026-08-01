import React, { useState, useCallback, useEffect } from 'react';
import { Shield, Download, Pencil, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/use-auth';
import { useCompany } from '@/hooks/use-company';
import { useApiQuery } from '@/hooks/use-api';
import { PageHeader } from '@/components/shared/page-header';
import { EmptyState } from '@/components/shared/empty-state';
import { DataTable } from '@/components/shared/data-table';
import { ResourceStatusBadge } from '@/components/shared/resource-status-badge';
import { RoleRequirementsPicker } from '@/components/shared/role-requirements-picker';
import { FormSheet } from '@/components/shared/form-sheet';
import { StepWizard } from '@/components/shared/step-wizard';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { useFormValidation } from '@/hooks/use-form-validation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { IconButton } from '@/components/shared/icon-button';
import type { CompanyRole, GlobalRoleTemplate, RoleRequirementOption } from '@/types';

// ─── Shared form state type ───────────────────────────────────────────────────

interface DesignationFormState {
  name: string;
  details: string;
  status: string;
  systemRole: string;
  mobileAccess: boolean;
  requiresCompliance: boolean;
  roleDocumentIds: string[];
  roleTrainingIds: string[];
  roleOtherTags: string[];
}

const EMPTY_FORM: DesignationFormState = {
  name: '',
  details: '',
  status: 'start',
  systemRole: 'worker',
  mobileAccess: true,
  requiresCompliance: true,
  roleDocumentIds: [],
  roleTrainingIds: [],
  roleOtherTags: [],
};

function designationToForm(designation: CompanyRole): DesignationFormState {
  return {
    name: designation.name,
    details: designation.details,
    status: designation.status ?? 'start',
    systemRole: designation.systemRole ?? 'worker',
    mobileAccess: designation.mobileAccess ?? true,
    requiresCompliance: designation.requiresCompliance ?? true,
    roleDocumentIds: designation.roleDocumentIds,
    roleTrainingIds: designation.roleTrainingIds,
    roleOtherTags: designation.roleOtherTags,
  };
}

// ─── Field Error Helper ───────────────────────────────────────────────────────

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p className="text-xs text-destructive mt-1 flex items-center gap-1">
      <span className="size-1.5 rounded-full bg-destructive shrink-0 inline-block" />
      {message}
    </p>
  );
}

// ─── Designation Form Wizard ─────────────────────────────────────────────────────

const DESIGNATION_DRAFT_KEY = 'wf_draft_designation';

function DesignationFormSheet({
  open,
  onOpenChange,
  title,
  form,
  setForm,
  options,
  optionsLoading,
  saving,
  onSave,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  title: string;
  form: DesignationFormState;
  setForm: (f: DesignationFormState) => void;
  options: RoleRequirementOption[];
  optionsLoading: boolean;
  saving: boolean;
  onSave: () => void;
}) {
  const [wizardStep, setWizardStep] = useState(0);

  useEffect(() => {
    if (!open) setWizardStep(0);
  }, [open]);

  const { validateAll, clearError, getError } = useFormValidation<{ name: string }>({
    name: { required: true, message: 'Designation name is required.' },
  });

  const set = (k: keyof DesignationFormState) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm({ ...form, [k]: e.target.value });

  const steps = [
    {
      id: 'basic',
      title: 'Basic Info',
      description: 'Name, description and status for this designation.',
      validate: () => validateAll({ name: form.name }),
    },
    {
      id: 'requirements',
      title: 'Requirements',
      description: 'Documents, training and other compliance requirements.',
    },
  ];

  return (
    <StepWizard
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      steps={steps}
      currentStep={wizardStep}
      onStepChange={setWizardStep}
      onComplete={onSave}
      saving={saving}
      saveLabel="Save Designation"
      draftKey={DESIGNATION_DRAFT_KEY}
      draftState={form}
      onRestoreDraft={(draft) => setForm(draft as DesignationFormState)}
    >
      {/* ── Step 1: Basic Info ── */}
      <div className="space-y-4">
        <div className="space-y-1.5">
          <Label>Designation Name <span className="text-destructive">*</span></Label>
          <Input
            placeholder="e.g. Site Supervisor"
            value={form.name}
            onChange={(e) => { set('name')(e); clearError('name'); }}
            onBlur={() => validateAll({ name: form.name })}
            className={getError('name') ? 'border-destructive focus-visible:ring-destructive/30' : ''}
          />
          <FieldError message={getError('name')} />
        </div>
        <div className="space-y-1.5">
          <Label>Description</Label>
          <Textarea
            placeholder="What does this designation involve?"
            rows={3}
            value={form.details}
            onChange={set('details')}
          />
        </div>
        <div className="space-y-1.5">
          <Label>Status</Label>
          <Select value={form.status ?? 'start'} onValueChange={(v) => setForm({ ...form, status: v as string })}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="start">Active</SelectItem>
              <SelectItem value="pause">Paused</SelectItem>
              <SelectItem value="stop">Inactive</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label>Access Tier <span className="text-destructive">*</span></Label>
          <Select
            value={form.systemRole}
            onValueChange={(v) => {
              const isWorker = v === 'worker';
              setForm({ ...form, systemRole: v, mobileAccess: isWorker ? true : form.mobileAccess, requiresCompliance: isWorker ? true : form.requiresCompliance });
            }}
          >
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="worker">Worker — mobile app, no web panel</SelectItem>
              <SelectItem value="staff">Staff — web panel (scoped by department)</SelectItem>
              <SelectItem value="admin">Admin — full web panel, no mobile</SelectItem>
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">Determines which surfaces workers assigned this designation can access.</p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label>Mobile App Access</Label>
            <Select
              value={form.mobileAccess ? 'yes' : 'no'}
              onValueChange={(v) => setForm({ ...form, mobileAccess: v === 'yes' })}
              disabled={form.systemRole === 'admin'}
            >
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="yes">Yes</SelectItem>
                <SelectItem value="no">No</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Compliance Required</Label>
            <Select
              value={form.requiresCompliance ? 'yes' : 'no'}
              onValueChange={(v) => setForm({ ...form, requiresCompliance: v === 'yes' })}
            >
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="yes">Yes</SelectItem>
                <SelectItem value="no">No</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      {/* ── Step 2: Requirements ── */}
      <div className="space-y-4">
        <div className="rounded-lg bg-muted/40 border px-3.5 py-2.5">
          <p className="text-sm font-medium">Compliance Requirements</p>
          <p className="text-xs text-muted-foreground mt-0.5">Select the documents and training workers must complete for this designation.</p>
        </div>
        <RoleRequirementsPicker
          options={options}
          loading={optionsLoading}
          selectedDocumentIds={form.roleDocumentIds}
          selectedTrainingIds={form.roleTrainingIds}
          otherTags={form.roleOtherTags}
          onChangeDocuments={(ids) => setForm({ ...form, roleDocumentIds: ids })}
          onChangeTraining={(ids) => setForm({ ...form, roleTrainingIds: ids })}
          onChangeOtherTags={(tags) => setForm({ ...form, roleOtherTags: tags })}
        />
      </div>
    </StepWizard>
  );
}

// ─── Import Templates Sheet ───────────────────────────────────────────────────

function ImportDesignationTemplateSheet({
  open,
  onOpenChange,
  onSuccess,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onSuccess: () => void;
}) {
  const { api } = useAuth();
  const { data: templates, loading } = useApiQuery<GlobalRoleTemplate[]>(
    api,
    open ? '/api/resource-center/roles/templates' : null,
  );
  const [importing, setImporting] = useState<string | null>(null);

  const handleImport = async (t: GlobalRoleTemplate) => {
    setImporting(t.id);
    const result = await api.post('/api/resource-center/fork/role', { sourceRoleId: t.id });
    setImporting(null);
    if (result.ok) {
      toast.success(`"${t.name}" imported to your company`);
      onSuccess();
    } else {
      const err = (result as { error?: string }).error ?? 'Import failed';
      toast.error(err);
    }
  };

  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Import Designation Template"
      description="Import a WhiteFleet global designation template with its requirements pre-configured."
      hideSave
      size="default"
    >
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-16 rounded-lg bg-muted animate-pulse" />
          ))}
        </div>
      ) : !templates?.length ? (
        <EmptyState
          icon={<Shield className="size-6" />}
          title="No templates available"
          description="There are no global designation templates to import at this time."
        />
      ) : (
        <div className="space-y-2">
          {templates.map((t) => (
            <div
              key={t.id}
              className="flex items-start justify-between gap-3 rounded-lg border bg-card p-3 hover:bg-muted/50 transition-colors"
            >
              <div className="flex-1 min-w-0">
                <p className="font-medium text-sm truncate">{t.name}</p>
                {t.details && (
                  <p className="text-xs text-muted-foreground line-clamp-1 mt-0.5">{t.details}</p>
                )}
                <div className="flex gap-1.5 mt-1.5 flex-wrap">
                  {t.roleDocumentIds.length > 0 && (
                    <Badge variant="outline" className="text-[10px] px-1.5">
                      {t.roleDocumentIds.length} doc{t.roleDocumentIds.length !== 1 ? 's' : ''}
                    </Badge>
                  )}
                  {t.roleTrainingIds.length > 0 && (
                    <Badge variant="outline" className="text-[10px] px-1.5">
                      {t.roleTrainingIds.length} training
                    </Badge>
                  )}
                </div>
              </div>
              <Button
                size="sm"
                variant="secondary"
                disabled={importing === t.id}
                onClick={() => handleImport(t)}
              >
                <Download className="mr-1.5 size-3.5" />
                {importing === t.id ? 'Importing…' : 'Import'}
              </Button>
            </div>
          ))}
        </div>
      )}
    </FormSheet>
  );
}

// ─── Designations Page ───────────────────────────────────────────────────────────────

export function DesignationsPage() {
  const { api } = useAuth();
  const { companyId } = useCompany();

  const [refreshKey, setRefreshKey] = useState(0);
  const refresh = useCallback(() => setRefreshKey((k) => k + 1), []);

  const { data: designations, loading } = useApiQuery<CompanyRole[]>(
    api,
    `/api/resource-center/roles?companyId=${companyId}&_k=${refreshKey}`,
  );

  const { data: options, loading: optionsLoading } = useApiQuery<RoleRequirementOption[]>(
    api,
    `/api/resource-center/roles/requirements/options?companyId=${companyId}`,
  );

  // Create sheet
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState<DesignationFormState>(EMPTY_FORM);
  const [creating, setCreating] = useState(false);

  // Edit sheet
  const [editTarget, setEditTarget] = useState<CompanyRole | null>(null);
  const [editForm, setEditForm] = useState<DesignationFormState>(EMPTY_FORM);
  const [editing, setEditing] = useState(false);

  // Import sheet
  const [importOpen, setImportOpen] = useState(false);

  // Delete
  const [deleteTarget, setDeleteTarget] = useState<CompanyRole | null>(null);
  const [deleting, setDeleting] = useState(false);

  const handleCreate = async () => {
    if (!createForm.name.trim()) {
      toast.error('Designation name is required');
      return;
    }
    setCreating(true);
    const result = await api.post(`/api/resource-center/roles?companyId=${companyId}`, {
      name: createForm.name.trim(),
      details: createForm.details.trim() || undefined,
      status: createForm.status,
      systemRole: createForm.systemRole,
      mobileAccess: createForm.mobileAccess,
      requiresCompliance: createForm.requiresCompliance,
      roleDocumentIds: createForm.roleDocumentIds,
      roleTrainingIds: createForm.roleTrainingIds,
      roleOtherTags: createForm.roleOtherTags,
    });
    setCreating(false);
    if (result.ok) {
      toast.success('Designation created');
      setCreateOpen(false);
      setCreateForm(EMPTY_FORM);
      refresh();
    } else {
      toast.error((result as { error?: string }).error ?? 'Failed to create designation');
    }
  };

  const openEdit = (designation: CompanyRole) => {
    setEditTarget(designation);
    setEditForm(designationToForm(designation));
  };

  const handleEdit = async () => {
    if (!editTarget) return;
    if (!editForm.name.trim()) {
      toast.error('Designation name is required');
      return;
    }
    setEditing(true);
    const result = await api.patch(
      `/api/resource-center/roles/${editTarget.id}?companyId=${companyId}`,
      {
        name: editForm.name.trim(),
        details: editForm.details.trim() || undefined,
        status: editForm.status,
        systemRole: editForm.systemRole,
        mobileAccess: editForm.mobileAccess,
        requiresCompliance: editForm.requiresCompliance,
        roleDocumentIds: editForm.roleDocumentIds,
        roleTrainingIds: editForm.roleTrainingIds,
        roleOtherTags: editForm.roleOtherTags,
      },
    );
    setEditing(false);
    if (result.ok) {
      toast.success('Designation updated');
      setEditTarget(null);
      refresh();
    } else {
      toast.error((result as { error?: string }).error ?? 'Failed to update designation');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    const result = await api.delete(
      `/api/resource-center/roles/${deleteTarget.id}?companyId=${companyId}`,
    );
    setDeleting(false);
    setDeleteTarget(null);
    if (result.ok) {
      toast.success('Designation deleted');
      refresh();
    } else {
      toast.error((result as { error?: string }).error ?? 'Failed to delete designation');
    }
  };

  const columns = [
    {
      key: 'name',
      header: 'Designation',
      cell: (r: CompanyRole) => (
        <div>
          <p className="font-medium text-sm">{r.name}</p>
          {r.details && (
            <p className="text-xs text-muted-foreground line-clamp-1 mt-0.5">{r.details}</p>
          )}
          {r.isSystem && (
            <Badge variant="secondary" className="ml-2 text-[10px] uppercase font-semibold text-primary/70 bg-primary/10">
              System
            </Badge>
          )}
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      cell: (r: CompanyRole) => <ResourceStatusBadge status={r.status} />,
    },
    {
      key: 'permissionCount',
      header: 'Requirements',
      cell: (r: CompanyRole) => (
        <span className="text-sm tabular-nums">
          {r.permissionCount > 0 ? r.permissionCount : <span className="text-muted-foreground">—</span>}
        </span>
      ),
    },
    {
      key: 'assignments',
      header: 'Assigned Workers',
      cell: (r: CompanyRole) => (
        <span className="text-sm tabular-nums">
          {r.assignments > 0 ? r.assignments : <span className="text-muted-foreground">—</span>}
        </span>
      ),
    },
    {
      key: 'actions',
      header: '',
      className: 'text-right',
      cell: (r: CompanyRole) => (
        <div className="flex items-center justify-end gap-1">
          <IconButton 
            tooltip={r.isSystem ? 'System designation cannot be edited' : 'Edit designation'} 
            onClick={() => openEdit(r)}
            disabled={r.isSystem}
          >
            <Pencil className="size-4" />
          </IconButton>
          <IconButton
            tooltip={r.isSystem ? 'System designation cannot be deleted' : 'Delete designation'}
            className={r.isSystem ? 'text-muted-foreground' : 'text-destructive hover:text-destructive'}
            onClick={() => setDeleteTarget(r)}
            disabled={r.isSystem}
          >
            <Trash2 className="size-4" />
          </IconButton>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <PageHeader
          title="Designations"
          description="Define job designations with document and training compliance requirements."
        />
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setImportOpen(true)}>
            <Download className="mr-2 size-4" />
            Import Template
          </Button>
          <Button onClick={() => { setCreateForm(EMPTY_FORM); setCreateOpen(true); }}>
            + Add Designation
          </Button>
        </div>
      </div>

      <div className="rounded-xl border bg-card">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <span className="text-sm text-muted-foreground">
            {loading ? 'Loading…' : `${designations?.length ?? 0} designation${designations?.length !== 1 ? 's' : ''}`}
          </span>
        </div>
        <div className="p-4">
          <DataTable
            columns={columns}
            data={designations ?? []}
            loading={loading}
            rowKey={(r) => r.id}
            emptyState={
              <EmptyState
                icon={<Shield className="size-6" />}
                title="No designations yet"
                description="Create your first designation to start defining compliance requirements for your workforce."
                action={{ label: '+ Add Designation', onClick: () => { setCreateForm(EMPTY_FORM); setCreateOpen(true); } }}
              />
            }
          />
        </div>
      </div>

      {/* Create Sheet */}
      <DesignationFormSheet
        open={createOpen}
        onOpenChange={setCreateOpen}
        title="Create Designation"
        form={createForm}
        setForm={setCreateForm}
        options={options ?? []}
        optionsLoading={optionsLoading}
        saving={creating}
        onSave={handleCreate}
      />

      {/* Edit Sheet */}
      <DesignationFormSheet
        open={editTarget !== null}
        onOpenChange={(v) => { if (!v) setEditTarget(null); }}
        title="Edit Designation"
        form={editForm}
        setForm={setEditForm}
        options={options ?? []}
        optionsLoading={optionsLoading}
        saving={editing}
        onSave={handleEdit}
      />

      {/* Import Template Sheet */}
      <ImportDesignationTemplateSheet
        open={importOpen}
        onOpenChange={setImportOpen}
        onSuccess={refresh}
      />

      {/* Delete Confirm */}
      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(v) => { if (!v) setDeleteTarget(null); }}
        title="Delete Designation"
        description={`Delete the designation "${deleteTarget?.name}"? This will unlink it from all assigned workers. This cannot be undone.`}
        confirmLabel="Delete"
        destructive
        loading={deleting}
        onConfirm={handleDelete}
      />
    </div>
  );
}
