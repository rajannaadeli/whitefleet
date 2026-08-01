/**
 * Generic CRUD page for simple library templates.
 * Pass in config and it handles state, search, create/edit sheet, list.
 */
import { useState } from 'react';
import { Plus, Pencil } from 'lucide-react';
import { toast } from 'sonner';
import type { ApiClient } from '@/lib/api-client';
import { useAuth } from '@/hooks/use-auth';
import { useApiQuery } from '@/hooks/use-api';
import { usePlatformSession } from '@/hooks/use-platform-session';
import { PageHeader } from '@/components/shared/page-header';
import { DataTable, type Column } from '@/components/shared/data-table';
import { EmptyState } from '@/components/shared/empty-state';
import { Button } from '@/components/ui/button';
import { FormSheet, IconButton } from '@/components/shared';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';

export type AnyItem = { id: string } & Record<string, unknown>;

export interface LibraryFormField {
  key: string;
  label: string;
  type?: 'text' | 'textarea' | 'select';
  placeholder?: string;
  options?: { value: string; label: string }[];
  required?: boolean;
}

export interface LibraryCrudConfig {
  title: string;
  description: string;
  apiPath: string;
  icon: React.ReactNode;
  searchKeys: string[];
  columns: Column<AnyItem>[];
  emptyTitle: string;
  emptyDescription: string;
  defaultForm: Record<string, unknown>;
  formFields: LibraryFormField[];
  onCreate: (api: ApiClient, form: Record<string, unknown>) => Promise<{ ok: boolean; error?: string }>;
  onUpdate: (api: ApiClient, id: string, form: Record<string, unknown>) => Promise<{ ok: boolean; error?: string }>;
}

export function LibraryCrudPage({ config }: { config: LibraryCrudConfig }) {
  const { api } = useAuth();
  const { role } = usePlatformSession();
  const canEdit = role === 'super_admin';

  const [refreshKey, setRefreshKey] = useState(0);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<AnyItem | null>(null);
  const [form, setForm] = useState<Record<string, unknown>>(config.defaultForm);
  const [saving, setSaving] = useState(false);

  const { data, loading } = useApiQuery<{ items: AnyItem[] }>(
    api,
    `${config.apiPath}?_k=${refreshKey}`,
  );
  const items = data?.items ?? [];

  const openCreate = () => {
    setEditing(null);
    setForm(config.defaultForm);
    setSheetOpen(true);
  };

  const openEdit = (item: AnyItem) => {
    setEditing(item);
    const draft: Record<string, unknown> = {};
    config.formFields.forEach((f) => { draft[f.key] = item[f.key] ?? ''; });
    setForm(draft);
    setSheetOpen(true);
  };

  const handleSave = async () => {
    setSaving(true);
    const result = editing
      ? await config.onUpdate(api, editing.id, form)
      : await config.onCreate(api, form);
    setSaving(false);
    if (result.ok) {
      toast.success(editing ? 'Template updated' : 'Template created');
      setSheetOpen(false);
      setRefreshKey((k) => k + 1);
    } else {
      toast.error(result.error ?? 'Failed to save');
    }
  };

  const editColumn: Column<AnyItem> = {
    key: 'actions',
    header: '',
    className: 'text-right w-12',
    cell: (item) => (
      <IconButton tooltip="Edit template" className="size-8" onClick={() => openEdit(item)}>
        <Pencil className="size-3.5" />
      </IconButton>
    ),
  };

  const columns = canEdit ? [...config.columns, editColumn] : config.columns;

  return (
    <div className="space-y-6">
      <PageHeader
        title={config.title}
        description={config.description}
        action={
          canEdit ? (
            <Button size="sm" onClick={openCreate}>
              <Plus className="mr-2 size-4" />New template
            </Button>
          ) : undefined
        }
      />

      <div className="rounded-xl border bg-card">
        <div className="p-4">
          <DataTable
            columns={columns}
            data={items}
            loading={loading}
            searchable
            searchPlaceholder={`Search ${config.title.toLowerCase()}…`}
            searchKeys={config.searchKeys}
            rowKey={(item) => item.id}
            emptyState={
              <EmptyState
                icon={config.icon}
                title={config.emptyTitle}
                description={config.emptyDescription}
                action={canEdit ? { label: 'Create template', onClick: openCreate } : undefined}
              />
            }
          />
        </div>
      </div>

      <FormSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        title={editing ? 'Edit template' : 'New template'}
        onSave={handleSave}
        saving={saving}
        saveLabel={editing ? 'Save changes' : 'Create template'}
      >
        <div className="space-y-4 px-6">
          {config.formFields.map((field) => (
            <div key={field.key} className="space-y-1.5">
              <Label>
                {field.label}
                {field.required && <span className="text-destructive ml-1">*</span>}
              </Label>
              {field.type === 'textarea' ? (
                <Textarea
                  placeholder={field.placeholder}
                  value={String(form[field.key] ?? '')}
                  onChange={(e) => setForm({ ...form, [field.key]: e.target.value })}
                  rows={3}
                />
              ) : field.type === 'select' && field.options ? (
                <select
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs focus:outline-none focus:ring-1 focus:ring-ring"
                  value={String(form[field.key] ?? '')}
                  onChange={(e) => setForm({ ...form, [field.key]: e.target.value })}
                >
                  {field.options.map((o) => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </select>
              ) : (
                <Input
                  placeholder={field.placeholder}
                  value={String(form[field.key] ?? '')}
                  onChange={(e) => setForm({ ...form, [field.key]: e.target.value })}
                />
              )}
            </div>
          ))}
        </div>
      </FormSheet>
    </div>
  );
}
