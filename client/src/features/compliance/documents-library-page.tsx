import { useState, useEffect } from 'react';
import { FileText, Plus, Globe, Pencil, Trash2, Search } from 'lucide-react';
import { PageHeader } from '@/components/shared/page-header';
import { EmptyState } from '@/components/shared/empty-state';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { StepWizard } from '@/components/shared/step-wizard';
import { ResourceStatusBadge } from '@/components/shared/resource-status-badge';
import { useFormValidation } from '@/hooks/use-form-validation';
import { useApiQuery, useApiMutation } from '@/hooks/use-api';
import { useAuth } from '@/hooks/use-auth';
import { useCompany } from '@/hooks/use-company';
import { useDebounce } from '@/hooks/use-debounce';
import { invalidateCache } from '@/lib/api-cache';
import { DataTable } from '@/components/shared/data-table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription, SheetFooter } from '@/components/ui/sheet';
import { toast } from 'sonner';
import type { CompanyDocument } from '@/types';

// ─── WF template picker ───────────────────────────────────────────────────────

interface GlobalDocTemplate {
  id: string;
  name: string;
  type?: string | null;
  details?: string | null;
  status?: string | null;
  required?: boolean | null;
  expiry_required?: boolean | null;
}

// Search-first "Add document": the catalogue is the default path; a custom
// (company-specific) document is the escape hatch shown only when nothing matches.
// This keeps companies on canonical types so worker wallet documents can satisfy
// requirements (see docs §10.6).
function AddDocumentDialog({
  open,
  onClose,
  onImport,
  onCreateCustom,
}: {
  open: boolean;
  onClose: () => void;
  onImport: (template: GlobalDocTemplate) => Promise<void> | void;
  onCreateCustom: () => void;
}) {
  const { api } = useAuth();
  const [q, setQ] = useState('');
  const debouncedQ = useDebounce(q, 350);
  const [adding, setAdding] = useState<string | null>(null);
  const [addedIds, setAddedIds] = useState<Set<string>>(new Set());

  // Server-side, debounced catalogue search (the /templates endpoint filters by ?q=).
  const { data, loading } = useApiQuery<{ data: GlobalDocTemplate[] } | GlobalDocTemplate[]>(
    api,
    open ? `/api/documents/templates?q=${encodeURIComponent(debouncedQ.trim())}` : null,
  );
  const rawData = Array.isArray(data) ? data : (data as any)?.data ?? [];
  const templates: GlobalDocTemplate[] = rawData;

  useEffect(() => { if (!open) { setQ(''); setAddedIds(new Set()); } }, [open]);

  const filtered = templates.filter((t) => !addedIds.has(t.id));

  async function add(t: GlobalDocTemplate) {
    setAdding(t.id);
    await onImport(t);
    setAddedIds((prev) => new Set(prev).add(t.id));
    setAdding(null);
  }

  return (
    <Sheet open={open} onOpenChange={(v) => !v && onClose()}>
      <SheetContent side="right" className="flex min-w-1/2 flex-col gap-0 p-0 sm:max-w-md">
        <SheetHeader className="px-6 pt-6 pb-4">
          <SheetTitle>Add document</SheetTitle>
          <SheetDescription>
            Search the WhiteFleet catalogue and add the document type your roles need.
          </SheetDescription>
        </SheetHeader>

        <div className="px-6">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              autoFocus
              className="pl-9"
              placeholder="Search documents… e.g. Driver Licence"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
        </div>

        <div className="flex-1 space-y-2 overflow-y-auto px-6 py-4">
          {loading ? (
            <p className="py-6 text-center text-sm text-muted-foreground">Loading catalogue…</p>
          ) : filtered.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              {q.trim() ? `No catalogue match for “${q.trim()}”.` : 'Nothing left to import — all catalogue types are already in your library.'}
            </p>
          ) : (
            filtered.map((t) => (
              <div key={t.id} className="flex items-center justify-between gap-3 rounded-lg border p-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{t.name}</p>
                  {t.type && <p className="text-xs capitalize text-muted-foreground">{t.type}</p>}
                </div>
                <Button size="sm" variant="outline" disabled={adding === t.id} onClick={() => add(t)}>
                  {adding === t.id ? 'Adding…' : 'Add'}
                </Button>
              </div>
            ))
          )}
        </div>

        <SheetFooter className="border-t px-6 py-4">
          <div className="w-full rounded-lg border border-dashed p-3 text-center">
            <p className="mb-2 text-xs text-muted-foreground">Can’t find it in the catalogue?</p>
            <Button variant="ghost" size="sm" onClick={() => { onClose(); onCreateCustom(); }}>
              <Plus className="mr-1.5 size-4" />Create a company-specific document
            </Button>
          </div>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

// ─── Document form ────────────────────────────────────────────────────────────

interface DocFormValues {
  name: string;
  type: string;
  details: string;
  required: boolean;
  expiry_required: boolean;
  frontside: boolean;
  backside: boolean;
  file: boolean;
  status: 'start' | 'pause' | 'stop';
  collection_mode: string;
  jurisdiction: string;
}

const EMPTY_FORM: DocFormValues = {
  name: '',
  type: 'upload',
  details: '',
  required: true,
  expiry_required: false,
  frontside: false,
  backside: false,
  file: false,
  status: 'start',
  collection_mode: 'manual',
  jurisdiction: 'international',
};

// ─── Main page ────────────────────────────────────────────────────────────────

export function DocumentsLibraryPage() {
  const { api } = useAuth();
  const { companyId } = useCompany();
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<CompanyDocument | null>(null);
  const [formValues, setFormValues] = useState<DocFormValues>(EMPTY_FORM);
  const [deleteTarget, setDeleteTarget] = useState<CompanyDocument | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [wizardStep, setWizardStep] = useState(0);
  // Anti-fragmentation: live canonical match for the custom-create name.
  const [canonicalMatches, setCanonicalMatches] = useState<{ id: string; name: string }[]>([]);
  const debouncedName = useDebounce(formValues.name, 400);

  const { validateAll, clearError, getError } = useFormValidation<{ name: string }>({
    name: { required: true, message: 'Document name is required.' },
  });

  useEffect(() => { if (!sheetOpen) setWizardStep(0); }, [sheetOpen]);

  // Check the typed custom name against the WhiteFleet catalogue (create only).
  useEffect(() => {
    if (!sheetOpen || editing) { setCanonicalMatches([]); return; }
    const name = debouncedName.trim();
    if (name.length < 3) { setCanonicalMatches([]); return; }
    let cancelled = false;
    api.get<{ id: string; name: string }[]>(`/api/documents/canonical-match?name=${encodeURIComponent(name)}`)
      .then((r) => { if (!cancelled) setCanonicalMatches(r.ok && Array.isArray(r.data) ? r.data : []); });
    return () => { cancelled = true; };
  }, [debouncedName, sheetOpen, editing, api]);

  const cacheKey = `/api/documents?companyId=${companyId}`;
  const { data, loading, refetch } = useApiQuery<CompanyDocument[]>(api, cacheKey);
  const docs: CompanyDocument[] = Array.isArray(data) ? data : (data as any)?.items ?? [];

  const filtered = docs.filter((d) => {
    const q = debouncedSearch.toLowerCase();
    return !q || d.name?.toLowerCase().includes(q) || d.templateType?.toLowerCase().includes(q);
  });

  const { mutate: saveDoc, loading: saving } = useApiMutation<CompanyDocument>(api, editing ? 'patch' : 'post', editing ? `/api/documents/${editing.id}` : '/api/documents');
  const { mutate: deleteDoc, loading: deleting } = useApiMutation<unknown>(api, 'delete', deleteTarget ? `/api/documents/${deleteTarget.id}` : '/api/documents');

  function openCreate() {
    setEditing(null);
    setFormValues(EMPTY_FORM);
    setSheetOpen(true);
  }

  function openEdit(doc: CompanyDocument) {
    setEditing(doc);
    setFormValues({
      name: doc.name ?? '',
      type: doc.templateType ?? 'upload',
      details: doc.details ?? '',
      required: doc.required ?? true,
      expiry_required: doc.expiryRequired ?? false,
      frontside: doc.frontside ?? false,
      backside: doc.backside ?? false,
      file: doc.file ?? false,
      status: (doc.status as DocFormValues['status']) ?? 'start',
      collection_mode: doc.collectionMode ?? 'manual',
      jurisdiction: doc.jurisdiction ?? 'international',
    });
    setSheetOpen(true);
  }

  async function handleSave() {
    if (!formValues.name.trim()) { toast.error('Name is required'); return; }
    const body = {
      sourceType: 'custom' as const,
      name: formValues.name,
      templateType: formValues.type,        // type → templateType
      instructions: formValues.details,      // details → instructions
      requiredFlag: formValues.required,     // required → requiredFlag
      expiryRequired: formValues.expiry_required,  // expiry_required → expiryRequired
      frontside: formValues.frontside,
      backside: formValues.backside,
      fileFlag: formValues.file,             // file → fileFlag
      status: formValues.status,
      collectionMode: formValues.collection_mode,  // collection_mode → collectionMode
      jurisdiction: formValues.jurisdiction,
      companyId,
      // The user saw the "import instead" banner and still chose to create —
      // explicitly override the server's canonical guard.
      ...(!editing && canonicalMatches.length > 0 ? { allowCustom: true } : {}),
    };
    await saveDoc(body as any, {
      successMessage: editing ? 'Document updated' : 'Document created',
      onSuccess: () => {
        invalidateCache(cacheKey);
        refetch();
        setSheetOpen(false);
      },
    });
  }

  async function importOne(t: GlobalDocTemplate) {
    const result = await api.post('/api/documents', {
      sourceType: 'whitefleet',
      template: {
        id: t.id,
        name: t.name,
        type: t.type,
        details: t.details,
        status: t.status,
        expiry_required: t.expiry_required,
        required: t.required,
      },
      companyId,
    });
    if (result.ok) {
      invalidateCache(cacheKey);
      refetch();
      toast.success(`Added ${t.name}`);
    } else {
      toast.error(result.error ?? 'Failed to add document');
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    await deleteDoc(undefined, {
      successMessage: 'Document deleted',
      onSuccess: () => {
        invalidateCache(cacheKey);
        refetch();
        setDeleteTarget(null);
      },
    });
  }

  const columns = [
    {
      key: 'name',
      header: 'Name',
      cell: (d: CompanyDocument) => (
        <div>
          <p className="font-medium">{d.name ?? '—'}</p>
          {d.templateType && <p className="text-xs text-muted-foreground capitalize">{d.templateType}</p>}
        </div>
      ),
    },
    {
      key: 'flags',
      header: 'Options',
      cell: (d: CompanyDocument) => (
        <div className="flex flex-wrap gap-1">
          {d.required && <Badge variant="secondary" className="text-xs">Required</Badge>}
          {d.expiryRequired && <Badge variant="outline" className="text-xs">Expiry</Badge>}
          {d.frontside && <Badge variant="outline" className="text-xs">Front</Badge>}
          {d.backside && <Badge variant="outline" className="text-xs">Back</Badge>}
          {d.file && <Badge variant="outline" className="text-xs">File</Badge>}
          {(d as any).global && <Badge variant="outline" className="text-xs text-blue-600 border-blue-200"><Globe className="mr-1 size-2.5" />WF</Badge>}
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      cell: (d: CompanyDocument) => <ResourceStatusBadge status={d.status} />,
    },
    {
      key: 'actions',
      header: '',
      cell: (d: CompanyDocument) => (
        <div className="flex justify-end gap-1">
          <Button variant="ghost" size="icon" className="size-8" onClick={() => openEdit(d)}>
            <Pencil className="size-3.5" />
          </Button>
          <Button variant="ghost" size="icon" className="size-8 text-destructive hover:text-destructive" onClick={() => setDeleteTarget(d)}>
            <Trash2 className="size-3.5" />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Documents Library"
        description="Define the document types workers must submit for compliance"
        action={
          <Button size="sm" onClick={() => setAddOpen(true)}>
            <Plus className="mr-1.5 size-4" />Add document
          </Button>
        }
      />

      <div className="relative">
        <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input className="pl-9" placeholder="Search documents…" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      <DataTable
        data={filtered}
        columns={columns}
        rowKey={(d) => d.id}
        loading={loading}
        emptyState={
          <EmptyState
            icon={<FileText className="size-6" />}
            title="No documents yet"
            description="Import the documents your roles need from the WhiteFleet catalogue."
            action={{ label: 'Add document', onClick: () => setAddOpen(true) }}
          />
        }
      />

      {/* Create/Edit Wizard */}
      <StepWizard
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        title={editing ? 'Edit Document' : 'Add Document'}
        steps={[
          {
            id: 'identity',
            title: 'Identity',
            description: 'Name, category type and status of this document.',
            validate: () => validateAll({ name: formValues.name }),
          },
          {
            id: 'collection',
            title: 'Collection',
            description: 'How and where this document is collected.',
          },
          {
            id: 'requirements',
            title: 'Requirements',
            description: 'What workers must provide when submitting.',
          },
        ]}
        currentStep={wizardStep}
        onStepChange={setWizardStep}
        onComplete={handleSave}
        saving={saving}
        saveLabel={editing ? 'Update Document' : 'Add Document'}
        draftKey={editing ? undefined : 'wf_draft_document'}
        draftState={editing ? undefined : formValues}
        onRestoreDraft={(d) => setFormValues(d as DocFormValues)}
      >
        {/* ── Step 1: Identity ── */}
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label>Name <span className="text-destructive">*</span></Label>
            <Input
              value={formValues.name}
              onChange={(e) => { setFormValues(p => ({ ...p, name: e.target.value })); clearError('name'); }}
              onBlur={() => validateAll({ name: formValues.name })}
              placeholder="e.g. Driver License"
              className={getError('name') ? 'border-destructive focus-visible:ring-destructive/30' : ''}
            />
            {getError('name') && (
              <p className="text-xs text-destructive mt-1 flex items-center gap-1">
                <span className="size-1.5 rounded-full bg-destructive shrink-0 inline-block" />
                {getError('name')}
              </p>
            )}
            {!editing && canonicalMatches.length > 0 && (
              <div className="mt-2 rounded-lg border border-blue-200 bg-blue-50 p-3 flex items-start gap-2.5">
                <Globe className="size-4 text-blue-600 mt-0.5 shrink-0" />
                <div className="space-y-2">
                  <p className="text-xs text-blue-900">
                    WhiteFleet already has <span className="font-semibold">{canonicalMatches[0].name}</span>. Importing it
                    lets workers reuse a verified copy across companies — recommended over a custom duplicate.
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    className="h-7 text-xs"
                    onClick={async () => { await importOne({ id: canonicalMatches[0].id, name: canonicalMatches[0].name }); setSheetOpen(false); }}
                  >
                    Import {canonicalMatches[0].name} instead
                  </Button>
                </div>
              </div>
            )}
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label>Type</Label>
              <Select value={formValues.type} onValueChange={(v) => v && setFormValues(p => ({ ...p, type: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="upload">File Upload</SelectItem>
                  <SelectItem value="attachment">Attachment</SelectItem>
                  <SelectItem value="id">ID Document</SelectItem>
                  <SelectItem value="license">License</SelectItem>
                  <SelectItem value="certificate">Certificate</SelectItem>
                  <SelectItem value="other">Other</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Status</Label>
              <Select value={formValues.status} onValueChange={(v) => v && setFormValues(p => ({ ...p, status: v as DocFormValues['status'] }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="start">Active</SelectItem>
                  <SelectItem value="pause">Paused</SelectItem>
                  <SelectItem value="stop">Inactive</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Details</Label>
            <Textarea
              value={formValues.details}
              onChange={(e) => setFormValues(p => ({ ...p, details: e.target.value }))}
              rows={3}
              placeholder="Additional instructions for workers…"
            />
          </div>
        </div>

        {/* ── Step 2: Collection ── */}
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label>Collection Mode</Label>
            <Select value={formValues.collection_mode} onValueChange={(v) => v && setFormValues(p => ({ ...p, collection_mode: v }))}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="manual">Manual Review</SelectItem>
                <SelectItem value="automatic">Automatic</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">Manual: a manager reviews each submission. Automatic: accepted on upload.</p>
          </div>
          <div className="space-y-1.5">
            <Label>Jurisdiction</Label>
            <Select value={formValues.jurisdiction} onValueChange={(v) => v && setFormValues(p => ({ ...p, jurisdiction: v }))}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="international">International</SelectItem>
                <SelectItem value="australia">Australia</SelectItem>
                <SelectItem value="new_zealand">New Zealand</SelectItem>
                <SelectItem value="other">Other</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* ── Step 3: Requirements ── */}
        <div className="space-y-4">
          <div className="rounded-lg bg-muted/40 border px-3.5 py-2.5">
            <p className="text-sm font-medium">Submission Requirements</p>
            <p className="text-xs text-muted-foreground mt-0.5">What workers must provide when submitting this document.</p>
          </div>
          <div className="rounded-xl border bg-card overflow-hidden divide-y">
            {([
              { key: 'required', label: 'Required', hint: 'Workers must submit this document to complete compliance.' },
              { key: 'expiry_required', label: 'Expiry date required', hint: 'Worker must enter an expiry date with the document.' },
              { key: 'frontside', label: 'Front photo required', hint: 'Worker must take a photo of the front side.' },
              { key: 'backside', label: 'Back photo required', hint: 'Worker must take a photo of the back side.' },
              { key: 'file', label: 'File upload required', hint: 'Worker must upload a file (PDF, image, etc).' },
            ] as { key: keyof DocFormValues; label: string; hint: string }[]).map(({ key, label, hint }) => (
              <div key={key} className="flex items-center justify-between px-4 py-3 gap-4">
                <div>
                  <Label className="cursor-pointer font-normal">{label}</Label>
                  <p className="text-[11px] text-muted-foreground">{hint}</p>
                </div>
                <Switch
                  checked={formValues[key] as boolean}
                  onCheckedChange={(v) => setFormValues(p => ({ ...p, [key]: v }))}
                />
              </div>
            ))}
          </div>
        </div>
      </StepWizard>

      {/* Search-first Add document */}
      <AddDocumentDialog
        open={addOpen}
        onClose={() => setAddOpen(false)}
        onImport={importOne}
        onCreateCustom={openCreate}
      />

      {/* Delete confirm */}
      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(v) => !v && setDeleteTarget(null)}
        title="Delete document type"
        description={`Are you sure you want to delete "${deleteTarget?.name}"? This cannot be undone.`}
        confirmLabel="Delete"
        destructive
        loading={deleting}
        onConfirm={handleDelete}
      />
    </div>
  );
}
