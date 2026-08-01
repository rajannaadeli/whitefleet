import { useState, useRef, useEffect, useCallback } from 'react';
import {
  Camera, Pen, Hash, MapPin, AlignLeft, CheckSquare,
  X, Upload, Loader2, CheckCircle2, RotateCcw, Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/hooks/use-auth';
import { useCompany } from '@/hooks/use-company';
import type { TaskInstance, TaskCompletionData } from '@/types';

// ─── Signature Canvas ─────────────────────────────────────────────────────────
function SignatureCanvas({ onCapture, onClear, captured }: {
  onCapture: (d: string) => void; onClear: () => void; captured: string | null;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const last = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const canvas = ref.current; if (!canvas) return;
    const ctx = canvas.getContext('2d')!;
    ctx.strokeStyle = '#1e293b'; ctx.lineWidth = 2.5; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const pos = (e: MouseEvent | TouchEvent) => {
      const r = canvas.getBoundingClientRect();
      if ('touches' in e) { const t = e.touches[0]; return { x: t.clientX - r.left, y: t.clientY - r.top }; }
      return { x: (e as MouseEvent).clientX - r.left, y: (e as MouseEvent).clientY - r.top };
    };
    const start = (e: MouseEvent | TouchEvent) => { drawing.current = true; last.current = pos(e); e.preventDefault(); };
    const move = (e: MouseEvent | TouchEvent) => {
      if (!drawing.current || !last.current) return;
      const p = pos(e);
      ctx.beginPath(); ctx.moveTo(last.current.x, last.current.y); ctx.lineTo(p.x, p.y); ctx.stroke();
      last.current = p; e.preventDefault();
    };
    const stop = () => { if (!drawing.current) return; drawing.current = false; last.current = null; onCapture(canvas.toDataURL()); };
    canvas.addEventListener('mousedown', start); canvas.addEventListener('mousemove', move); canvas.addEventListener('mouseup', stop);
    canvas.addEventListener('touchstart', start, { passive: false }); canvas.addEventListener('touchmove', move, { passive: false }); canvas.addEventListener('touchend', stop);
    return () => { canvas.removeEventListener('mousedown', start); canvas.removeEventListener('mousemove', move); canvas.removeEventListener('mouseup', stop); canvas.removeEventListener('touchstart', start); canvas.removeEventListener('touchmove', move); canvas.removeEventListener('touchend', stop); };
  }, [onCapture]);

  const clear = () => { const c = ref.current; if (c) c.getContext('2d')!.clearRect(0, 0, c.width, c.height); onClear(); };
  if (captured) return (
    <div className="relative rounded-xl border border-emerald-200 overflow-hidden bg-white">
      <img src={captured} className="w-full h-36 object-contain" alt="sig" />
      <button type="button" onClick={clear} className="absolute top-2 right-2 size-7 rounded-full bg-destructive/90 text-white flex items-center justify-center"><RotateCcw className="size-3.5" /></button>
      <p className="absolute bottom-1 left-2 text-[10px] text-emerald-600 font-medium">✓ Signature captured</p>
    </div>
  );
  return (<><canvas ref={ref} width={480} height={150} className="w-full h-36 rounded-xl border-2 border-dashed border-slate-300 bg-white cursor-crosshair touch-none" style={{ touchAction: 'none' }} /><p className="text-[11px] text-muted-foreground text-center">Draw signature above</p></>);
}

// ─── Photo Uploader ───────────────────────────────────────────────────────────
function PhotoUploader({ value, onCapture, taskId }: { value: string | null; onCapture: (u: string) => void; taskId: string; }) {
  const { api } = useAuth(); const { companyId } = useCompany();
  const [uploading, setUploading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handle = useCallback(async (file: File) => {
    if (file.size > 10 * 1024 * 1024) { toast.error('Max 10 MB'); return; }
    setUploading(true);
    const reader = new FileReader();
    reader.onload = async (e) => {
      const r = await api.post<{ url: string }>(`/api/resource-center/tasks/upload-completion-file?companyId=${companyId}`, {
        data: e.target?.result as string, mimeType: file.type, fileName: file.name, taskId,
      });
      setUploading(false);
      if (r.ok && r.data?.url) { onCapture(r.data.url); toast.success('Photo uploaded'); }
      else toast.error((r as any).error ?? 'Upload failed');
    };
    reader.readAsDataURL(file);
  }, [api, companyId, taskId, onCapture]);

  if (value) return (
    <div className="relative rounded-xl overflow-hidden border border-emerald-200">
      <img src={value} className="w-full max-h-48 object-cover" alt="proof" />
      <button type="button" onClick={() => onCapture('')} className="absolute top-2 right-2 size-7 rounded-full bg-destructive/90 text-white flex items-center justify-center"><Trash2 className="size-3.5" /></button>
      <p className="absolute bottom-1 left-2 text-[10px] text-emerald-600 font-medium">✓ Photo uploaded</p>
    </div>
  );
  return (
    <>
      <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) handle(f); }} />
      <button type="button" onClick={() => inputRef.current?.click()} disabled={uploading}
        className="w-full h-32 rounded-xl border-2 border-dashed border-slate-300 hover:border-primary/50 flex flex-col items-center justify-center gap-2 text-muted-foreground hover:text-foreground transition-colors">
        {uploading ? <><Loader2 className="size-6 animate-spin" /><span className="text-sm">Uploading…</span></> : <><Upload className="size-6" /><span className="text-sm">Click to upload photo</span><span className="text-xs opacity-60">JPG, PNG up to 10 MB</span></>}
      </button>
    </>
  );
}

// ─── GPS Picker ───────────────────────────────────────────────────────────────
function LocationPicker({ value, onCapture }: { value: { lat: number; lng: number; accuracy?: number } | null; onCapture: (l: { lat: number; lng: number; accuracy?: number }) => void; }) {
  const [loading, setLoading] = useState(false);
  const capture = () => {
    if (!navigator.geolocation) { toast.error('Geolocation not supported'); return; }
    setLoading(true);
    navigator.geolocation.getCurrentPosition(
      (p) => { setLoading(false); onCapture({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy }); },
      (e) => { setLoading(false); toast.error(`Location: ${e.message}`); },
      { enableHighAccuracy: true, timeout: 15000 },
    );
  };
  if (value) return (
    <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3 space-y-1">
      <p className="flex items-center gap-2 font-medium text-emerald-700 text-sm"><MapPin className="size-4" />Location captured</p>
      <p className="text-xs font-mono text-muted-foreground">{value.lat.toFixed(6)}, {value.lng.toFixed(6)}{value.accuracy ? ` (±${Math.round(value.accuracy)}m)` : ''}</p>
      <a href={`https://maps.google.com/?q=${value.lat},${value.lng}`} target="_blank" rel="noreferrer" className="text-xs text-blue-600 underline">View on Maps</a>
    </div>
  );
  return <Button variant="outline" className="w-full gap-2" onClick={capture} disabled={loading}>{loading ? <Loader2 className="size-4 animate-spin" /> : <MapPin className="size-4" />}{loading ? 'Getting location…' : 'Capture GPS Location'}</Button>;
}

// ─── Proof Icons/Labels ───────────────────────────────────────────────────────
const PROOF_ICONS: Record<string, React.ReactNode> = { image: <Camera className="size-4" />, signature: <Pen className="size-4" />, number: <Hash className="size-4" />, location: <MapPin className="size-4" />, description: <AlignLeft className="size-4" />, checklist: <CheckSquare className="size-4" /> };
const PROOF_LABELS: Record<string, string> = { image: 'Photo', signature: 'Signature', number: 'Number Entry', location: 'GPS Location', description: 'Description', checklist: 'Checklist' };

// ─── Main Modal ───────────────────────────────────────────────────────────────
export function TaskCompletionForm({ task, onCancel, onSubmit, submitting }: {
  task: TaskInstance; onCancel: () => void;
  onSubmit: (data: TaskCompletionData) => Promise<void>; submitting: boolean;
}) {
  const reqs = (task.completionRequirements ?? {}) as Record<string, boolean>;
  const proofs = Object.entries(reqs).filter(([, v]) => v).map(([k]) => k);
  const cFields = (task.templateCustomFields ?? []).filter((f: any) => f.phase === 'completion');

  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [signature, setSignature] = useState<string | null>(null);
  const [number, setNumber] = useState('');
  const [location, setLocation] = useState<{ lat: number; lng: number; accuracy?: number } | null>(null);
  const [description, setDescription] = useState('');
  const [checklist, setChecklist] = useState<Record<string, boolean>>({});
  const [fields, setFields] = useState<Record<string, string>>({});
  const [adminNote, setAdminNote] = useState('');
  const [tab, setTab] = useState(proofs[0] ?? 'description');

  const submit = async () => {
    if (proofs.includes('image') && !imageUrl) { toast.error('Photo required'); return; }
    if (proofs.includes('signature') && !signature) { toast.error('Signature required'); return; }
    if (proofs.includes('number') && !number.trim()) { toast.error('Number entry required'); return; }
    if (proofs.includes('location') && !location) { toast.error('GPS location required'); return; }
    if (proofs.includes('description') && !description.trim()) { toast.error('Description required'); return; }
    await onSubmit({
      proofType: (proofs[0] as TaskCompletionData['proofType']) ?? 'description',
      imageUrl, signatureUrl: signature,
      numberValue: number ? parseFloat(number) : null,
      location, description: description || null,
      checklist: Object.keys(checklist).length ? checklist : null,
      completionFields: fields, adminNote: adminNote || null,
      completedAt: new Date().toISOString(),
    });
  };

  return (
    <div className="flex flex-col h-full bg-background animate-in slide-in-from-right-2 duration-200">
      {/* Header */}
      <div className="flex items-center gap-3 border-b px-5 py-4 shrink-0 bg-emerald-50/60">
        <div className="flex size-9 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
          <CheckCircle2 className="size-5" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="font-semibold text-sm">Add Completion Details</p>
          <p className="text-xs text-muted-foreground truncate">{task.name}</p>
        </div>
        <button type="button" onClick={onCancel} className="size-8 rounded-lg flex items-center justify-center hover:bg-muted/50"><X className="size-4" /></button>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">

        {/* Proof section */}
        {proofs.length > 0 && (
          <div className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Proof of Completion</p>
            {proofs.length > 1 && (
              <div className="flex gap-1 flex-wrap">
                {proofs.map((pt) => (
                  <button key={pt} type="button" onClick={() => setTab(pt)}
                    className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${tab === pt ? 'bg-emerald-600 text-white' : 'bg-muted/60 text-muted-foreground hover:text-foreground'}`}>
                    {PROOF_ICONS[pt]}{PROOF_LABELS[pt]}
                  </button>
                ))}
              </div>
            )}
            {proofs.map((pt) => (
              <div key={pt} className={proofs.length > 1 && tab !== pt ? 'hidden' : 'space-y-2'}>
                {proofs.length === 1 && <div className="flex items-center gap-2 mb-2"><span className="flex size-6 items-center justify-center rounded-md bg-emerald-50 text-emerald-600">{PROOF_ICONS[pt]}</span><span className="text-sm font-medium">{PROOF_LABELS[pt]}</span></div>}
                {pt === 'image' && <PhotoUploader value={imageUrl} onCapture={(u) => setImageUrl(u || null)} taskId={task.id} />}
                {pt === 'signature' && <SignatureCanvas captured={signature} onCapture={setSignature} onClear={() => setSignature(null)} />}
                {pt === 'number' && <Input type="number" placeholder="Enter value…" value={number} onChange={(e) => setNumber(e.target.value)} className="text-lg h-12 text-center font-semibold" />}
                {pt === 'location' && <LocationPicker value={location} onCapture={setLocation} />}
                {pt === 'description' && <Textarea placeholder="Describe how the task was completed…" value={description} onChange={(e) => setDescription(e.target.value)} rows={4} />}
                {pt === 'checklist' && (
                  <div className="rounded-xl border divide-y overflow-hidden">
                    {['Step 1', 'Step 2', 'Step 3'].map((item) => (
                      <label key={item} className="flex items-center gap-3 px-3 py-2.5 cursor-pointer hover:bg-muted/30">
                        <input type="checkbox" checked={!!checklist[item]} onChange={() => setChecklist((p) => ({ ...p, [item]: !p[item] }))} className="size-4 accent-emerald-600" />
                        <span className={`text-sm ${checklist[item] ? 'line-through text-muted-foreground' : ''}`}>{item}</span>
                      </label>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Custom completion fields */}
        {cFields.length > 0 && (
          <div className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Required Fields</p>
            {cFields.map((f: any) => (
              <div key={f.id} className="space-y-1.5">
                <label className="text-sm font-medium">{f.name}{f.required && <span className="text-destructive ml-1">*</span>}</label>
                {f.fieldType === 'textarea' ? (
                  <Textarea value={fields[f.id] ?? ''} onChange={(e) => setFields((p) => ({ ...p, [f.id]: e.target.value }))} rows={3} />
                ) : f.fieldType === 'select' && f.options?.length ? (
                  <select value={fields[f.id] ?? ''} onChange={(e) => setFields((p) => ({ ...p, [f.id]: e.target.value }))} className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm">
                    <option value="">Select…</option>
                    {f.options.map((o: string) => <option key={o} value={o}>{o}</option>)}
                  </select>
                ) : (
                  <Input type={f.fieldType === 'number' ? 'number' : 'text'} value={fields[f.id] ?? ''} onChange={(e) => setFields((p) => ({ ...p, [f.id]: e.target.value }))} className="h-9" />
                )}
              </div>
            ))}
          </div>
        )}

        {/* Admin note */}
        <div className="space-y-1.5">
          <label className="text-sm text-muted-foreground">Admin Note (optional)</label>
          <Textarea placeholder="Notes for audit trail…" value={adminNote} onChange={(e) => setAdminNote(e.target.value)} rows={2} />
        </div>
      </div>

      {/* Footer */}
      <div className="border-t px-5 py-4 flex gap-2 shrink-0">
        <Button variant="outline" className="flex-1" onClick={onCancel} disabled={submitting}>Cancel</Button>
        <Button className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white gap-2" onClick={submit} disabled={submitting}>
          {submitting ? <Loader2 className="size-4 animate-spin" /> : <CheckCircle2 className="size-4" />}Submit
        </Button>
      </div>
    </div>
  );
}
