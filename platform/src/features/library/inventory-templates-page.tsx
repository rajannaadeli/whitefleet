import { Package } from 'lucide-react';
import { LibraryCrudPage, type LibraryCrudConfig, type AnyItem } from './library-crud-page';
import { createInventoryTemplate, updateInventoryTemplate } from './api';

const columns: LibraryCrudConfig['columns'] = [
  {
    key: 'name',
    header: 'Item name',
    cell: (i: AnyItem) => <span className="font-medium">{String(i.name ?? '—')}</span>,
  },
  {
    key: 'unit',
    header: 'Unit',
    cell: (i: AnyItem) => <span className="text-sm text-muted-foreground">{String(i.unit ?? '—')}</span>,
    className: 'hidden md:table-cell',
  },
  {
    key: 'description',
    header: 'Description',
    cell: (i: AnyItem) => <span className="text-sm text-muted-foreground line-clamp-1">{String(i.description ?? '—')}</span>,
    className: 'hidden lg:table-cell',
  },
];

export function InventoryTemplates() {
  return (
    <LibraryCrudPage
      config={{
        title: 'Inventory Templates',
        description: 'Global inventory item templates for companies to use in their stock management.',
        apiPath: '/api/platform/inventory-templates',
        icon: <Package className="size-6" />,
        searchKeys: ['name', 'description', 'unit'],
        columns,
        emptyTitle: 'No inventory templates',
        emptyDescription: 'Create global inventory templates for companies to use.',
        defaultForm: { name: '', description: '', unit: 'each' },
        formFields: [
          { key: 'name', label: 'Item name', placeholder: 'e.g. Safety helmet', required: true },
          { key: 'unit', label: 'Unit', placeholder: 'e.g. each, box, litre' },
          { key: 'description', label: 'Description', type: 'textarea', placeholder: 'Description or specifications…' },
        ],
        onCreate: (api, form) => createInventoryTemplate(api, form) as Promise<{ ok: boolean; error?: string }>,
        onUpdate: (api, id, form) => updateInventoryTemplate(api, id, form) as Promise<{ ok: boolean; error?: string }>,
      }}
    />
  );
}
