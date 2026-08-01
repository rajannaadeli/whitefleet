import { Ionicons } from '@expo/vector-icons';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, View, Image, useWindowDimensions } from 'react-native';

import { Text } from '@/components/ui/text';
import { normalizeStorageUrl } from '@/src/lib/storage-url';

/** Returns true if the URL/mimeType points to an image we can render with <Image>. */
export function isImageFile(url: string, mimeType?: string | null): boolean {
  if (mimeType?.startsWith('image/')) return true;
  const lower = url.toLowerCase().split('?')[0];
  return /\.(jpg|jpeg|png|webp|gif|heic|heif)$/.test(lower);
}

/**
 * Opens a file in the best viewer for its type:
 *   - Images → fullscreen in-app modal (call the returned setter)
 *   - PDFs / other → in-app browser overlay (SFSafariViewController / Chrome Custom Tab)
 *
 * Usage:
 *   const [viewerUrl, setViewerUrl] = useState<string | null>(null);
 *   ...
 *   <OpenFileButton url={url} mimeType={mimeType} onImagePress={setViewerUrl} />
 *   <FileViewerModal url={viewerUrl} onClose={() => setViewerUrl(null)} />
 */
export async function openNonImageFile(url: string) {
  const target = normalizeStorageUrl(url) ?? url;
  await WebBrowser.openBrowserAsync(target, {
    presentationStyle: WebBrowser.WebBrowserPresentationStyle.FULL_SCREEN,
    enableBarCollapsing: true,
  });
}

// ─── Fullscreen image modal ───────────────────────────────────────────────────

interface FileViewerModalProps {
  url: string | null;
  mimeType?: string | null;
  onClose: () => void;
}

export function FileViewerModal({ url, mimeType, onClose }: FileViewerModalProps) {
  const { width, height } = useWindowDimensions();
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const resolved = normalizeStorageUrl(url);

  // Reset load state whenever a new url is shown.
  useEffect(() => {
    setLoading(true);
    setFailed(false);
  }, [resolved]);

  if (!url || !resolved) return null;

  const showAsImage = isImageFile(resolved, mimeType);

  return (
    <Modal
      visible={!!url}
      animationType="fade"
      presentationStyle="fullScreen"
      statusBarTranslucent
      onRequestClose={onClose}>
      <View className="flex-1 bg-black">
        {/* Close button */}
        <Pressable
          onPress={onClose}
          className="absolute right-4 top-14 z-10 h-10 w-10 items-center justify-center rounded-full bg-black/50 active:opacity-70"
          hitSlop={12}>
          <Ionicons name="close" size={22} color="white" />
        </Pressable>

        {showAsImage && !failed ? (
          <ScrollView
            contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', alignItems: 'center' }}
            maximumZoomScale={4}
            minimumZoomScale={1}
            showsVerticalScrollIndicator={false}
            showsHorizontalScrollIndicator={false}
            centerContent>
            <Image
              source={{ uri: resolved }}
              style={{ width, height: height * 0.85 }}
              resizeMode="contain"
              onLoadEnd={() => setLoading(false)}
              onError={() => {
                setLoading(false);
                setFailed(true);
              }}
            />
          </ScrollView>
        ) : failed ? (
          <View className="flex-1 items-center justify-center gap-3 px-8">
            <Ionicons name="cloud-offline-outline" size={56} color="white" />
            <Text className="text-center text-white text-lg font-semibold">Couldn&apos;t load file</Text>
            <Text className="text-center text-white/60 text-sm">
              The file couldn&apos;t be reached. Check your connection, or it may need to be re-uploaded.
            </Text>
            <Pressable
              onPress={() => openNonImageFile(resolved)}
              className="mt-2 rounded-full border border-white/30 px-4 py-2 active:opacity-70">
              <Text className="text-white text-sm">Try opening in browser</Text>
            </Pressable>
          </View>
        ) : (
          /* Non-image safety net — we usually open WebBrowser before reaching here. */
          <View className="flex-1 items-center justify-center gap-4 px-8">
            <Ionicons name="document-text-outline" size={64} color="white" />
            <Text className="text-center text-white text-lg font-semibold">Document</Text>
            <Pressable
              onPress={() => openNonImageFile(resolved)}
              className="mt-2 rounded-full border border-white/30 px-4 py-2 active:opacity-70">
              <Text className="text-white text-sm">Open file</Text>
            </Pressable>
          </View>
        )}

        {/* Loading spinner overlay while the image fetches */}
        {showAsImage && loading && !failed ? (
          <View className="absolute inset-0 items-center justify-center" pointerEvents="none">
            <ActivityIndicator size="large" color="white" />
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

// ─── Convenience open-file button ─────────────────────────────────────────────

interface OpenFileButtonProps {
  url: string;
  mimeType?: string | null;
  label?: string;
  onImageOpen: (url: string) => void;
}

/**
 * A single "View file" pressable that:
 * - For images: calls onImageOpen(url) so the parent can show <FileViewerModal>
 * - For PDFs/other: opens the in-app browser immediately
 */
export function OpenFileButton({ url, mimeType, label, onImageOpen }: OpenFileButtonProps) {
  const asImage = isImageFile(url, mimeType);
  const icon: keyof typeof Ionicons.glyphMap = asImage ? 'image-outline' : 'document-outline';

  const handlePress = async () => {
    if (asImage) {
      onImageOpen(url);
    } else {
      await openNonImageFile(url);
    }
  };

  return (
    <Pressable
      onPress={handlePress}
      className="flex-row items-center gap-3 rounded-card border border-border bg-card px-4 py-3 active:opacity-80">
      <View className="h-10 w-10 items-center justify-center rounded-full bg-brand/10">
        <Ionicons name={icon} size={20} color="hsl(var(--brand))" />
      </View>
      <View className="flex-1">
        <Text className="text-sm font-semibold text-brand">
          {label ?? (asImage ? 'View photo' : 'View document')}
        </Text>
        <Text variant="muted" className="text-xs">
          {asImage ? 'Tap to view full size' : 'Opens in-app viewer'}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={16} color="hsl(var(--text-muted))" />
    </Pressable>
  );
}
