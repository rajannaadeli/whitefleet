import { createContext, useContext, type ReactNode } from 'react';
import type { CompanyGateResponse } from '@/types';

interface CompanyContextValue {
  userId: number;
  email: string;
  name: string;
  profilePhoto: string | null;
  companyId: string;
  companyName: string;
  companyLogo: string | null;
  role: string;
  membershipCount: number;
  allCompanies: { id: string; name: string; logo: string | null; role: string; isMainAdmin: boolean; isReleased?: boolean }[];
  switchCompany: (companyId: string) => void;
}

const CompanyContext = createContext<CompanyContextValue | null>(null);

export function CompanyProvider({
  children,
  value,
  onSwitchCompany,
}: {
  children: ReactNode;
  value: CompanyGateResponse;
  onSwitchCompany?: (companyId: string) => void;
}) {
  const switchCompany = (id: string) => {
    if (onSwitchCompany) {
      onSwitchCompany(id);
    }
  };

  return (
    <CompanyContext.Provider
      value={{
        userId: value.id ?? 0,
        email: value.email ?? '',
        name: value.name ?? '',
        profilePhoto: value.profile_photo ?? null,
        companyId: value.company_id ?? '',
        companyName: value.company_name ?? '',
        companyLogo: value.company_logo ?? null,
        role: value.systemrole ?? 'employee',
        membershipCount: value.membershipCount ?? 1,
        allCompanies: value.allCompanies ?? [],
        switchCompany,
      }}
    >
      {children}
    </CompanyContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useCompany() {
  const ctx = useContext(CompanyContext);
  if (!ctx) throw new Error('useCompany must be used within CompanyProvider');
  return ctx;
}
