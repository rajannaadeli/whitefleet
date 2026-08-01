import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return (parts[0]![0]! + parts[parts.length - 1]![0]!).toUpperCase();
}

export interface UserAvatarProps {
  name: string;
  uri?: string | null;
  /** size in px (applied as width/height) */
  size?: number;
  className?: string;
}

/**
 * App composition over the RNR Avatar: shows the image when present, otherwise
 * initials on a muted circle. Keeps the RNR primitive usage DRY across screens.
 */
export function UserAvatar({ name, uri, size = 44, className }: UserAvatarProps) {
  return (
    <Avatar alt={name} style={{ width: size, height: size }} className={cn('bg-brand/15', className)}>
      {uri ? <AvatarImage source={{ uri }} /> : null}
      <AvatarFallback className="bg-brand/15">
        <Text className="font-semibold text-brand" style={{ fontSize: size * 0.36 }}>
          {initials(name)}
        </Text>
      </AvatarFallback>
    </Avatar>
  );
}
