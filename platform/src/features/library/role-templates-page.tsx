import { Shield } from 'lucide-react';
import { LibraryCrudPage, type LibraryCrudConfig, type AnyItem } from './library-crud-page';
import { createRoleTemplate, updateRoleTemplate } from './api';

const columns: LibraryCrudConfig['columns'] = [
  {
    key: 'name',
    header: 'Role name',
    cell: (r: AnyItem) => <span className="font-medium">{String(r.name ?? '—')}</span>,
  },
  {
    key: 'description',
    header: 'Description',
    cell: (r: AnyItem) => <span className="text-sm text-muted-foreground line-clamp-1">{String(r.description ?? '—')}</span>,
    className: 'hidden md:table-cell',
  },
];

export function RoleTemplates() {
  return (
    <LibraryCrudPage
      config={{
        title: 'Role Templates',
        description: 'Platform-wide role templates that companies can use as a starting point.',
        apiPath: '/api/platform/role-templates',
        icon: <Shield className="size-6" />,
        searchKeys: ['name', 'description'],
        columns,
        emptyTitle: 'No role templates',
        emptyDescription: 'Create global role templates for companies to use.',
        defaultForm: { name: '', description: '' },
        formFields: [
          { key: 'name', label: 'Role name', placeholder: 'e.g. Site Supervisor', required: true },
          { key: 'description', label: 'Description', type: 'textarea', placeholder: 'What responsibilities does this role cover?' },
        ],
        onCreate: (api, form) => createRoleTemplate(api, form) as Promise<{ ok: boolean; error?: string }>,
        onUpdate: (api, id, form) => updateRoleTemplate(api, id, form) as Promise<{ ok: boolean; error?: string }>,
      }}
    />
  );
}
