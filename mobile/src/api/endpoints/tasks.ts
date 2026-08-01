import { apiRequest } from '@/src/api/client';
import type { TaskInstance, UploadProofResult, WorkerTaskPatch } from '@/src/api/types/tasks';

/** Task instances assigned to the authenticated worker for the active company. */
export function getMyTasks() {
  return apiRequest<TaskInstance[]>('/api/resource-center/tasks/instances/mine');
}

/**
 * Worker self-update: transition an assigned task to in_progress or completed.
 * Optionally include completionData when marking completed.
 */
export function patchMyTask(taskId: string, patch: WorkerTaskPatch) {
  return apiRequest<{ id: string; status: string }>(
    `/api/resource-center/tasks/instances/${taskId}`,
    { method: 'PATCH', body: patch },
  );
}

/**
 * Upload a completion proof file (base64-encoded image).
 * Body: { data, mimeType, fileName, taskId }
 */
export function uploadTaskProof(payload: {
  data: string;
  mimeType: string;
  fileName: string;
  taskId: string;
}) {
  return apiRequest<UploadProofResult>(
    '/api/resource-center/tasks/upload-completion-file',
    { method: 'POST', body: payload },
  );
}
