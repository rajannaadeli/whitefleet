import { AuthProvider } from '@/hooks/use-auth';
import { AppRouter } from '@/app/routes';
import { Toaster } from '@/components/ui/sonner';

export default function App() {
  return (
    <AuthProvider>
      <AppRouter />
      <Toaster richColors position="top-right" />
    </AuthProvider>
  );
}
