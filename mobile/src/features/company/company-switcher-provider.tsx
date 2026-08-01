import { Ionicons } from '@expo/vector-icons';
import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { createContext, useCallback, useContext, useRef } from 'react';
import { Pressable, View } from 'react-native';

import { AppSheet } from '@/src/components/sheet';
import { UserAvatar } from '@/src/components/user-avatar';
import { Text } from '@/components/ui/text';
import { useWorkContextQuery } from '@/src/features/home/hooks/use-work-context';
import { haptics } from '@/src/lib/haptics';
import { useActiveCompany } from '@/src/providers/active-company';

interface CompanySwitcherContextValue {
  open: () => void;
}

const CompanySwitcherContext = createContext<CompanySwitcherContextValue | null>(null);

function SwitcherContent({ onClose }: { onClose: () => void }) {
  const { data } = useWorkContextQuery();
  const { activeCompanyId, setActiveCompany } = useActiveCompany();
  const memberships = Array.isArray(data?.memberships) ? data!.memberships : [];

  return (
    <View className="px-5 pt-3">
      <View className="mb-3">
        <Text variant="large">Switch company</Text>
      </View>
      {memberships.length === 0 ? (
        <Text variant="muted" className="pb-4">
          You’re not a member of any company yet. Accept an invitation to get started.
        </Text>
      ) : (
        <View className="gap-1">
          {memberships.map((m) => {
            const active = m.companyId === activeCompanyId;
            return (
              <Pressable
                key={m.companyId}
                onPress={() => {
                  haptics.selection();
                  setActiveCompany(m.companyId);
                  onClose();
                }}
                className="min-h-touch flex-row items-center gap-3 rounded-card px-2 py-2 active:bg-muted">
                <UserAvatar name={m.companyName} uri={m.logo} size={40} />
                <Text className="flex-1 text-lg font-semibold" numberOfLines={1}>
                  {m.companyName || 'Unnamed company'}
                </Text>
                {active ? <Ionicons name="checkmark-circle" size={24} color="hsl(var(--brand))" /> : null}
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}

/**
 * One global company-switcher sheet, opened from anywhere via useCompanySwitcher().
 * Keeps the worker anchored to their current screen (craft guide §3.6).
 */
export function CompanySwitcherProvider({ children }: { children: React.ReactNode }) {
  const ref = useRef<BottomSheetModal>(null);
  const open = useCallback(() => ref.current?.present(), []);
  const close = useCallback(() => ref.current?.dismiss(), []);

  return (
    <CompanySwitcherContext.Provider value={{ open }}>
      {children}
      <AppSheet ref={ref}>
        <SwitcherContent onClose={close} />
      </AppSheet>
    </CompanySwitcherContext.Provider>
  );
}

export function useCompanySwitcher(): CompanySwitcherContextValue {
  const ctx = useContext(CompanySwitcherContext);
  if (!ctx) throw new Error('useCompanySwitcher must be used within <CompanySwitcherProvider>');
  return ctx;
}
