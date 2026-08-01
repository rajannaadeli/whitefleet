/**
 * Helper components for base-maia button/link patterns.
 *
 * base-ui buttons use a `render` prop instead of `asChild`.
 * Use <ButtonLink to="..."> wherever you'd normally do <Button asChild><Link to="...">
 */
import { forwardRef } from 'react';
import { Link, type LinkProps } from 'react-router-dom';
import { buttonVariants } from '@/components/ui/button';
import type { VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

type ButtonLinkProps = LinkProps & VariantProps<typeof buttonVariants> & { className?: string; tooltip?: string };

const ButtonLinkInner = forwardRef<HTMLAnchorElement, Omit<ButtonLinkProps, 'tooltip'>>(
  ({ variant = 'default', size = 'default', className, ...props }, ref) => (
    <Link
      ref={ref}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  ),
);
ButtonLinkInner.displayName = 'ButtonLink';

export const ButtonLink = forwardRef<HTMLAnchorElement, ButtonLinkProps>(
  ({ tooltip, ...props }, ref) => {
    if (tooltip) {
      return (
        <Tooltip>
          <TooltipTrigger render={<ButtonLinkInner ref={ref} {...props} />} />
          <TooltipContent>{tooltip}</TooltipContent>
        </Tooltip>
      );
    }
    return <ButtonLinkInner ref={ref} {...props} />;
  },
);
ButtonLink.displayName = 'ButtonLink';
