import { useState, useMemo } from 'react';
import { Search, X } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import type { RoleRequirementOption } from '@/types';

interface RoleRequirementsPickerProps {
  options: RoleRequirementOption[];
  loading?: boolean;
  selectedDocumentIds: string[];
  selectedTrainingIds: string[];
  otherTags: string[];
  onChangeDocuments: (ids: string[]) => void;
  onChangeTraining: (ids: string[]) => void;
  onChangeOtherTags: (tags: string[]) => void;
}

function OptionList({
  title,
  items,
  selected,
  onToggle,
}: {
  title: string;
  items: RoleRequirementOption[];
  selected: string[];
  onToggle: (id: string) => void;
}) {
  const [search, setSearch] = useState('');
  const selectedSet = new Set(selected);
  const filtered = useMemo(
    () =>
      items.filter((opt) =>
        search ? opt.name.toLowerCase().includes(search.toLowerCase()) : true,
      ),
    [items, search],
  );

  return (
    <div className="space-y-2">
      <Label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {title}
      </Label>
      <div className="relative">
        <Search className="absolute left-2.5 top-2.5 size-3.5 text-muted-foreground" />
        <Input
          className="pl-8 h-8 text-sm"
          placeholder={`Search ${title.toLowerCase()}…`}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>
      <div className="max-h-44 overflow-y-auto rounded-md border bg-muted/30 divide-y divide-border">
        {filtered.length === 0 ? (
          <p className="py-6 text-center text-xs text-muted-foreground">No options found</p>
        ) : (
          filtered.map((opt) => {
            const checked = selectedSet.has(opt.id);
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onToggle(opt.id)}
                className="flex w-full items-center gap-3 px-3 py-2 text-sm hover:bg-muted transition-colors"
              >
                <span
                  className={`size-4 shrink-0 rounded border flex items-center justify-center transition-colors ${
                    checked
                      ? 'bg-primary border-primary'
                      : 'border-input bg-background'
                  }`}
                >
                  {checked && (
                    <svg
                      viewBox="0 0 10 10"
                      className="size-3 text-primary-foreground"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                    >
                      <polyline points="1.5,5 4,7.5 8.5,2.5" />
                    </svg>
                  )}
                </span>
                <span className="flex-1 text-left truncate">{opt.name}</span>
                {opt.source === 'whitefleet' && (
                  <Badge variant="outline" className="text-[10px] px-1.5 shrink-0">
                    WF
                  </Badge>
                )}
              </button>
            );
          })
        )}
      </div>
      {selected.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-1">
          {selected.map((id) => {
            const opt = items.find((o) => o.id === id);
            if (!opt) return null;
            return (
              <span
                key={id}
                className="flex items-center gap-1 rounded-full bg-primary/10 text-primary text-xs px-2.5 py-0.5"
              >
                {opt.name}
                <button
                  type="button"
                  onClick={() => onToggle(id)}
                  className="hover:text-destructive transition-colors"
                >
                  <X className="size-3" />
                </button>
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function RoleRequirementsPicker({
  options,
  loading,
  selectedDocumentIds,
  selectedTrainingIds,
  otherTags,
  onChangeDocuments,
  onChangeTraining,
  onChangeOtherTags,
}: RoleRequirementsPickerProps) {
  const [tagInput, setTagInput] = useState('');

  const docOptions = options.filter((o) => o.kind === 'document');
  const trainingOptions = options.filter((o) => o.kind === 'training');

  const toggleDoc = (id: string) =>
    onChangeDocuments(
      selectedDocumentIds.includes(id)
        ? selectedDocumentIds.filter((d) => d !== id)
        : [...selectedDocumentIds, id],
    );

  const toggleTraining = (id: string) =>
    onChangeTraining(
      selectedTrainingIds.includes(id)
        ? selectedTrainingIds.filter((t) => t !== id)
        : [...selectedTrainingIds, id],
    );

  const addTag = () => {
    const tag = tagInput.trim();
    if (tag && !otherTags.includes(tag)) {
      onChangeOtherTags([...otherTags, tag]);
    }
    setTagInput('');
  };

  const removeTag = (tag: string) => onChangeOtherTags(otherTags.filter((t) => t !== tag));

  if (loading) {
    return (
      <div className="space-y-2">
        <div className="h-4 w-32 rounded bg-muted animate-pulse" />
        <div className="h-32 rounded-md bg-muted/50 animate-pulse" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <OptionList
        title="Document Requirements"
        items={docOptions}
        selected={selectedDocumentIds}
        onToggle={toggleDoc}
      />

      <Separator />

      <OptionList
        title="Training Requirements"
        items={trainingOptions}
        selected={selectedTrainingIds}
        onToggle={toggleTraining}
      />

      <Separator />

      <div className="space-y-2">
        <Label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Other Tags
        </Label>
        <div className="flex gap-2">
          <Input
            className="h-8 text-sm"
            placeholder="Add a custom tag…"
            value={tagInput}
            onChange={(e) => setTagInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') { e.preventDefault(); addTag(); }
            }}
          />
        </div>
        {otherTags.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {otherTags.map((tag) => (
              <span
                key={tag}
                className="flex items-center gap-1 rounded-full bg-muted text-xs px-2.5 py-0.5"
              >
                {tag}
                <button type="button" onClick={() => removeTag(tag)} className="hover:text-destructive">
                  <X className="size-3" />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
