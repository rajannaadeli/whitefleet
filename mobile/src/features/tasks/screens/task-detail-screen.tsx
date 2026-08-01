import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Image, Pressable, TextInput, View } from 'react-native';

import { FileViewerModal } from '@/src/components/file-viewer-modal';
import { normalizeStorageUrl } from '@/src/lib/storage-url';

import { ScreenContainer } from '@/src/components/screen-container';
import { EmptyState } from '@/src/components/states/empty-state';
import { LoadingState } from '@/src/components/states/loading-state';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import type { TaskCompletionData, TaskInstance, TaskPayment } from '@/src/api/types/tasks';
import {
  usePatchTaskMutation,
  useMyTasksQuery,
  useUploadProofMutation,
} from '@/src/features/tasks/hooks/use-tasks';

// ─── Status / priority display config ────────────────────────────────────────

const STATUS_CFG: Record<string, { label: string; bg: string; text: string }> = {
  pending:     { label: 'Pending',     bg: 'bg-slate-100',   text: 'text-slate-600' },
  assigned:    { label: 'Assigned',    bg: 'bg-blue-100',    text: 'text-blue-700' },
  in_progress: { label: 'In Progress', bg: 'bg-indigo-100',  text: 'text-indigo-700' },
  completed:   { label: 'Completed',   bg: 'bg-amber-100',   text: 'text-amber-700' },
  verified:    { label: 'Verified',    bg: 'bg-emerald-100', text: 'text-emerald-700' },
  rejected:    { label: 'Rejected',    bg: 'bg-red-100',     text: 'text-red-700' },
  cancelled:   { label: 'Cancelled',   bg: 'bg-gray-100',    text: 'text-gray-500' },
};

const PRIORITY_CFG: Record<string, { label: string; text: string }> = {
  urgent: { label: 'Urgent', text: 'text-red-600' },
  high:   { label: 'High',   text: 'text-orange-600' },
  medium: { label: 'Medium', text: 'text-amber-600' },
  low:    { label: 'Low',    text: 'text-muted-foreground' },
};

function StatusBadge({ status }: { status: string }) {
  const cfg = STATUS_CFG[status] ?? { label: status, bg: 'bg-muted', text: 'text-muted-foreground' };
  return (
    <View className={`rounded-full px-3 py-1 ${cfg.bg}`}>
      <Text className={`text-xs font-semibold ${cfg.text}`}>{cfg.label}</Text>
    </View>
  );
}

function capitalise(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1).replace(/_/g, ' ');
}

function formatDate(iso: string | null) {
  if (!iso) return null;
  return new Date(iso).toLocaleDateString(undefined, {
    weekday: 'short', day: 'numeric', month: 'long', year: 'numeric',
  });
}

function formatPayment(pay: TaskPayment | null): string | null {
  if (!pay || pay.unit === 'no_pay' || !pay.unit) return null;
  const label = pay.unit.replace('_', ' ');
  return `$${Number(pay.amount ?? 0).toFixed(2)} ${label}`;
}

// ─── Info row ─────────────────────────────────────────────────────────────────

function InfoRow({
  icon,
  label,
  value,
  valueClass,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
  valueClass?: string;
}) {
  return (
    <View className="flex-row items-center gap-3 border-b border-border py-3 last:border-0">
      <View className="w-6 items-center">
        <Ionicons name={icon} size={16} color="hsl(var(--text-muted))" />
      </View>
      <Text variant="muted" className="w-24 text-xs">{label}</Text>
      <Text className={`flex-1 text-sm font-medium ${valueClass ?? 'text-foreground'}`}>{value}</Text>
    </View>
  );
}

// ─── Completion evidence viewer ───────────────────────────────────────────────

function EvidenceViewer({ data }: { data: TaskCompletionData }) {
  const [viewerUrl, setViewerUrl] = useState<string | null>(null);
  const evidenceImage = normalizeStorageUrl(data.imageUrl);

  return (
    <View className="rounded-card border border-emerald-200 bg-emerald-50/60 overflow-hidden">
      <View className="flex-row items-center gap-2 border-b border-emerald-200 bg-emerald-100/60 px-4 py-2.5">
        <Ionicons name="shield-checkmark" size={14} color="#059669" />
        <Text className="text-xs font-semibold uppercase tracking-wide text-emerald-700">
          Completion Evidence
        </Text>
        {data.completedAt ? (
          <Text variant="muted" className="ml-auto text-xs">
            {new Date(data.completedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}
          </Text>
        ) : null}
      </View>

      <View className="gap-3 p-4">
        {evidenceImage ? (
          <View className="gap-1.5">
            <Text variant="muted" className="text-xs font-medium uppercase tracking-wide">Photo</Text>
            <Pressable onPress={() => setViewerUrl(evidenceImage)} className="active:opacity-80">
              <Image
                source={{ uri: evidenceImage }}
                className="w-full rounded-lg bg-muted"
                style={{ height: 180 }}
                resizeMode="cover"
              />
              <View className="absolute bottom-2 right-2 flex-row items-center gap-1 rounded-full bg-black/50 px-2 py-1">
                <Ionicons name="expand-outline" size={12} color="white" />
                <Text className="text-xs text-white">Tap to expand</Text>
              </View>
            </Pressable>
          </View>
        ) : null}

        <FileViewerModal url={viewerUrl} onClose={() => setViewerUrl(null)} />

        {data.description ? (
          <View className="gap-1">
            <Text variant="muted" className="text-xs font-medium uppercase tracking-wide">Description</Text>
            <Text className="text-sm leading-relaxed">{data.description}</Text>
          </View>
        ) : null}

        {data.numberValue != null ? (
          <View className="gap-1">
            <Text variant="muted" className="text-xs font-medium uppercase tracking-wide">Recorded value</Text>
            <Text className="text-2xl font-bold">{data.numberValue}</Text>
          </View>
        ) : null}

        {data.location ? (
          <View className="gap-1">
            <Text variant="muted" className="text-xs font-medium uppercase tracking-wide">GPS Location</Text>
            <Text className="font-mono text-xs text-muted-foreground">
              {data.location.lat.toFixed(6)}, {data.location.lng.toFixed(6)}
              {data.location.accuracy ? ` (±${Math.round(data.location.accuracy)}m)` : ''}
            </Text>
          </View>
        ) : null}

        {data.checklist && Object.keys(data.checklist).length > 0 ? (
          <View className="gap-1.5">
            <Text variant="muted" className="text-xs font-medium uppercase tracking-wide">Checklist</Text>
            {Object.entries(data.checklist).map(([item, checked]) => (
              <View key={item} className="flex-row items-center gap-2">
                <Ionicons
                  name={checked ? 'checkmark-circle' : 'ellipse-outline'}
                  size={16}
                  color={checked ? '#059669' : 'hsl(var(--text-muted))'}
                />
                <Text className={`text-sm ${checked ? 'line-through text-muted-foreground' : ''}`}>
                  {item}
                </Text>
              </View>
            ))}
          </View>
        ) : null}
      </View>
    </View>
  );
}

// ─── Completion form ──────────────────────────────────────────────────────────

interface CompletionFormProps {
  task: TaskInstance;
  onCancel: () => void;
  onSubmit: (data: TaskCompletionData) => Promise<void>;
  submitting: boolean;
}

function CompletionForm({ task, onCancel, onSubmit, submitting }: CompletionFormProps) {
  const uploadProof = useUploadProofMutation();
  const reqs = task.completionRequirements ?? {};
  const requiredProofs = Object.entries(reqs).filter(([, v]) => v).map(([k]) => k);

  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [imageUploading, setImageUploading] = useState(false);
  const [viewerUrl, setViewerUrl] = useState<string | null>(null);
  const [numberValue, setNumberValue] = useState('');
  const [description, setDescription] = useState('');
  const [location, setLocation] = useState<{ lat: number; lng: number; accuracy?: number } | null>(null);
  const [locationLoading, setLocationLoading] = useState(false);
  const [checklist, setChecklist] = useState<Record<string, boolean>>({});

  const needsImage       = requiredProofs.includes('image');
  const needsDescription = requiredProofs.includes('description');
  const needsNumber      = requiredProofs.includes('number');
  const needsLocation    = requiredProofs.includes('location');
  const needsChecklist   = requiredProofs.includes('checklist');

  async function pickPhoto() {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (perm.status !== 'granted') {
      const lib = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (lib.status !== 'granted') {
        Alert.alert('Permission needed', 'Allow camera or photo library access to upload proof.');
        return;
      }
    }
    Alert.alert('Add photo', 'Choose source', [
      {
        text: 'Camera',
        onPress: async () => {
          const r = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.5, base64: true });
          if (!r.canceled) await handleUpload(r.assets[0]);
        },
      },
      {
        text: 'Photo Library',
        onPress: async () => {
          const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.5, base64: true });
          if (!r.canceled) await handleUpload(r.assets[0]);
        },
      },
      { text: 'Cancel', style: 'cancel' },
    ]);
  }

  async function handleUpload(asset: ImagePicker.ImagePickerAsset) {
    if (!asset.base64) { Alert.alert('Error', 'Could not read image data.'); return; }
    setImageUploading(true);
    try {
      const result = await uploadProof.mutateAsync({
        data: asset.base64,
        mimeType: asset.mimeType ?? 'image/jpeg',
        fileName: asset.fileName ?? `proof_${Date.now()}.jpg`,
        taskId: task.id,
      });
      setImageUrl(result.url);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unknown error';
      Alert.alert('Upload failed', msg || 'Could not upload photo. Please try again.');
    } finally {
      setImageUploading(false);
    }
  }

  async function captureLocation() {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission needed', 'Allow location access to capture GPS proof.');
      return;
    }
    setLocationLoading(true);
    try {
      const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      setLocation({
        lat: loc.coords.latitude,
        lng: loc.coords.longitude,
        accuracy: loc.coords.accuracy ?? undefined,
      });
    } catch {
      Alert.alert('Location error', 'Could not get your location. Please try again.');
    } finally {
      setLocationLoading(false);
    }
  }

  async function handleSubmit() {
    if (needsImage && !imageUrl) { Alert.alert('Required', 'Please upload a photo.'); return; }
    if (needsDescription && !description.trim()) { Alert.alert('Required', 'Please add a description.'); return; }
    if (needsNumber && !numberValue.trim()) { Alert.alert('Required', 'Please enter a value.'); return; }
    if (needsLocation && !location) { Alert.alert('Required', 'Please capture your GPS location.'); return; }

    await onSubmit({
      proofType: requiredProofs[0] ?? 'description',
      imageUrl: imageUrl ?? null,
      numberValue: numberValue ? parseFloat(numberValue) : null,
      description: description.trim() || null,
      location,
      checklist: Object.keys(checklist).length ? checklist : null,
      completedAt: new Date().toISOString(),
    });
  }

  return (
    <>
    <ScreenContainer>
      <View className="gap-5">
        {/* Header */}
        <View className="flex-row items-center gap-3">
          <View className="h-10 w-10 items-center justify-center rounded-full bg-emerald-100">
            <Ionicons name="checkmark-circle" size={20} color="#059669" />
          </View>
          <View className="flex-1">
            <Text className="font-semibold">Add Completion Details</Text>
            <Text variant="muted" className="text-xs" numberOfLines={1}>
              {task.name || task.templateName}
            </Text>
          </View>
          <Pressable onPress={onCancel} className="h-9 w-9 items-center justify-center rounded-full active:bg-muted">
            <Ionicons name="close" size={20} color="hsl(var(--text-muted))" />
          </Pressable>
        </View>

        {/* Photo */}
        {needsImage ? (
          <View className="gap-2">
            <Text className="text-sm font-semibold">Photo proof *</Text>
            {imageUrl ? (
              <View>
                <Pressable onPress={() => setViewerUrl(imageUrl)} className="active:opacity-80">
                  <Image source={{ uri: normalizeStorageUrl(imageUrl) ?? imageUrl }} className="w-full rounded-xl bg-muted" style={{ height: 180 }} resizeMode="cover" />
                  <View className="absolute bottom-2 right-2 flex-row items-center gap-1 rounded-full bg-black/50 px-2 py-1">
                    <Ionicons name="expand-outline" size={12} color="white" />
                    <Text className="text-xs text-white">Tap to expand</Text>
                  </View>
                </Pressable>
                <Pressable
                  onPress={() => setImageUrl(null)}
                  className="mt-2 flex-row items-center justify-center gap-1.5 rounded-lg border border-border py-2 active:opacity-70">
                  <Ionicons name="trash-outline" size={14} color="hsl(var(--text-muted))" />
                  <Text variant="muted" className="text-sm">Remove photo</Text>
                </Pressable>
              </View>
            ) : (
              <Pressable
                onPress={pickPhoto}
                disabled={imageUploading}
                className="h-32 items-center justify-center gap-2 rounded-xl border-2 border-dashed border-border active:opacity-70">
                {imageUploading ? (
                  <>
                    <Ionicons name="cloud-upload-outline" size={24} color="hsl(var(--brand))" />
                    <Text variant="muted" className="text-sm">Uploading…</Text>
                  </>
                ) : (
                  <>
                    <Ionicons name="camera-outline" size={28} color="hsl(var(--text-muted))" />
                    <Text variant="muted" className="text-sm">Tap to take or upload a photo</Text>
                    <Text variant="muted" className="text-xs">JPG, PNG up to 10 MB</Text>
                  </>
                )}
              </Pressable>
            )}
          </View>
        ) : null}

        {/* Description */}
        {needsDescription ? (
          <View className="gap-2">
            <Text className="text-sm font-semibold">Description *</Text>
            <TextInput
              value={description}
              onChangeText={setDescription}
              placeholder="Describe how the task was completed…"
              placeholderTextColor="hsl(var(--text-muted))"
              multiline
              numberOfLines={4}
              className="min-h-[96px] rounded-xl border border-border bg-card px-3 py-3 text-sm text-foreground"
              textAlignVertical="top"
            />
          </View>
        ) : null}

        {/* Number entry */}
        {needsNumber ? (
          <View className="gap-2">
            <Text className="text-sm font-semibold">Record a value *</Text>
            <TextInput
              value={numberValue}
              onChangeText={setNumberValue}
              placeholder="0"
              placeholderTextColor="hsl(var(--text-muted))"
              keyboardType="numeric"
              className="rounded-xl border border-border bg-card px-4 py-3 text-center text-2xl font-bold text-foreground"
            />
          </View>
        ) : null}

        {/* GPS Location */}
        {needsLocation ? (
          <View className="gap-2">
            <Text className="text-sm font-semibold">GPS Location *</Text>
            {location ? (
              <View className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 gap-1">
                <View className="flex-row items-center gap-2">
                  <Ionicons name="location" size={16} color="#059669" />
                  <Text className="text-sm font-medium text-emerald-700">Location captured</Text>
                </View>
                <Text className="font-mono text-xs text-muted-foreground">
                  {location.lat.toFixed(6)}, {location.lng.toFixed(6)}
                  {location.accuracy ? ` (±${Math.round(location.accuracy)}m)` : ''}
                </Text>
                <Pressable onPress={() => setLocation(null)}>
                  <Text className="text-xs text-muted-foreground underline">Clear</Text>
                </Pressable>
              </View>
            ) : (
              <Button variant="outline" onPress={captureLocation} disabled={locationLoading}>
                <Ionicons
                  name={locationLoading ? 'hourglass-outline' : 'location-outline'}
                  size={16}
                  color="hsl(var(--text-muted))"
                />
                <Text>{locationLoading ? 'Getting location…' : 'Capture GPS Location'}</Text>
              </Button>
            )}
          </View>
        ) : null}

        {/* Checklist */}
        {needsChecklist ? (
          <View className="gap-2">
            <Text className="text-sm font-semibold">Checklist</Text>
            {['Step 1', 'Step 2', 'Step 3'].map((item) => (
              <Pressable
                key={item}
                onPress={() => setChecklist((p) => ({ ...p, [item]: !p[item] }))}
                className="flex-row items-center gap-3 rounded-xl border border-border bg-card px-4 py-3 active:opacity-80">
                <Ionicons
                  name={checklist[item] ? 'checkbox' : 'square-outline'}
                  size={22}
                  color={checklist[item] ? 'hsl(var(--brand))' : 'hsl(var(--text-muted))'}
                />
                <Text className={`text-sm ${checklist[item] ? 'line-through text-muted-foreground' : ''}`}>
                  {item}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}

        {/* No requirements — just a note */}
        {requiredProofs.length === 0 ? (
          <View className="rounded-xl border border-border bg-muted/40 p-4">
            <Text variant="muted" className="text-sm text-center">
              No proof required. Tap Submit to mark this task as complete.
            </Text>
          </View>
        ) : null}

        {/* Actions */}
        <View className="flex-row gap-3 pt-2">
          <Button variant="outline" className="flex-1" onPress={onCancel} disabled={submitting}>
            <Text>Cancel</Text>
          </Button>
          <Button
            className="flex-1 bg-emerald-600"
            onPress={handleSubmit}
            disabled={submitting || imageUploading}>
            <Ionicons name="checkmark-circle-outline" size={16} color="white" />
            <Text className="text-white font-semibold">
              {submitting ? 'Submitting…' : 'Submit'}
            </Text>
          </Button>
        </View>
      </View>
    </ScreenContainer>

    <FileViewerModal url={viewerUrl} onClose={() => setViewerUrl(null)} />
    </>
  );
}

// ─── Main screen ──────────────────────────────────────────────────────────────

export default function TaskDetailScreen() {
  const router = useRouter();
  const { taskId } = useLocalSearchParams<{ taskId: string }>();
  const query = useMyTasksQuery();
  const patchTask = usePatchTaskMutation();

  const [phase, setPhase] = useState<'view' | 'completing'>('view');

  const tasks = Array.isArray(query.data) ? query.data : [];
  const task = tasks.find((t) => t.id === taskId) ?? null;

  const title = task?.name || task?.templateName || 'Task';
  const status = task?.status ?? '';
  const pay = task?.payment as TaskPayment | null;
  const reqs = task?.completionRequirements ?? {};
  const requiresProof = Object.values(reqs).some(Boolean);
  const priCfg = PRIORITY_CFG[(task?.priority ?? '').toLowerCase()] ?? PRIORITY_CFG.low;

  async function handleStart() {
    if (!task) return;
    try {
      await patchTask.mutateAsync({ taskId: task.id, patch: { status: 'in_progress' } });
    } catch (e) {
      Alert.alert('Error', (e as Error).message ?? 'Failed to start task');
    }
  }

  async function handleRetry() {
    if (!task) return;
    try {
      await patchTask.mutateAsync({ taskId: task.id, patch: { status: 'in_progress' } });
    } catch (e) {
      Alert.alert('Error', (e as Error).message ?? 'Failed');
    }
  }

  async function handleCompleteWithProof(data: TaskCompletionData) {
    if (!task) return;
    await patchTask.mutateAsync({ taskId: task.id, patch: { status: 'completed', completionData: data } });
    setPhase('view');
  }

  function handleMarkComplete() {
    if (!task) return;
    if (requiresProof) {
      setPhase('completing');
    } else {
      Alert.alert('Mark complete', 'Mark this task as completed?', [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Complete',
          style: 'default',
          onPress: async () => {
            try {
              await patchTask.mutateAsync({
                taskId: task.id,
                patch: { status: 'completed', completionData: { completedAt: new Date().toISOString() } },
              });
            } catch (e) {
              Alert.alert('Error', (e as Error).message ?? 'Failed');
            }
          },
        },
      ]);
    }
  }

  // ── Completion form phase ────────────────────────────────────────────────────
  if (phase === 'completing' && task) {
    return (
      <>
        <Stack.Screen options={{ title: 'Add Completion Details', headerBackVisible: false }} />
        <CompletionForm
          task={task}
          onCancel={() => setPhase('view')}
          onSubmit={handleCompleteWithProof}
          submitting={patchTask.isPending}
        />
      </>
    );
  }

  // ── View phase ───────────────────────────────────────────────────────────────
  return (
    <>
      <Stack.Screen options={{ title, headerBackTitle: 'Tasks' }} />
      <ScreenContainer>
        {query.isPending ? (
          <LoadingState rows={6} />
        ) : !task ? (
          <EmptyState icon="alert-circle-outline" title="Task not found" message="This task may have been removed." />
        ) : (
          <View className="gap-4">
            {/* Title + status badges */}
            <View className="rounded-card border border-border bg-card p-4 gap-3">
              <Text className="text-xl font-bold leading-tight">
                {task.name || task.templateName || 'Untitled task'}
              </Text>
              {task.templateName && task.name && task.name !== task.templateName ? (
                <Text variant="muted" className="text-xs">{task.templateName}</Text>
              ) : null}

              <View className="flex-row items-center gap-2 flex-wrap">
                <StatusBadge status={status} />
                {task.priority ? (
                  <View className="flex-row items-center gap-1">
                    <Ionicons name="flag-outline" size={13} color="hsl(var(--text-muted))" />
                    <Text className={`text-xs font-medium ${priCfg.text}`}>{priCfg.label}</Text>
                  </View>
                ) : null}
              </View>

              {task.details ? (
                <Text variant="muted" className="text-sm leading-relaxed">{task.details}</Text>
              ) : null}
            </View>

            {/* Info fields */}
            <View className="rounded-card border border-border bg-card px-4">
              <InfoRow icon="flag-outline" label="Status" value={capitalise(status || 'pending')} />
              {task.priority ? (
                <InfoRow
                  icon="alert-circle-outline"
                  label="Priority"
                  value={capitalise(task.priority)}
                  valueClass={priCfg.text}
                />
              ) : null}
              {task.dueDate ? (
                <InfoRow icon="calendar-outline" label="Due date" value={formatDate(task.dueDate) ?? ''} />
              ) : null}
              {task.scheduledAt && !task.dueDate ? (
                <InfoRow icon="time-outline" label="Scheduled" value={formatDate(task.scheduledAt) ?? ''} />
              ) : null}
              {formatPayment(pay) ? (
                <InfoRow icon="cash-outline" label="Payment" value={formatPayment(pay)!} />
              ) : null}
              {task.createdAt ? (
                <InfoRow
                  icon="create-outline"
                  label="Created"
                  value={formatDate(task.createdAt) ?? ''}
                  valueClass="text-muted-foreground"
                />
              ) : null}
            </View>

            {/* Completion requirements */}
            {requiresProof ? (
              <View className="rounded-card border border-border bg-card p-4 gap-3">
                <View className="gap-0.5">
                  <Text className="text-sm font-semibold">Completion requirements</Text>
                  <Text variant="muted" className="text-xs">
                    You'll need to provide these when marking complete.
                  </Text>
                </View>
                {Object.entries(reqs)
                  .filter(([, v]) => v)
                  .map(([key]) => {
                    const isProvided =
                      status === 'completed' || status === 'verified' || status === 'rejected';
                    return (
                      <View key={key} className="flex-row items-center gap-2.5">
                        <Ionicons
                          name={isProvided ? 'checkmark-circle' : 'ellipse-outline'}
                          size={18}
                          color={isProvided ? 'hsl(var(--success))' : 'hsl(var(--text-muted))'}
                        />
                        <Text className="text-sm">{capitalise(key)}</Text>
                      </View>
                    );
                  })}
              </View>
            ) : null}

            {/* Completion evidence */}
            {(status === 'completed' || status === 'verified' || status === 'rejected') &&
            task.completionData ? (
              <EvidenceViewer data={task.completionData} />
            ) : null}

            {/* Assignees */}
            {task.assignees.length > 0 ? (
              <View className="rounded-card border border-border bg-card p-4 gap-3">
                <Text className="text-sm font-semibold">
                  Assigned to ({task.assignees.length})
                </Text>
                {task.assignees.map((a) => (
                  <View key={a.id} className="flex-row items-center gap-3">
                    <View className="h-9 w-9 items-center justify-center rounded-full bg-brand/20">
                      <Text className="text-xs font-bold text-brand">
                        {(a.name || a.email || '?').charAt(0).toUpperCase()}
                      </Text>
                    </View>
                    <View className="flex-1">
                      <Text className="text-sm font-medium">{a.name || a.email}</Text>
                      {a.status ? (
                        <Text variant="muted" className="text-xs">{capitalise(a.status)}</Text>
                      ) : null}
                    </View>
                  </View>
                ))}
              </View>
            ) : null}

            {/* Assignment history */}
            {task.assignmentLogs.length > 0 ? (
              <View className="rounded-card border border-border bg-card p-4 gap-2">
                <Text className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  History
                </Text>
                {task.assignmentLogs.map((log) => (
                  <View key={log.id} className="flex-row items-start justify-between">
                    <Text className="text-sm font-medium">{log.userName}</Text>
                    <Text variant="muted" className="text-xs">
                      {log.startedAt
                        ? new Date(log.startedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
                        : '—'}
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}

            {/* Action buttons */}
            <View className="gap-3 pb-2">
              {(status === 'pending' || status === 'assigned') ? (
                <Button
                  className="w-full"
                  onPress={handleStart}
                  disabled={patchTask.isPending}>
                  <Ionicons name="play-circle-outline" size={18} color="white" />
                  <Text className="font-semibold text-white">
                    {patchTask.isPending ? 'Starting…' : 'Start Task'}
                  </Text>
                </Button>
              ) : null}

              {status === 'in_progress' ? (
                <Button
                  className="w-full bg-amber-600"
                  onPress={handleMarkComplete}
                  disabled={patchTask.isPending}>
                  <Ionicons name="checkmark-circle-outline" size={18} color="white" />
                  <Text className="font-semibold text-white">
                    {patchTask.isPending
                      ? 'Saving…'
                      : requiresProof
                        ? 'Mark Complete — Add Proof'
                        : 'Mark Complete'}
                  </Text>
                </Button>
              ) : null}

              {status === 'completed' ? (
                <View className="rounded-card border border-amber-200 bg-amber-50/60 flex-row items-center gap-3 p-4">
                  <Ionicons name="hourglass-outline" size={20} color="#d97706" />
                  <View className="flex-1">
                    <Text className="text-sm font-semibold text-amber-700">Awaiting verification</Text>
                    <Text variant="muted" className="text-xs">Your supervisor will review and verify.</Text>
                  </View>
                </View>
              ) : null}

              {status === 'verified' ? (
                <View className="rounded-card border border-emerald-200 bg-emerald-50/60 flex-row items-center gap-3 p-4">
                  <Ionicons name="shield-checkmark" size={20} color="#059669" />
                  <View className="flex-1">
                    <Text className="text-sm font-semibold text-emerald-700">Verified</Text>
                    <Text variant="muted" className="text-xs">This task has been approved by your supervisor.</Text>
                  </View>
                </View>
              ) : null}

              {status === 'rejected' ? (
                <>
                  <View className="rounded-card border border-red-200 bg-red-50/60 flex-row items-center gap-3 p-4">
                    <Ionicons name="close-circle-outline" size={20} color="#dc2626" />
                    <View className="flex-1">
                      <Text className="text-sm font-semibold text-red-700">Rejected</Text>
                      <Text variant="muted" className="text-xs">Contact your supervisor for details, then retry.</Text>
                    </View>
                  </View>
                  <Button variant="outline" className="w-full" onPress={handleRetry} disabled={patchTask.isPending}>
                    <Ionicons name="refresh-outline" size={16} color="hsl(var(--text-muted))" />
                    <Text>{patchTask.isPending ? 'Updating…' : 'Retry Task'}</Text>
                  </Button>
                </>
              ) : null}
            </View>
          </View>
        )}
      </ScreenContainer>
    </>
  );
}
