import { useCallback } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { useApiQuery } from '@/hooks/use-api';
import type { ApiResult } from '@/lib/api-client';

/**
 * Generic hook for the resource-center's /:kind CRUD endpoints.
 *
 * The resource-center controller handles all company resources (roles, groups,
 * rosters, task-templates, inventory-templates) through a single generic pattern:
 *
 *   GET    /api/resource-center/:kind?companyId=X          → { items: T[], total: number }
 *   POST   /api/resource-center/:kind                      → created item
 *   PATCH  /api/resource-center/:kind/:id                  → updated item
 *   DELETE /api/resource-center/:kind/:id?companyId=X      → 204
 *
 * Usage:
 *   const { items, loading, refetch, create, update, remove } =
 *     useResourceCenter<Role>('roles', companyId);
 *
 * Notes:
 * - Pass an empty string for companyId to skip the query (conditional fetching)
 * - The `create` / `update` / `remove` functions return the raw ApiResult
 *   so callers can check result.ok and show toasts as needed
 * - This hook does NOT auto-toast — callers control feedback
 */
export function useResourceCenter<T extends { id: string }>(
  kind: string,
  companyId: string,
) {
  const { api } = useAuth();

  const path = companyId
    ? `/api/resource-center/${kind}?companyId=${companyId}`
    : null;

  const { data, loading, refetch } = useApiQuery<{ items: T[]; total: number }>(
    api,
    path,
  );

  const items: T[] = Array.isArray(data?.items) ? data!.items : [];
  const total: number = data?.total ?? 0;

  const create = useCallback(
    (body: Record<string, unknown>): Promise<ApiResult<T>> =>
      api.post<T>(`/api/resource-center/${kind}`, { ...body, companyId }),
    [api, kind, companyId],
  );

  const update = useCallback(
    (id: string, body: Record<string, unknown>): Promise<ApiResult<T>> =>
      api.patch<T>(`/api/resource-center/${kind}/${id}`, { ...body, companyId }),
    [api, kind, companyId],
  );

  const remove = useCallback(
    (id: string): Promise<ApiResult<unknown>> =>
      api.delete(`/api/resource-center/${kind}/${id}?companyId=${companyId}`),
    [api, kind, companyId],
  );

  return {
    items,
    total,
    loading,
    refetch,
    create,
    update,
    remove,
  };
}
