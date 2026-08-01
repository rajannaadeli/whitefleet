import { Ionicons } from '@expo/vector-icons';

import { ScreenContainer } from '@/src/components/screen-container';
import { EmptyState } from '@/src/components/states/empty-state';

/**
 * Polished placeholder for shell stubs whose real content lands in a later
 * phase. Keeps every route navigable and on-brand — never a blank screen.
 */
export function ComingSoon({
  icon = 'sparkles-outline',
  title,
  message = 'This is coming in a later phase. The screen and its data hook will follow the golden Today template.',
}: {
  icon?: keyof typeof Ionicons.glyphMap;
  title: string;
  message?: string;
}) {
  return (
    <ScreenContainer scroll={false}>
      <EmptyState icon={icon} title={title} message={message} />
    </ScreenContainer>
  );
}
