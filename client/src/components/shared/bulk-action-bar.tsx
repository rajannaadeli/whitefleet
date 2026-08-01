import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

interface BulkActionBarProps {
  /** Number of currently selected rows */
  selectedCount: number;
  /** Total rows in view (for "select all" label) */
  totalCount: number;
  /** Called when user clicks the "Select all N" option */
  onSelectAll?: () => void;
  /** Called when user clicks the ✕ clear button */
  onClearSelection: () => void;
  /** Action buttons to render on the right side */
  children: React.ReactNode;
  className?: string;
}

/**
 * BulkActionBar — slides up from the bottom of a table when rows are selected.
 * Place at the bottom of a page/card, outside the table container.
 *
 * Usage:
 *   <BulkActionBar
 *     selectedCount={selected.size}
 *     totalCount={rows.length}
 *     onClearSelection={() => setSelected(new Set())}
 *     onSelectAll={() => setSelected(new Set(rows.map(r => r.id)))}
 *   >
 *     <Button variant="outline" size="sm" onClick={handleBulkDelete}>
 *       <Trash2 className="size-4 mr-1.5" /> Delete
 *     </Button>
 *   </BulkActionBar>
 */
export function BulkActionBar({
  selectedCount,
  totalCount,
  onSelectAll,
  onClearSelection,
  children,
  className,
}: BulkActionBarProps) {
  const visible = selectedCount > 0;

  return (
    <div
      aria-live="polite"
      aria-label={`${selectedCount} items selected`}
      className={cn(
        // Slide up/down transition
        'fixed bottom-6 left-1/2 -translate-x-1/2 z-50',
        'flex items-center gap-3 px-4 py-2.5',
        'rounded-xl border border-border/80 bg-background/95 backdrop-blur-sm shadow-lg',
        'transition-all duration-300 ease-out',
        visible
          ? 'translate-y-0 opacity-100 pointer-events-auto'
          : 'translate-y-6 opacity-0 pointer-events-none',
        className,
      )}
    >
      {/* Selection count + clear */}
      <div className="flex items-center gap-2 pr-3 border-r border-border">
        <span className="flex size-6 items-center justify-center rounded-md bg-primary text-primary-foreground text-xs font-bold shrink-0">
          {selectedCount}
        </span>
        <span className="text-sm font-medium whitespace-nowrap">
          {selectedCount === 1 ? '1 selected' : `${selectedCount} selected`}
        </span>
        {onSelectAll && selectedCount < totalCount && (
          <button
            type="button"
            onClick={onSelectAll}
            className="text-xs text-primary hover:underline whitespace-nowrap"
          >
            Select all {totalCount}
          </button>
        )}
        <button
          type="button"
          onClick={onClearSelection}
          className="flex size-5 items-center justify-center rounded-full hover:bg-muted transition-colors text-muted-foreground hover:text-foreground"
          aria-label="Clear selection"
        >
          <X className="size-3" />
        </button>
      </div>

      {/* Action buttons slot */}
      <div className="flex items-center gap-2">
        {children}
      </div>
    </div>
  );
}
