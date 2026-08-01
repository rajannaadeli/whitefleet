import * as React from 'react';
import { Tooltip, TooltipContent, TooltipTrigger, TooltipProvider } from '@/components/ui/tooltip';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  tooltip: string;
  variant?: 'default' | 'ghost' | 'outline' | 'secondary' | 'destructive';
  size?: 'sm' | 'default' | 'lg' | 'icon';
  tooltipSide?: 'top' | 'bottom' | 'left' | 'right';
  children: React.ReactNode;
}

/**
 * Standard icon-only button with tooltip.
 * All icon-only buttons MUST use this component instead of bare <Button size="icon">.
 * 200ms tooltip delay is the WhiteFleet standard.
 *
 * Usage:
 *   <IconButton tooltip="Edit employee" onClick={handleEdit}>
 *     <Pencil className="size-4" />
 *   </IconButton>
 */
export const IconButton = React.forwardRef<HTMLButtonElement, IconButtonProps>(
  ({ tooltip, variant = 'ghost', size = 'icon', tooltipSide = 'top', className, children, ...props }, ref) => {
    return (
      <TooltipProvider delay={200}>
        <Tooltip>
          <TooltipTrigger render={
            <Button
              ref={ref}
              variant={variant}
              size={size}
              className={cn('shrink-0', className)}
              {...props}
            >
              {children}
            </Button>
          } />
          <TooltipContent side={tooltipSide}>
            {tooltip}
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
    );
  }
);
IconButton.displayName = 'IconButton';
