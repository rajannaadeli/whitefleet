import { createContext, useContext, useEffect, useState } from 'react';

import { setActiveCompanyId } from '@/src/api/client';
import { secureStorage } from '@/src/lib/secure-store';

const STORAGE_KEY = 'wf-active-company-id';

interface ActiveCompanyContextValue {
  activeCompanyId: string | null;
  /** true once the persisted value has been read on boot */
  hydrated: boolean;
  setActiveCompany: (id: string) => void;
  /** set only if nothing is selected yet — used to seed the first membership */
  selectIfUnset: (id: string) => void;
  clear: () => void;
}

const ActiveCompanyContext = createContext<ActiveCompanyContextValue | null>(null);

export function ActiveCompanyProvider({ children }: { children: React.ReactNode }) {
  const [activeCompanyId, setId] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    secureStorage.getItem(STORAGE_KEY).then((stored) => {
      if (stored) {
        setId(stored);
        setActiveCompanyId(stored); // keep the API client's scope in sync
      }
      setHydrated(true);
    });
  }, []);

  const persist = (id: string | null) => {
    setId(id);
    setActiveCompanyId(id);
    if (id) void secureStorage.setItem(STORAGE_KEY, id);
    else void secureStorage.removeItem(STORAGE_KEY);
  };

  const value: ActiveCompanyContextValue = {
    activeCompanyId,
    hydrated,
    setActiveCompany: (id) => persist(id),
    selectIfUnset: (id) => {
      if (!activeCompanyId) persist(id);
    },
    clear: () => persist(null),
  };

  return <ActiveCompanyContext.Provider value={value}>{children}</ActiveCompanyContext.Provider>;
}

export function useActiveCompany(): ActiveCompanyContextValue {
  const ctx = useContext(ActiveCompanyContext);
  if (!ctx) throw new Error('useActiveCompany must be used within <ActiveCompanyProvider>');
  return ctx;
}
