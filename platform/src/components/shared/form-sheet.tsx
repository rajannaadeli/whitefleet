import { Loader2 } from 'lucide-react';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface FormSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  onSave?: () => void;
  saving?: boolean;
  saveLabel?: string;
  children: React.ReactNode;
  /**
   * Controls the width of the sheet.
   * - 'default' — 50vw desktop, full on mobile. Use for standard forms.
   * - 'wide'    — 65vw desktop, full on mobile. Use for complex multi-section forms.
   * Defaults to 'default'.
   */
  size?: 'default' | 'wide';
  /** Set to true for read-only sheets or delete confirmations (hides Save button) */
  hideSave?: boolean;
}

/**
 * Standard right-side sheet for all create/edit forms in WhiteFleet.
 * Follows the Supabase dashboard UI pattern: slide in from the right,
 * scrollable body, sticky header and footer.
 *
 * Usage:
 *   <FormSheet
 *     open={open}
 *     onOpenChange={setOpen}
 *     title="Add Holiday"
 *     onSave={handleSave}
 *     saving={saving}
 *   >
 *     <div className="space-y-4">
 *       ...form fields...
 *     </div>
 *   </FormSheet>
 */
export function FormSheet({
  open,
  onOpenChange,
  title,
  description,
  onSave,
  saving = false,
  saveLabel = 'Save',
  children,
  size = 'default',
  hideSave = false,
}: FormSheetProps) {
  const widthClass = size === 'wide' ? 'sm:max-w-[65vw]' : 'sm:max-w-[50vw]';

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className={cn(
          'flex flex-col overflow-y-auto gap-0 p-0 max-w-[50vw]!',
          widthClass,
        )}
      >
        {/* Header — sticky at top */}
        <SheetHeader className="px-6 pt-6 pb-4 border-b shrink-0">
          <SheetTitle className="text-lg">{title}</SheetTitle>
          {description && (
            <SheetDescription className="text-sm text-muted-foreground">
              {description}
            </SheetDescription>
          )}
        </SheetHeader>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>

        {/* Footer — sticky at bottom */}
        {!hideSave && (
          <SheetFooter className="px-6 py-4 border-t shrink-0 flex flex-row justify-end gap-3">
            <Button
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button onClick={onSave} disabled={saving}>
              {saving && <Loader2 className="mr-2 size-4 animate-spin" />}
              {saving ? 'Saving…' : saveLabel}
            </Button>
          </SheetFooter>
        )}
      </SheetContent>
    </Sheet>
  );
}
