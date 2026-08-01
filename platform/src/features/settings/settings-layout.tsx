import { Outlet, NavLink } from 'react-router-dom';
import { ROUTES } from '@/lib/constants';
import { cn } from '@/lib/utils';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';

const SETTINGS_NAV = [
  { label: 'General', href: ROUTES.settingsGeneral },
  { label: 'Security', href: ROUTES.settingsSecurity },
  { label: 'Notifications', href: ROUTES.settingsNotifications },
  { label: 'Appearance', href: ROUTES.settingsAppearance },
  { label: 'Connected Apps', href: ROUTES.settingsConnectedApps },
];

export function SettingsLayout() {
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-heading text-2xl font-semibold">Settings</h1>
        <p className="text-sm text-muted-foreground">Manage your platform preferences and account settings.</p>
      </div>
      <Separator />
      <div className="flex gap-8">
        {/* Sidebar nav */}
        <ScrollArea className="w-48 shrink-0">
          <nav className="flex flex-col gap-1">
            {SETTINGS_NAV.map((item) => (
              <NavLink
                key={item.href}
                to={item.href}
                className={({ isActive }) =>
                  cn(
                    'rounded-md px-3 py-2 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-accent text-accent-foreground'
                      : 'text-muted-foreground hover:bg-accent/50 hover:text-foreground',
                  )
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
        </ScrollArea>

        {/* Content */}
        <div className="flex-1 min-w-0">
          <Outlet />
        </div>
      </div>
    </div>
  );
}
