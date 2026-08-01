import {
  BottomSheetBackdrop,
  BottomSheetModal,
  BottomSheetView,
  type BottomSheetBackdropProps,
} from '@gorhom/bottom-sheet';
import { forwardRef, useCallback } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useNavColors } from '@/src/lib/theme';

export type AppSheetRef = BottomSheetModal;

/**
 * Tokenized bottom sheet over @gorhom/bottom-sheet — the iOS-clean sheet the
 * craft guide asks for: grabber handle, dimmed backdrop, swipe-down to dismiss,
 * background stays visible. Auto-sizes to its content. Control via a ref:
 * `ref.current?.present()` / `.dismiss()`.
 */
export const AppSheet = forwardRef<BottomSheetModal, { children: React.ReactNode }>(
  function AppSheet({ children }, ref) {
    const c = useNavColors();
    const insets = useSafeAreaInsets();

    const renderBackdrop = useCallback(
      (props: BottomSheetBackdropProps) => (
        <BottomSheetBackdrop {...props} appearsOnIndex={0} disappearsOnIndex={-1} opacity={0.4} pressBehavior="close" />
      ),
      [],
    );

    return (
      <BottomSheetModal
        ref={ref}
        enableDynamicSizing
        backdropComponent={renderBackdrop}
        handleIndicatorStyle={{ backgroundColor: c.border, width: 40 }}
        backgroundStyle={{ backgroundColor: c.surface }}>
        <BottomSheetView style={{ paddingBottom: insets.bottom + 16 }}>{children}</BottomSheetView>
      </BottomSheetModal>
    );
  },
);
