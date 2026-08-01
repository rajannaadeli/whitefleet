import { type ComponentProps } from 'react';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { Button } from '@/components/ui/button';

export function IconButton({ tooltip, children, ...props }: ComponentProps<typeof Button> & { tooltip: string }) {
  return (
    <Tooltip>
      {/* Base UI TooltipTrigger uses a render prop, not asChild */}
      <TooltipTrigger render={<Button size="icon" variant="ghost" {...props} />}>
        {children}
      </TooltipTrigger>
      <TooltipContent>{tooltip}</TooltipContent>
    </Tooltip>
  );
}
