import { RefreshControl, ScrollView, View, type ViewProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { cn } from '@/src/lib/utils';

// Clearance so scroll content isn't hidden behind the floating tab bar + Clock
// action on tab screens (harmless slack on stack screens without the bar).
const TAB_BAR_CLEARANCE = 110;

export interface ScreenContainerProps extends ViewProps {
  /** wrap content in a ScrollView (default true) */
  scroll?: boolean;
  /** pull-to-refresh; only applies when scroll */
  refreshing?: boolean;
  onRefresh?: () => void;
  /** drop the default horizontal padding (e.g. for full-bleed lists) */
  noPadding?: boolean;
  /** add the top safe-area inset (for screens with no native header) */
  topInset?: boolean;
  contentClassName?: string;
}

/**
 * The base wrapper every screen uses: safe-area aware, consistent padding,
 * optional scroll + pull-to-refresh. By default the navigator draws the header,
 * so we only pad the bottom; pass `topInset` for headerless screens (e.g. Today).
 */
export function ScreenContainer({
  children,
  scroll = true,
  refreshing,
  onRefresh,
  noPadding = false,
  topInset = false,
  className,
  contentClassName,
  ...props
}: ScreenContainerProps) {
  const insets = useSafeAreaInsets();
  const hPad = noPadding ? '' : 'px-5';
  const paddingTop = (topInset ? insets.top : 0) + 16;

  if (!scroll) {
    return (
      <View
        className={cn('flex-1 bg-background', hPad, className)}
        style={{ paddingTop, paddingBottom: insets.bottom }}
        {...props}>
        {children}
      </View>
    );
  }

  return (
    <ScrollView
      className={cn('flex-1 bg-background', className)}
      contentContainerStyle={{ paddingTop, paddingBottom: insets.bottom + TAB_BAR_CLEARANCE }}
      contentContainerClassName={cn(hPad, 'gap-4', contentClassName)}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      refreshControl={
        onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} /> : undefined
      }>
      {children}
    </ScrollView>
  );
}
