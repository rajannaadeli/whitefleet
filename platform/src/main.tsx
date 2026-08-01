import './index.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { AppRoutes } from './app/routes';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <TooltipProvider>
      <AppRoutes />
      <Toaster richColors position="top-right" />
    </TooltipProvider>
  </StrictMode>,
);
