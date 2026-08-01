import { useState } from 'react';
import { User, Mail, Shield, Camera } from 'lucide-react';
import { useAuth } from '@/hooks/use-auth';
import { usePlatformSession } from '@/hooks/use-platform-session';
import { PageHeader } from '@/components/shared/page-header';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';

import { PLATFORM_ROLE_LABELS } from '@/lib/constants';

export function ProfilePage() {
  const { user } = useAuth();
  const { role, email } = usePlatformSession();

  const displayEmail = user?.email ?? email;
  const fullName = user?.user_metadata?.full_name ?? displayEmail.split('@')[0];
  const initials = fullName.slice(0, 2).toUpperCase();
  const avatarUrl = user?.user_metadata?.avatar_url;
  const roleLabel = PLATFORM_ROLE_LABELS[role] ?? 'Platform';

  const [nameVal] = useState(fullName);
  const [emailVal] = useState(displayEmail);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Profile"
        description="Your platform account details and preferences."
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Profile card */}
        <Card className="lg:col-span-1">
          <CardContent className="flex flex-col items-center gap-4 py-8 text-center">
            <div className="relative">
              <Avatar className="size-24">
                {avatarUrl && <AvatarImage src={avatarUrl} alt={fullName} />}
                <AvatarFallback className="bg-primary text-primary-foreground text-2xl font-bold">
                  {initials}
                </AvatarFallback>
              </Avatar>
              <button
                className="absolute bottom-0 right-0 flex size-8 items-center justify-center rounded-full border-2 border-background bg-primary text-primary-foreground shadow-sm transition-colors hover:bg-primary/80"
                title="Change avatar (coming soon)"
                disabled
              >
                <Camera className="size-4" />
              </button>
            </div>
            <div>
              <h2 className="font-heading text-lg font-semibold">{fullName}</h2>
              <p className="text-sm text-muted-foreground">{displayEmail}</p>
              <Badge variant="secondary" className="mt-2">{roleLabel}</Badge>
            </div>
            <div className="w-full border-t pt-4 text-left space-y-2 text-sm">
              <div className="flex items-center gap-2 text-muted-foreground">
                <Shield className="size-4 shrink-0" />
                <span>{roleLabel}</span>
              </div>
              <div className="flex items-center gap-2 text-muted-foreground">
                <Mail className="size-4 shrink-0" />
                <span className="truncate">{displayEmail}</span>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Edit form */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <User className="size-5" />
              Personal Information
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Display name</Label>
                <Input value={nameVal} readOnly className="bg-muted" placeholder="Your name" />
                <p className="text-xs text-muted-foreground">Managed via your identity provider.</p>
              </div>
              <div className="space-y-1.5">
                <Label>Email</Label>
                <Input value={emailVal} readOnly className="bg-muted" type="email" />
                <p className="text-xs text-muted-foreground">Contact support to change your email.</p>
              </div>
              <div className="space-y-1.5">
                <Label>Role</Label>
                <Input value={roleLabel} readOnly className="bg-muted" />
              </div>
              <div className="space-y-1.5">
                <Label>User ID</Label>
                <Input value={user?.id ?? '—'} readOnly className="bg-muted font-mono text-xs" />
              </div>
            </div>
            <div className="border-t pt-4">
              <p className="text-sm text-muted-foreground">
                Platform profile fields are managed by your identity provider (Supabase Auth).
                To update your name or password, use the <strong>Security</strong> settings tab.
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
