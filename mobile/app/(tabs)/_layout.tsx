import { Tabs } from 'expo-router';
import { useEffect } from 'react';

import { AppHeader } from '@/src/components/navigation/app-header';
import { FloatingTabBar } from '@/src/components/navigation/floating-tab-bar';
import { useWorkContextQuery } from '@/src/features/home/hooks/use-work-context';
import { useActiveCompany } from '@/src/providers/active-company';

/** Seed the active company from the first active membership, once, on load. */
function useSeedActiveCompany() {
  const { data } = useWorkContextQuery();
  const { activeCompanyId, hydrated, selectIfUnset } = useActiveCompany();

  useEffect(() => {
    if (!hydrated || activeCompanyId) return;
    const first = data?.memberships?.[0];
    if (first) selectIfUnset(first.companyId);
  }, [hydrated, activeCompanyId, data, selectIfUnset]);
}

export default function TabLayout() {
  useSeedActiveCompany();

  return (
    <Tabs
      tabBar={(props) => <FloatingTabBar {...props} />}
      screenOptions={{
        // Pause background tabs (stops e.g. the Clock elapsed-timer interval
        // from re-rendering off-screen and dropping frames).
        freezeOnBlur: true,
        // One consistent app bar across every screen (hamburger + bell + avatar).
        header: ({ options }) => <AppHeader title={options.title} leading="menu" />,
      }}>
      <Tabs.Screen name="index" options={{ title: 'Today' }} />
      <Tabs.Screen name="schedule" options={{ title: 'Schedule' }} />
      {/* Reached via the floating Clock In/Out action, not a pill tab. */}
      <Tabs.Screen name="clock" options={{ title: 'Clock' }} />
      <Tabs.Screen name="tasks" options={{ title: 'Tasks' }} />
      {/* Wallet is a nested stack — it draws its own headers. */}
      <Tabs.Screen name="wallet" options={{ title: 'Wallet', headerShown: false }} />
    </Tabs>
  );
}
