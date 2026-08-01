import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { getMyTasks, patchMyTask, uploadTaskProof } from '@/src/api/endpoints/tasks';
import type { WorkerTaskPatch } from '@/src/api/types/tasks';
import { useActiveCompany } from '@/src/providers/active-company';

export function useMyTasksQuery() {
  const { activeCompanyId } = useActiveCompany();
  return useQuery({
    queryKey: ['my-tasks', activeCompanyId],
    queryFn: getMyTasks,
    enabled: !!activeCompanyId,
  });
}

export function usePatchTaskMutation() {
  const { activeCompanyId } = useActiveCompany();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ taskId, patch }: { taskId: string; patch: WorkerTaskPatch }) =>
      patchMyTask(taskId, patch),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['my-tasks', activeCompanyId] });
    },
  });
}

export function useUploadProofMutation() {
  return useMutation({
    mutationFn: uploadTaskProof,
  });
}
