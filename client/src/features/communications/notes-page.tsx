import { useState, useEffect, useCallback } from 'react';
import { StickyNote, Plus, Pencil, Trash2, Search } from 'lucide-react';
import { format } from 'date-fns';
import { toast } from 'sonner';
import { PageHeader } from '@/components/shared/page-header';
import { EmptyState } from '@/components/shared/empty-state';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { useAuth } from '@/hooks/use-auth';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { FormSheet } from '@/components/shared/form-sheet';
import { IconButton } from '@/components/shared/icon-button';

// ─── Types ─────────────────────────────────────────────────────────────────────

interface Note {
  id: string;
  title: string;
  content: string;
  color: string;
  created_at: string;
  updated_at: string;
}

// ─── Persistence ───────────────────────────────────────────────────────────────

function notesKey(userId: string) {
  return `wf_notes_${userId}`;
}

function loadNotes(userId: string): Note[] {
  try {
    const raw = localStorage.getItem(notesKey(userId));
    if (!raw) return [];
    return JSON.parse(raw) as Note[];
  } catch {
    return [];
  }
}

function saveNotes(userId: string, notes: Note[]) {
  try {
    localStorage.setItem(notesKey(userId), JSON.stringify(notes));
  } catch {
    // storage quota exceeded — silent fail
  }
}

// ─── Config ────────────────────────────────────────────────────────────────────

const COLORS = [
  { name: 'Yellow', value: 'bg-yellow-50 border-yellow-200', dot: 'bg-yellow-400' },
  { name: 'Blue', value: 'bg-blue-50 border-blue-200', dot: 'bg-blue-400' },
  { name: 'Green', value: 'bg-emerald-50 border-emerald-200', dot: 'bg-emerald-400' },
  { name: 'Pink', value: 'bg-pink-50 border-pink-200', dot: 'bg-pink-400' },
  { name: 'Purple', value: 'bg-violet-50 border-violet-200', dot: 'bg-violet-400' },
  { name: 'Orange', value: 'bg-orange-50 border-orange-200', dot: 'bg-orange-400' },
];

const EMPTY_FORM = { title: '', content: '', color: COLORS[0].value };

// ─── Main Page ─────────────────────────────────────────────────────────────────

export function NotesPage() {
  const { user } = useAuth();
  const userId = user?.id ?? 'guest';

  const [notes, setNotes] = useState<Note[]>([]);
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Note | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Note | null>(null);

  // Load notes from localStorage on mount
  useEffect(() => {
    setNotes(loadNotes(userId));
  }, [userId]);

  const persist = useCallback((updated: Note[]) => {
    setNotes(updated);
    saveNotes(userId, updated);
  }, [userId]);

  const filtered = notes.filter((n) =>
    !search ||
    n.title.toLowerCase().includes(search.toLowerCase()) ||
    n.content.toLowerCase().includes(search.toLowerCase()),
  );

  const openNew = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setOpen(true);
  };

  const openEdit = (note: Note) => {
    setEditing(note);
    setForm({ title: note.title, content: note.content, color: note.color });
    setOpen(true);
  };

  const save = async () => {
    if (!form.title.trim()) { toast.error('Title is required'); return; }
    setSaving(true);
    const now = new Date().toISOString();
    let updated: Note[];
    if (editing) {
      updated = notes.map((x) => x.id === editing.id ? { ...x, ...form, updated_at: now } : x);
      toast.success('Note updated');
    } else {
      const newNote: Note = { id: crypto.randomUUID(), ...form, created_at: now, updated_at: now };
      updated = [newNote, ...notes];
      toast.success('Note created');
    }
    persist(updated);
    setSaving(false);
    setOpen(false);
  };

  const remove = () => {
    if (!deleteTarget) return;
    const updated = notes.filter((x) => x.id !== deleteTarget.id);
    persist(updated);
    setDeleteTarget(null);
    toast.success('Note deleted');
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notes"
        description="Your personal notes and reminders"
        action={<Button size="sm" onClick={openNew}><Plus className="mr-1.5 size-4" />New note</Button>}
      />

      <div className="relative">
        <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input className="pl-9" placeholder="Search notes…" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<StickyNote className="size-6" />}
          title="No notes"
          description={search ? 'No notes match your search.' : 'Write your first note to get started.'}
          action={{ label: 'New note', onClick: openNew }}
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((note) => (
            <Card key={note.id} className={`border ${note.color} transition-all hover:shadow-md group`}>
              <CardContent className="pt-4 pb-3">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-semibold text-sm leading-snug">{note.title}</p>
                  <div className="flex gap-1 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
                    <IconButton tooltip="Edit note" onClick={() => openEdit(note)}>
                      <Pencil className="size-3" />
                    </IconButton>
                    <IconButton tooltip="Delete note" variant="destructive" onClick={() => setDeleteTarget(note)}>
                      <Trash2 className="size-3" />
                    </IconButton>
                  </div>
                </div>
                <p className="mt-2 text-xs leading-relaxed whitespace-pre-line text-muted-foreground line-clamp-5">
                  {note.content || <span className="italic">No content</span>}
                </p>
                <p className="mt-3 text-[10px] text-muted-foreground">
                  Updated {format(new Date(note.updated_at), 'd MMM yyyy')}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <FormSheet
        open={open}
        onOpenChange={setOpen}
        title={editing ? 'Edit note' : 'New note'}
        onSave={save}
        saving={saving}
        saveLabel={editing ? 'Save changes' : 'Create note'}
      >
        <div className="space-y-4 py-2">
          <div className="space-y-1.5">
            <Label>Title <span className="text-destructive">*</span></Label>
            <Input
              placeholder="e.g. Site visit checklist"
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Content</Label>
            <Textarea
              placeholder="Write your note…"
              value={form.content}
              onChange={(e) => setForm((f) => ({ ...f, content: e.target.value }))}
              rows={6}
              className="resize-none"
            />
          </div>
          <div>
            <p className="text-xs text-muted-foreground mb-2">Colour</p>
            <div className="flex gap-2">
              {COLORS.map((c) => (
                <button
                  key={c.name}
                  type="button"
                  title={c.name}
                  className={`size-6 rounded-full border-2 transition-all ${c.dot} ${form.color === c.value ? 'ring-2 ring-offset-2 ring-primary scale-110' : ''}`}
                  onClick={() => setForm((f) => ({ ...f, color: c.value }))}
                />
              ))}
            </div>
          </div>
        </div>
      </FormSheet>

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(v) => !v && setDeleteTarget(null)}
        title="Delete Note"
        description={`Delete "${deleteTarget?.title}"? This cannot be undone.`}
        confirmLabel="Delete"
        destructive
        loading={false}
        onConfirm={remove}
      />
    </div>
  );
}
