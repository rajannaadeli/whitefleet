import { Navigate, Outlet } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useAuth } from '@/hooks/use-auth';
import { ROUTES } from '@/lib/constants';

/** Redirects to sign-in if there is no active Supabase session. */
export function AuthBoundary() {
  const { session, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-svh items-center justify-center">
        <Loader2 className="size-6 animate-spin text-primary" />
      </div>
    );
  }

  if (!session) {
    return <Navigate to={ROUTES.signIn} replace />;
  }

  return <Outlet />;
}
