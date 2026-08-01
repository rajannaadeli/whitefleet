import { createContext, useContext, type ReactNode } from 'react';
import type { PlatformStaffRole } from '@/types';

interface PlatformSession {
  userId: string;
  email: string;
  role: PlatformStaffRole;
}

const PlatformSessionContext = createContext<PlatformSession | null>(null);

export function PlatformSessionProvider({
  value,
  children,
}: {
  value: PlatformSession;
  children: ReactNode;
}) {
  return (
    <PlatformSessionContext.Provider value={value}>
      {children}
    </PlatformSessionContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function usePlatformSession(): PlatformSession {
  const ctx = useContext(PlatformSessionContext);
  if (!ctx) throw new Error('usePlatformSession must be used within PlatformSessionProvider');
  return ctx;
}
