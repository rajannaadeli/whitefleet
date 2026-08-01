import { useMemo, useState, useEffect } from 'react';
import { MapContainer, TileLayer, Circle, Marker, CircleMarker, Popup, Tooltip, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { RefreshCw, MapPin, Boxes, AlertCircle, Clock, Maximize2, Minimize2, Users, MapPinned, ChevronLeft, ChevronRight, CalendarDays } from 'lucide-react';
import { format, subDays, addDays, isToday } from 'date-fns';
import { PageHeader } from '@/components/shared/page-header';
import { EmptyState } from '@/components/shared/empty-state';
import { useApiQuery } from '@/hooks/use-api';
import { useAuth } from '@/hooks/use-auth';
import { useCompany } from '@/hooks/use-company';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { getAssetCategory } from '@/lib/asset-categories';

// ─── Leaflet icon fix (Vite) ──────────────────────────────────────────────────
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png';
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({ iconUrl: markerIcon, iconRetinaUrl: markerIcon2x, shadowUrl: markerShadow });

// ─── Types (mirror GET /asset-map) ────────────────────────────────────────────

interface RosterSite { id: string; name: string; lat: number; lng: number; radiusMeters: number; }
interface MapWorker { id: string; name: string; profilePhoto: string | null; lat: number; lng: number; clockStatus: 'clocked_in' | 'completed' | 'not_in'; asOf: string | null; stale: boolean; }
interface MapAsset {
  id: string; name: string; category: string; locatable: boolean;
  holderId: string | null; holderName: string | null;
  lat: number | null; lng: number | null;
  source: 'worker' | 'roster' | 'unassigned' | 'unlocated';
  estimated: boolean; stale: boolean; asOf: string | null; rosterName: string | null;
}
interface AssetMapData { rosterSites: RosterSite[]; workers: MapWorker[]; assets: MapAsset[]; }

// ─── Helpers ──────────────────────────────────────────────────────────────────

const WORKER_STATUS = {
  clocked_in: { color: '#10b981', label: 'Clocked in' },
  completed: { color: '#6366f1', label: 'Shift done' },
  not_in: { color: '#94a3b8', label: 'Not in' },
};

function asOfLabel(iso: string | null): string {
  if (!iso) return '';
  return `as of ${format(new Date(iso), 'h:mm a')}`;
}

function sourceLabel(a: MapAsset): string {
  if (a.source === 'worker') return a.stale ? "from holder's last clock-out" : "from holder's clock-in";
  if (a.source === 'roster') return `from roster${a.rosterName ? ` · ${a.rosterName}` : ''}`;
  return '';
}

/** divIcon for an asset cluster pin — dashed border signals an estimated position. */
function assetClusterIcon(count: number, source: 'worker' | 'roster') {
  const color = source === 'worker' ? '#2563eb' : '#475569';
  return L.divIcon({
    className: '',
    html: `<div style="
      display:flex;align-items:center;justify-content:center;gap:2px;
      min-width:26px;height:26px;padding:0 6px;border-radius:8px;
      background:#fff;border:2px dashed ${color};color:${color};
      font:600 12px/1 ui-sans-serif,system-ui;box-shadow:0 1px 4px rgba(0,0,0,.25)">
      📦 ${count}</div>`,
    iconSize: [30, 26],
    iconAnchor: [15, 13],
  });
}

// ─── Fit-bounds + size-fix ────────────────────────────────────────────────────

function MapFit({ points, resizeSignal }: { points: Array<[number, number]>; resizeSignal?: unknown }) {
  const map = useMap();
  const key = points.map((p) => p.join(',')).join('|');
  useEffect(() => {
    const timers = [setTimeout(() => map.invalidateSize(), 120), setTimeout(() => map.invalidateSize(), 400)];
    return () => timers.forEach(clearTimeout);
  }, [map, resizeSignal]);
  useEffect(() => {
    if (points.length === 1) map.setView(points[0], Math.max(map.getZoom() ?? 14, 14), { animate: true });
    else if (points.length > 1) map.fitBounds(L.latLngBounds(points.map((p) => L.latLng(p[0], p[1]))), { padding: [60, 60], maxZoom: 16 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, map]);
  return null;
}

function LayerChip({ active, onClick, icon, label, count }: { active: boolean; onClick: () => void; icon: React.ReactNode; label: string; count: number }) {
  return (
    <button
      onClick={onClick}
      className={cn(
        'flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium backdrop-blur-sm transition-colors shadow-sm',
        active ? 'bg-background border-primary/40 text-foreground' : 'bg-background/70 border-border text-muted-foreground hover:text-foreground',
      )}
      title={`${active ? 'Hide' : 'Show'} ${label}`}
    >
      {icon}{label}
      <span className={cn('rounded-full px-1.5 text-[10px] tabular-nums', active ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground')}>{count}</span>
    </button>
  );
}

// ─── Date Navigator ───────────────────────────────────────────────────────────

function DateNavigator({ date, onChange }: { date: Date; onChange: (d: Date) => void }) {
  const today = new Date();
  const isCurrentDay = isToday(date);
  return (
    <div className="flex items-center gap-2">
      <Button variant="outline" size="icon" className="size-8" onClick={() => onChange(subDays(date, 1))}>
        <ChevronLeft className="size-4" />
      </Button>
      <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border bg-card text-sm font-medium min-w-[170px] justify-center">
        <CalendarDays className="size-3.5 text-muted-foreground" />
        {isCurrentDay ? `Today · ${format(date, 'd MMM yyyy')}` : format(date, 'EEE, d MMM yyyy')}
      </div>
      <Button variant="outline" size="icon" className="size-8" onClick={() => onChange(addDays(date, 1))} disabled={isCurrentDay}>
        <ChevronRight className="size-4" />
      </Button>
      {!isCurrentDay && (
        <Button variant="ghost" size="sm" className="text-xs" onClick={() => onChange(today)}>Today</Button>
      )}
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export function AssetMapPage() {
  const { api } = useAuth();
  const { companyId } = useCompany();
  const [selectedDate, setSelectedDate] = useState(new Date());

  const dateStr = format(selectedDate, 'yyyy-MM-dd');

  const { data, loading, refetch } = useApiQuery<AssetMapData>(
    api,
    companyId ? `/api/resource-center/asset-map?companyId=${companyId}&date=${dateStr}` : null,
  );

  const rosterSites = data?.rosterSites ?? [];
  const workers = data?.workers ?? [];
  const assets = data?.assets ?? [];

  const locatedAssets = assets.filter((a) => a.lat != null && a.lng != null);
  const unlocatedAssets = assets.filter((a) => a.lat == null || a.lng == null);

  // Group located assets by coordinate so co-located assets share one pin.
  const assetGroups = useMemo(() => {
    const groups = new Map<string, { lat: number; lng: number; source: 'worker' | 'roster'; assets: MapAsset[] }>();
    for (const a of locatedAssets) {
      const key = `${a.lat!.toFixed(5)},${a.lng!.toFixed(5)}`;
      if (!groups.has(key)) groups.set(key, { lat: a.lat!, lng: a.lng!, source: a.source === 'worker' ? 'worker' : 'roster', assets: [] });
      groups.get(key)!.assets.push(a);
    }
    return Array.from(groups.values());
  }, [locatedAssets]);

  const [fullscreen, setFullscreen] = useState(false);
  const [layers, setLayers] = useState({ geofences: true, workers: true, assets: true });

  // Fit to the visible layers only.
  const points: Array<[number, number]> = [
    ...(layers.workers ? workers.map((w) => [w.lat, w.lng] as [number, number]) : []),
    ...(layers.geofences ? rosterSites.map((s) => [s.lat, s.lng] as [number, number]) : []),
    ...(layers.assets ? locatedAssets.map((a) => [a.lat!, a.lng!] as [number, number]) : []),
  ];
  const firstPoint: [number, number] | undefined =
    workers[0] ? [workers[0].lat, workers[0].lng]
    : rosterSites[0] ? [rosterSites[0].lat, rosterSites[0].lng]
    : locatedAssets[0] ? [locatedAssets[0].lat!, locatedAssets[0].lng!]
    : undefined;

  const center: [number, number] = firstPoint ?? [-33.8688, 151.2093];
  const hasAnything = rosterSites.length > 0 || workers.length > 0 || locatedAssets.length > 0;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Live Map"
        description="Roster sites, worker clock-in locations, and estimated asset positions"
        action={<Button size="sm" variant="ghost" onClick={() => refetch()} className="gap-1.5 text-muted-foreground"><RefreshCw className="size-3.5" /> Refresh</Button>}
      />

      {/* Date navigation */}
      <div className="flex flex-wrap items-center gap-3">
        <DateNavigator date={selectedDate} onChange={setSelectedDate} />
      </div>

      {/* Stats strip */}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-lg border bg-card px-4 py-2.5">
        {[
          { label: 'Roster sites', value: rosterSites.length, icon: <MapPin className="size-3.5 text-indigo-600" />, tone: 'text-foreground' },
          { label: 'Workers on map', value: workers.length, icon: <Clock className="size-3.5 text-emerald-600" />, tone: 'text-foreground' },
          { label: 'Assets located', value: locatedAssets.length, icon: <Boxes className="size-3.5 text-blue-600" />, tone: 'text-blue-600' },
          { label: 'Unlocated', value: unlocatedAssets.length, icon: <AlertCircle className="size-3.5 text-amber-600" />, tone: unlocatedAssets.length > 0 ? 'text-amber-600' : 'text-foreground' },
        ].map(({ label, value, icon, tone }) => (
          <div key={label} className="flex items-center gap-1.5">
            {icon}
            <span className="text-xs text-muted-foreground">{label}</span>
            <span className={`text-sm font-semibold tabular-nums ${tone}`}>{loading ? <Skeleton className="h-4 w-6 inline-block" /> : value}</span>
          </div>
        ))}
      </div>

      {/* Honesty banner */}
      <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/60 px-3 py-2 text-xs text-amber-800">
        <AlertCircle className="size-3.5 mt-0.5 shrink-0" />
        <span>
          Asset positions are <strong>estimated, not live GPS</strong>. Vehicles are placed where their assigned worker last clocked in/out; other assets are placed at their roster site. Each pin shows where the estimate came from and when.
        </span>
      </div>

      {loading ? (
        <Skeleton className="h-[62vh] w-full rounded-xl" />
      ) : !hasAnything ? (
        <EmptyState
          icon={<MapPin className="size-6" />}
          title="Nothing to map yet"
          description="Set a GPS geofence on a roster, or assign a vehicle to a worker who clocks in, to see positions here."
        />
      ) : (
        <>
          <div
            className={cn('relative', fullscreen ? 'fixed inset-0 z-[9999] bg-background' : 'overflow-hidden rounded-xl border')}
            style={{ height: fullscreen ? '100vh' : '62vh' }}
          >
            {/* Layer toggles — centered so they clear the zoom control (left) and fullscreen (right) */}
            <div className="absolute top-3 left-1/2 -translate-x-1/2 z-[1000] flex flex-wrap items-center justify-center gap-1.5 max-w-[calc(100%-7rem)]">
              <LayerChip active={layers.geofences} onClick={() => setLayers((l) => ({ ...l, geofences: !l.geofences }))} icon={<MapPinned className="size-3.5" />} label="Geofences" count={rosterSites.length} />
              <LayerChip active={layers.workers} onClick={() => setLayers((l) => ({ ...l, workers: !l.workers }))} icon={<Users className="size-3.5" />} label="Workers" count={workers.length} />
              <LayerChip active={layers.assets} onClick={() => setLayers((l) => ({ ...l, assets: !l.assets }))} icon={<Boxes className="size-3.5" />} label="Assets" count={locatedAssets.length} />
            </div>
            {/* Fullscreen toggle */}
            <div className="absolute top-3 right-3 z-[1000]">
              <button
                onClick={() => setFullscreen((f) => !f)}
                className="flex size-9 items-center justify-center rounded-lg border bg-background/90 shadow-md backdrop-blur-sm hover:bg-background transition-colors"
                title={fullscreen ? 'Exit fullscreen' : 'Open fullscreen'}
              >
                {fullscreen ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
              </button>
            </div>

            <MapContainer center={center} zoom={13} style={{ height: '100%', width: '100%' }}>
              <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" attribution='&copy; <a href="https://openstreetmap.org">OpenStreetMap</a>' />
              <MapFit points={points} resizeSignal={fullscreen} />

              {/* Roster geofences */}
              {layers.geofences && rosterSites.map((s) => (
                <Circle key={`fence-${s.id}`} center={[s.lat, s.lng]} radius={s.radiusMeters} pathOptions={{ color: '#6366f1', fillColor: '#6366f1', fillOpacity: 0.08, dashArray: '6 4', weight: 2 }}>
                  <Tooltip direction="top"><span className="text-xs font-medium">{s.name} · roster geofence</span></Tooltip>
                </Circle>
              ))}
              {layers.geofences && rosterSites.map((s) => (
                <Marker key={`site-${s.id}`} position={[s.lat, s.lng]}>
                  <Popup><div className="text-xs"><p className="font-semibold">{s.name}</p><p className="text-muted-foreground">Roster site · {s.radiusMeters} m geofence</p></div></Popup>
                </Marker>
              ))}

              {/* Worker clock locations */}
              {layers.workers && workers.map((w) => {
                const cfg = WORKER_STATUS[w.clockStatus];
                return (
                  <CircleMarker key={`worker-${w.id}`} center={[w.lat, w.lng]} radius={9} pathOptions={{ color: cfg.color, fillColor: cfg.color, fillOpacity: 0.85, weight: 2 }}>
                    <Popup>
                      <div className="text-xs">
                        <p className="font-semibold">{w.name}</p>
                        <p className="text-muted-foreground">{cfg.label} {w.asOf ? `· ${asOfLabel(w.asOf)}` : ''}</p>
                      </div>
                    </Popup>
                  </CircleMarker>
                );
              })}

              {/* Asset clusters (estimated) */}
              {layers.assets && assetGroups.map((g, i) => (
                <Marker key={`assets-${i}`} position={[g.lat, g.lng]} icon={assetClusterIcon(g.assets.length, g.source)}>
                  <Popup>
                    <div className="text-xs space-y-1.5 min-w-44">
                      <p className="font-semibold flex items-center gap-1"><Boxes className="size-3.5" /> {g.assets.length} asset{g.assets.length !== 1 ? 's' : ''} here</p>
                      <p className="text-amber-700 flex items-center gap-1"><AlertCircle className="size-3" /> Estimated position</p>
                      <ul className="space-y-1.5 pt-1 border-t">
                        {g.assets.map((a) => {
                          const cat = getAssetCategory(a.category);
                          return (
                            <li key={a.id} className="space-y-0.5">
                              <p className="font-medium flex items-center gap-1"><cat.icon className="size-3" /> {a.name}</p>
                              <p className="text-muted-foreground">{a.holderName ? `Held by ${a.holderName}` : ''}</p>
                              <p className="text-muted-foreground">{sourceLabel(a)} {a.asOf ? `· ${asOfLabel(a.asOf)}` : ''}</p>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  </Popup>
                </Marker>
              ))}
            </MapContainer>
          </div>

          {/* Legend */}
          <div className="flex items-center gap-4 text-xs text-muted-foreground flex-wrap">
            <span className="flex items-center gap-1.5"><span className="inline-block size-3 rounded-full" style={{ backgroundColor: '#10b981' }} /> Clocked-in worker</span>
            <span className="flex items-center gap-1.5"><span className="inline-block size-3 rounded-full" style={{ backgroundColor: '#6366f1' }} /> Shift done</span>
            <span className="flex items-center gap-1.5"><span className="inline-block size-3 rounded-full border-2 border-dashed" style={{ borderColor: '#6366f1' }} /> Roster geofence</span>
            <span className="flex items-center gap-1.5"><span className="inline-flex items-center justify-center size-4 rounded border-2 border-dashed text-[8px]" style={{ borderColor: '#2563eb', color: '#2563eb' }}>📦</span> Asset (estimated)</span>
          </div>

          {/* Unlocated assets */}
          {unlocatedAssets.length > 0 && (
            <div className="rounded-xl border bg-card">
              <div className="border-b px-4 py-2.5 text-sm font-medium flex items-center gap-2">
                <AlertCircle className="size-4 text-amber-600" /> Assets without a location
                <Badge variant="outline" className="text-xs text-amber-700 border-amber-200 bg-amber-50">{unlocatedAssets.length}</Badge>
              </div>
              <ul className="divide-y">
                {unlocatedAssets.map((a) => {
                  const cat = getAssetCategory(a.category);
                  const reason = a.source === 'unassigned'
                    ? 'Not assigned to anyone'
                    : a.locatable
                      ? 'Holder hasn’t clocked in and has no roster site'
                      : 'No roster site set for the holder';
                  return (
                    <li key={a.id} className="flex items-center gap-3 px-4 py-2.5">
                      <div className={`flex size-8 shrink-0 items-center justify-center rounded-lg border ${cat.tone}`}><cat.icon className="size-4" /></div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium truncate">{a.name}</p>
                        <p className="text-xs text-muted-foreground truncate">{a.holderName ? `Held by ${a.holderName} · ` : ''}{reason}</p>
                      </div>
                      <Badge variant="outline" className={`text-[10px] ${cat.tone}`}>{cat.label}</Badge>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </>
      )}
    </div>
  );
}
