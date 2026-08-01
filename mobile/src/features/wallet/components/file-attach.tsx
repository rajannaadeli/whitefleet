import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Alert, Image, Pressable, View } from 'react-native';

import { Text } from '@/components/ui/text';
import {
  FilePickError,
  pickDocumentFile,
  pickFromCamera,
  pickFromLibrary,
  type PickedFile,
} from '@/src/lib/file-picker';

function prettySize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function SourceButton({
  icon,
  label,
  onPress,
  disabled,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  disabled: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      className="flex-1 items-center gap-1.5 rounded-card border border-border bg-card py-4 active:opacity-80"
      style={{ opacity: disabled ? 0.5 : 1 }}>
      <Ionicons name={icon} size={22} color="hsl(var(--brand))" />
      <Text className="text-xs font-medium">{label}</Text>
    </Pressable>
  );
}

/** Attach a photo or PDF. Self-contained: runs the pickers and surfaces errors. */
export function FileAttach({
  file,
  onChange,
}: {
  file: PickedFile | null;
  onChange: (file: PickedFile | null) => void;
}) {
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<PickedFile | null>) => {
    setBusy(true);
    try {
      const picked = await fn();
      if (picked) onChange(picked);
    } catch (e) {
      Alert.alert("Couldn't add file", e instanceof FilePickError ? e.message : 'Please try again.');
    } finally {
      setBusy(false);
    }
  };

  if (file) {
    const isImage = file.mimeType.startsWith('image/');
    return (
      <View className="flex-row items-center gap-3 rounded-card border border-border bg-card p-3">
        {isImage ? (
          <Image
            source={{ uri: `data:${file.mimeType};base64,${file.base64Data}` }}
            className="h-14 w-14 rounded-md"
          />
        ) : (
          <View className="h-14 w-14 items-center justify-center rounded-md bg-brand/10">
            <Ionicons name="document-text-outline" size={24} color="hsl(var(--brand))" />
          </View>
        )}
        <View className="flex-1">
          <Text className="text-sm font-medium" numberOfLines={1}>
            {file.fileName}
          </Text>
          <Text variant="muted" className="text-xs">
            {prettySize(file.sizeBytes)}
          </Text>
        </View>
        <Pressable onPress={() => onChange(null)} hitSlop={10} accessibilityLabel="Remove file" className="p-1 active:opacity-60">
          <Ionicons name="close-circle" size={22} color="hsl(var(--text-muted))" />
        </Pressable>
      </View>
    );
  }

  return (
    <View className="flex-row gap-2">
      <SourceButton icon="camera-outline" label="Camera" onPress={() => run(pickFromCamera)} disabled={busy} />
      <SourceButton icon="images-outline" label="Photos" onPress={() => run(pickFromLibrary)} disabled={busy} />
      <SourceButton icon="folder-outline" label="File" onPress={() => run(pickDocumentFile)} disabled={busy} />
    </View>
  );
}
