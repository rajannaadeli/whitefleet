import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Shield } from 'lucide-react';
import { useCompany } from '@/hooks/use-company';
import { Button } from '@/components/ui/button';

export function RequireAdmin({ children }: { children: ReactNode }) {
  const { role } = useCompany();
  const navigate = useNavigate();
  
  if (role !== 'admin') {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] gap-4">
        <Shield className="size-12 text-muted-foreground" />
        <div className="text-center">
          <h2 className="text-lg font-semibold">Admin Access Required</h2>
          <p className="text-sm text-muted-foreground mt-1">
            This section is only available to company administrators.
          </p>
        </div>
        <Button variant="outline" onClick={() => navigate('/dashboard')}>
          Go to Dashboard
        </Button>
      </div>
    );
  }
  
  return <>{children}</>;
}

export function RequireRole({ children, roles }: { children: ReactNode, roles: string[] }) {
  const { role } = useCompany();
  const navigate = useNavigate();
  
  if (!roles.includes(role || 'employee')) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] gap-4">
        <Shield className="size-12 text-muted-foreground" />
        <div className="text-center">
          <h2 className="text-lg font-semibold">Access Denied</h2>
          <p className="text-sm text-muted-foreground mt-1">
            You do not have permission to view this section.
          </p>
        </div>
        <Button variant="outline" onClick={() => navigate('/dashboard')}>
          Go to Dashboard
        </Button>
      </div>
    );
  }
  
  return <>{children}</>;
}
