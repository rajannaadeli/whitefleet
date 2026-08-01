import { Suspense, useState } from 'react';
import { Outlet } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { AppSidebar } from './app-sidebar';
import { AppHeader } from './app-header';
import { SidebarContext } from './sidebar-context';

function ContentAreaLoader() {
  return (
    <div className="flex flex-1 items-center justify-center text-muted-foreground">
      <Loader2 className="size-6 animate-spin text-primary" />
    </div>
  );
}

export function RootLayout() {
  const [collapsed, setCollapsed] = useState(false);

  return (
    <SidebarContext.Provider value={{ collapsed, setCollapsed }}>
      <div className="flex h-screen overflow-hidden">
        <AppSidebar />
        <div className="flex flex-1 flex-col overflow-hidden">
          <AppHeader />
          <main className="flex flex-1 flex-col gap-6 overflow-y-auto p-6">
            <Suspense fallback={<ContentAreaLoader />}>
              <Outlet />
            </Suspense>
          </main>
        </div>
      </div>
    </SidebarContext.Provider>
  );
}
