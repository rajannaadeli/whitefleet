import * as Haptics from 'expo-haptics';

/**
 * Thin, fire-and-forget haptics. Use on the actions that matter — clock in/out,
 * accepting an invite, switching company, completing a task. Errors (e.g. web,
 * or a device without a Taptic Engine) are swallowed so callers never await.
 */
function safe(run: () => Promise<unknown>) {
  void run().catch(() => {});
}

export const haptics = {
  /** light tick for selection changes (tabs, list picks) */
  selection: () => safe(() => Haptics.selectionAsync()),
  light: () => safe(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  medium: () => safe(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)),
  heavy: () => safe(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy)),
  /** confirmation of a meaningful action (clock-in, accept) */
  success: () => safe(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
  warning: () => safe(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)),
  error: () => safe(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)),
};
