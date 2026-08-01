import { useMutation, useQueryClient } from '@tanstack/react-query';

import { checkIn, checkOut } from '@/src/api/endpoints/attendance';
import { haptics } from '@/src/lib/haptics';
import { getCurrentCoords } from '@/src/lib/location';
import { useActiveCompany } from '@/src/providers/active-company';

/**
 * Clock-in / clock-out mutations: capture GPS, POST to the real endpoint, then
 * refetch the company-scoped attendance status. Haptics confirm the outcome.
 */
export function useClockMutations() {
  const qc = useQueryClient();
  const { activeCompanyId } = useActiveCompany();

  const invalidate = () => qc.invalidateQueries({ queryKey: ['attendance-status', activeCompanyId] });

  const clockIn = useMutation({
    mutationFn: async (rosterId: string | null) => {
      if (!activeCompanyId) throw new Error('No active company selected.');
      const { lat, lng } = await getCurrentCoords();
      return checkIn({ companyId: activeCompanyId, rosterId, lat, lng });
    },
    onSuccess: () => {
      haptics.success();
      invalidate();
    },
    onError: () => haptics.error(),
  });

  const clockOut = useMutation({
    mutationFn: async (rosterId: string | null) => {
      if (!activeCompanyId) throw new Error('No active company selected.');
      const { lat, lng } = await getCurrentCoords();
      return checkOut({ companyId: activeCompanyId, rosterId, lat, lng });
    },
    onSuccess: () => {
      haptics.success();
      invalidate();
    },
    onError: () => haptics.error(),
  });

  return { clockIn, clockOut };
}
