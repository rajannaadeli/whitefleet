import { useState } from 'react';
import { Outlet } from 'react-router-dom';
import { AppSidebar } from './app-sidebar';
import { AppHeader } from './app-header';
import { TooltipProvider } from '@/components/ui/tooltip';
import { SidebarContext } from './sidebar-context';

export function RootLayout() {
  const [panelOpen, setPanelOpen] = useState(true);

  return (
    <SidebarContext.Provider value={{ panelOpen, setPanelOpen }}>
      <TooltipProvider>
        <div className="flex h-screen overflow-hidden">
          <AppSidebar />
          <div className="flex flex-1 flex-col overflow-hidden">
            <AppHeader />
            <main className="flex-1 overflow-y-auto p-6">
              <Outlet />
            </main>
          </div>
        </div>
      </TooltipProvider>
    </SidebarContext.Provider>
  );
}
