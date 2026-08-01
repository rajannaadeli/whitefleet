import { Package, AlertTriangle, ChevronRight } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { PageHeader } from '@/components/shared/page-header';
import { EmptyState } from '@/components/shared/empty-state';
import { useApiQuery } from '@/hooks/use-api';
import { useAuth } from '@/hooks/use-auth';
import { useCompany } from '@/hooks/use-company';
import { IconButton } from '@/components/shared/icon-button';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import { ROUTES } from '@/lib/constants';
import type { InventoryTemplate } from '@/types';

export function LowStockPage() {
  const { api } = useAuth();
  const { companyId } = useCompany();
  const navigate = useNavigate();

  const { data, loading } = useApiQuery<InventoryTemplate[]>(
    api,
    `/api/resource-center/inventory?companyId=${companyId}`,
  );
  const all: InventoryTemplate[] = Array.isArray(data) ? data : (data as any)?.items ?? [];

  // Low stock = templates with no items (list API doesn't return assignedCount)
  const lowStock = all.filter((t) => (t.itemCount ?? 0) === 0);
  const healthy = all.filter((t) => !lowStock.includes(t));

  return (
    <div className="space-y-6">
      <PageHeader title="Low Stock Alerts" description="Inventory items that are fully assigned or depleted" />

      {/* Alert banner */}
      {!loading && lowStock.length > 0 && (
        <div className="flex gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4">
          <AlertTriangle className="mt-0.5 size-5 shrink-0 text-amber-600" />
          <div>
            <p className="font-medium text-amber-800">{lowStock.length} item type{lowStock.length !== 1 ? 's' : ''} need attention</p>
            <p className="mt-0.5 text-sm text-amber-700">These items are fully allocated or have no stock remaining. Consider adding more units.</p>
          </div>
        </div>
      )}

      {loading ? (
        <div className="space-y-2">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-16 rounded-xl" />)}</div>
      ) : lowStock.length === 0 ? (
        <EmptyState
          icon={<Package className="size-6" />}
          title="All items well stocked"
          description="No inventory items are running low. You're all good!"
        />
      ) : (
        <div className="space-y-6">
          <div>
            <h3 className="mb-3 text-sm font-medium text-destructive">⚠ Low / Depleted ({lowStock.length})</h3>
            <div className="space-y-2">
              {lowStock.map((t) => (
                <div key={t.id} className="flex items-center justify-between rounded-lg border border-amber-200 bg-amber-50/50 p-3">
                  <div className="flex items-center gap-3">
                    <div className="flex size-9 items-center justify-center rounded-lg bg-amber-100">
                      <Package className="size-4 text-amber-700" />
                    </div>
                    <div>
                      <p className="text-sm font-medium">{t.name}</p>
                      <p className="text-xs text-muted-foreground">No items added yet</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="text-xs bg-amber-100 text-amber-800 border-amber-300">No items</Badge>
                    <IconButton tooltip="View inventory" onClick={() => navigate(ROUTES.products)}>
                      <ChevronRight className="size-4" />
                    </IconButton>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {healthy.length > 0 && (
            <div>
              <h3 className="mb-3 text-sm font-medium text-muted-foreground">✓ Healthy ({healthy.length})</h3>
              <div className="space-y-2">
                {healthy.map((t) => (
                  <div key={t.id} className="flex items-center justify-between rounded-lg border p-3">
                    <div className="flex items-center gap-3">
                      <div className="flex size-9 items-center justify-center rounded-lg bg-emerald-50">
                        <Package className="size-4 text-emerald-600" />
                      </div>
                      <div>
                        <p className="text-sm font-medium">{t.name}</p>
                        <p className="text-xs text-muted-foreground">{t.assignedCount ?? 0}/{t.itemCount ?? 0} assigned</p>
                      </div>
                    </div>
                    <Badge variant="outline" className="text-xs text-emerald-600 border-emerald-200">In stock</Badge>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
