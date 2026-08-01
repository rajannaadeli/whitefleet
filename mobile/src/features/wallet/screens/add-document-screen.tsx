import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, View } from 'react-native';

import type { CatalogueItem } from '@/src/api/types/wallet';
import { ScreenContainer } from '@/src/components/screen-container';
import { EmptyState } from '@/src/components/states/empty-state';
import { ErrorState } from '@/src/components/states/error-state';
import { LoadingState } from '@/src/components/states/loading-state';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Text } from '@/components/ui/text';
import { CatalogueFieldInput } from '@/src/features/wallet/components/catalogue-field';
import { FileAttach } from '@/src/features/wallet/components/file-attach';
import { useAddWalletDocument, useDocumentCatalogueQuery } from '@/src/features/wallet/hooks/use-wallet';
import type { PickedFile } from '@/src/lib/file-picker';
import { haptics } from '@/src/lib/haptics';

/** Add an owned document: search the catalogue → fill its fields → attach a file. */
export default function AddDocumentScreen() {
  const router = useRouter();
  const catalogue = useDocumentCatalogueQuery();
  const add = useAddWalletDocument();

  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<CatalogueItem | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [file, setFile] = useState<PickedFile | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const items = Array.isArray(catalogue.data?.catalogue) ? catalogue.data!.catalogue : [];
  const categories = Array.isArray(catalogue.data?.categories) ? catalogue.data!.categories : [];

  const choose = (item: CatalogueItem) => {
    setSelected(item);
    setValues({});
    setFile(null);
    setErrors({});
    setQuery('');
  };

  const setVal = (key: string, v: string) => {
    setValues((p) => ({ ...p, [key]: v }));
    if (errors[key]) setErrors((p) => { const n = { ...p }; delete n[key]; return n; });
  };

  const submit = async () => {
    if (!selected) return;
    const next: Record<string, string> = {};
    for (const f of selected.fields) {
      if (f.required && !(values[f.key] ?? '').trim()) next[f.key] = `${f.label} is required`;
    }
    if (selected.requiresUpload && !file) next._file = 'Please attach a photo or file';
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    const picked: Record<string, string> = {};
    for (const f of selected.fields) {
      const v = (values[f.key] ?? '').trim();
      if (v) picked[f.key] = v;
    }

    try {
      await add.mutateAsync({
        documentLibraryId: selected.id,
        values: picked,
        upload: file ? { base64Data: file.base64Data, mimeType: file.mimeType, fileName: file.fileName } : null,
      });
      haptics.success();
      router.back();
    } catch (e) {
      haptics.error();
      Alert.alert("Couldn't add document", e instanceof Error ? e.message : 'Please try again.');
    }
  };

  /* ── Phase A: pick a document type ── */
  if (!selected) {
    const q = query.trim().toLowerCase();
    const filtered = q
      ? items.filter((i) => i.name.toLowerCase().includes(q) || i.description.toLowerCase().includes(q))
      : items;
    const groups = categories
      .map((c) => ({ ...c, docs: filtered.filter((i) => i.category === c.id) }))
      .filter((g) => g.docs.length > 0);

    return (
      <ScreenContainer>
        <Input value={query} onChangeText={setQuery} placeholder="Search documents… e.g. Driver Licence" />
        {catalogue.isPending ? (
          <LoadingState rows={4} />
        ) : catalogue.isError ? (
          <ErrorState error={catalogue.error} onRetry={() => catalogue.refetch()} />
        ) : groups.length === 0 ? (
          <EmptyState
            icon="search-outline"
            title={q ? `No match for “${query.trim()}”` : 'No documents available'}
            message={q ? 'Try a different search term.' : 'The WhiteFleet catalogue is empty.'}
          />
        ) : (
          groups.map((g) => (
            <View key={g.id} className="gap-2">
              <Text variant="muted" className="text-xs font-semibold uppercase tracking-wide">
                {g.label}
              </Text>
              {g.docs.map((item) => (
                <Pressable
                  key={item.id}
                  onPress={() => choose(item)}
                  className="flex-row items-center gap-3 rounded-card border border-border bg-card p-4 active:opacity-80">
                  <View className="h-11 w-11 items-center justify-center rounded-full bg-brand/10">
                    <Ionicons name={item.icon as keyof typeof Ionicons.glyphMap} size={22} color="hsl(var(--brand))" />
                  </View>
                  <View className="flex-1 gap-0.5">
                    <Text className="text-base font-semibold">{item.name}</Text>
                    {item.description ? (
                      <Text variant="muted" className="text-sm" numberOfLines={1}>
                        {item.description}
                      </Text>
                    ) : null}
                  </View>
                  <Ionicons name="chevron-forward" size={18} color="hsl(var(--text-muted))" />
                </Pressable>
              ))}
            </View>
          ))
        )}
      </ScreenContainer>
    );
  }

  /* ── Phase B: fill details + attach ── */
  return (
    <ScreenContainer>
      <Pressable
        onPress={() => setSelected(null)}
        className="flex-row items-center gap-2 self-start rounded-full border border-border bg-card px-3 py-1.5 active:opacity-80">
        <Ionicons name="swap-horizontal-outline" size={14} color="hsl(var(--text-muted))" />
        <Text variant="muted" className="text-xs">
          Change type
        </Text>
      </Pressable>

      <View className="gap-1">
        <Text variant="large">{selected.name}</Text>
        {selected.description ? <Text variant="muted">{selected.description}</Text> : null}
      </View>

      <View className="gap-4">
        {selected.fields.map((f) => (
          <CatalogueFieldInput key={f.key} field={f} value={values[f.key] ?? ''} onChange={(v) => setVal(f.key, v)} error={errors[f.key]} />
        ))}
      </View>

      {selected.requiresUpload ? (
        <View className="gap-2">
          <Text className="text-sm font-semibold">
            Attach a photo or file <Text className="text-danger">*</Text>
          </Text>
          <FileAttach
            file={file}
            onChange={(f) => {
              setFile(f);
              if (errors._file) setErrors((p) => { const n = { ...p }; delete n._file; return n; });
            }}
          />
          {errors._file ? <Text className="text-xs text-danger">{errors._file}</Text> : null}
        </View>
      ) : null}

      <View className="flex-row gap-2 rounded-card border border-border bg-card p-3">
        <Ionicons name="shield-checkmark-outline" size={18} color="hsl(var(--text-muted))" style={{ marginTop: 1 }} />
        <Text variant="muted" className="flex-1 text-xs">
          WhiteFleet will review this to verify it. Once verified, you can share it with any company that needs it.
        </Text>
      </View>

      <Button onPress={submit} disabled={add.isPending}>
        {add.isPending ? (
          <ActivityIndicator color="white" />
        ) : (
          <Ionicons name="cloud-upload-outline" size={18} color="white" />
        )}
        <Text>{add.isPending ? 'Submitting…' : 'Add to wallet'}</Text>
      </Button>
    </ScreenContainer>
  );
}
