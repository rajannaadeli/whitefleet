import { MapContainer, TileLayer, CircleMarker, Circle, Marker, Tooltip, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { LayoutGrid, List, Maximize2, Minimize2 } from 'lucide-react';
import { useEffect, useState } from 'react';

// ─── Fix Leaflet icon paths (Vite) ───────────────────────────────────────────
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png';
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({ iconUrl: markerIcon, iconRetinaUrl: markerIcon2x, shadowUrl: markerShadow });

// ─── Types ────────────────────────────────────────────────────────────────────

export interface AttendanceWorker {
  userId: string;
  name: string;
  email: string;
  profilePhoto: string | null;
  checkInTime: string | null;
  checkOutTime: string | null;
  checkInLat: number | null;
  checkInLng: number | null;
  status: 'clocked_in' | 'completed' | 'not_in';
  totalDurationMinutes: number | null;
  sessionsCount: number;
}

/** A roster geofence to overlay on the map (shown even when nobody has clocked in). */
export interface RosterSite {
  id: string;
  name: string;
  lat: number;
  lng: number;
  radiusMeters: number;
}

function formatDuration(minutes: number) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

// ─── Constants ────────────────────────────────────────────────────────────────

const STATUS_CONFIG: Record<
  AttendanceWorker['status'],
  { color: string; fill: string; label: string }
> = {
  clocked_in: { color: '#10b981', fill: '#10b981', label: 'Clocked In' },
  completed: { color: '#6366f1', fill: '#6366f1', label: 'Completed' },
  not_in: { color: '#94a3b8', fill: '#94a3b8', label: 'Not In' },
};

// ─── Fit-bounds + size-fix handler ────────────────────────────────────────────

/**
 * Frames the map around all plotted points (worker check-ins + roster geofences)
 * and fixes Leaflet sizing after the container settles (tab switch / fullscreen).
 */
function MapFit({ points }: { points: Array<[number, number]> }) {
  const map = useMap();
  const key = points.map((p) => p.join(',')).join('|');

  useEffect(() => {
    const timers = [setTimeout(() => map.invalidateSize(), 120), setTimeout(() => map.invalidateSize(), 400)];
    return () => timers.forEach(clearTimeout);
  }, [map]);

  useEffect(() => {
    if (points.length === 1) {
      map.setView(points[0], Math.max(map.getZoom() ?? 15, 15), { animate: true });
    } else if (points.length > 1) {
      map.fitBounds(L.latLngBounds(points.map((p) => L.latLng(p[0], p[1]))), { padding: [50, 50], maxZoom: 16 });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, map]);

  return null;
}

// ─── Map Component ────────────────────────────────────────────────────────────

function AttendanceLeafletMap({ workers, rosterSites = [] }: { workers: AttendanceWorker[]; rosterSites?: RosterSite[] }) {
  const [isFullScreen, setIsFullScreen] = useState(false);
  const mapped = workers.filter((w) => w.checkInLat != null && w.checkInLng != null);

  // All plotted points — worker check-ins first, then roster geofence centres.
  const points: Array<[number, number]> = [
    ...mapped.map((w) => [w.checkInLat!, w.checkInLng!] as [number, number]),
    ...rosterSites.map((s) => [s.lat, s.lng] as [number, number]),
  ];

  // Default centre: first worker with GPS, else first roster site, else Sydney.
  const center: [number, number] = points.length > 0 ? points[0] : [-33.8688, 151.2093];

  if (mapped.length === 0 && rosterSites.length === 0) {
    return (
      <div className="flex items-center justify-center min-h-[60vh] rounded-xl border bg-muted/20 text-sm text-muted-foreground">
        No GPS check-in data or roster location set for today
      </div>
    );
  }

  const toggleFullScreen = () => {
    setIsFullScreen(!isFullScreen);
  };

  return (
    <div
      className={[
        'transition-all duration-300',
        isFullScreen
          ? 'fixed inset-0 z-[9999] w-full h-full bg-background flex flex-col'
          : 'relative overflow-hidden border rounded-xl',
      ].join(' ')}
      style={{ height: isFullScreen ? '100vh' : '60vh' }}
    >
      {/* Fullscreen Overlay Button */}
      <div className="absolute top-3 right-3 z-[1000]">
        <button
          onClick={toggleFullScreen}
          className="p-2 rounded-lg bg-background/90 hover:bg-background border shadow-md text-foreground hover:text-primary transition-colors flex items-center justify-center size-9 backdrop-blur-sm"
          title={isFullScreen ? 'Exit Fullscreen' : 'Open Fullscreen'}
        >
          {isFullScreen ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
        </button>
      </div>

      {/* Legend inside fullscreen mode */}
      {isFullScreen && (
        <div className="absolute bottom-6 left-6 z-[1000] bg-background/90 p-3.5 rounded-xl border shadow-lg backdrop-blur-sm max-w-xs space-y-2">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Status Legend</p>
          <div className="flex flex-col gap-2">
            {Object.entries(STATUS_CONFIG).map(([key, cfg]) => (
              <span key={key} className="flex items-center gap-2 text-xs font-medium text-foreground">
                <span className="inline-block size-3 rounded-full border shadow-sm" style={{ backgroundColor: cfg.fill, borderColor: cfg.color }} />
                {cfg.label}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Map Element */}
      <div className={`flex-1 w-full h-full relative overflow-hidden ${!isFullScreen ? 'rounded-lg' : ''}`} >
        <MapContainer key={isFullScreen ? 'full' : 'inline'} center={center} zoom={13} style={{ height: isFullScreen ? '100vh' : '60vh', width: '100%' }}>
          <TileLayer
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            attribution='&copy; <a href="https://openstreetmap.org">OpenStreetMap</a>'
          />
          <MapFit points={points} />

          {/* Roster geofences — rendered first so worker pins sit on top */}
          {rosterSites.map((s) => (
            <Circle
              key={`fence-${s.id}`}
              center={[s.lat, s.lng]}
              radius={s.radiusMeters}
              pathOptions={{ color: '#6366f1', fillColor: '#6366f1', fillOpacity: 0.1, dashArray: '6 4', weight: 2 }}
            >
              <Tooltip permanent={false} direction="top">
                <div className="text-xs font-medium">
                  <p>{s.name}</p>
                  <p className="text-muted-foreground">Roster geofence · {s.radiusMeters} m</p>
                </div>
              </Tooltip>
            </Circle>
          ))}
          {rosterSites.map((s) => (
            <Marker key={`site-${s.id}`} position={[s.lat, s.lng]}>
              <Tooltip permanent={false} direction="top" offset={[0, -34]}>
                <span className="text-xs font-medium">{s.name}</span>
              </Tooltip>
            </Marker>
          ))}

          {mapped.map((w) => {
            const cfg = STATUS_CONFIG[w.status];
            return (
              <CircleMarker
                key={w.userId}
                center={[w.checkInLat!, w.checkInLng!]}
                radius={14}
                pathOptions={{
                  color: cfg.color,
                  fillColor: cfg.fill,
                  fillOpacity: 0.85,
                  weight: 2,
                }}
              >
                <Tooltip permanent={false} direction="top" offset={[0, -14]}>
                  <div className="text-xs font-medium">
                    <p className="capitalize">{w.name}</p>
                    <p className="text-muted-foreground">{cfg.label}</p>
                    {w.checkInTime && (
                      <div>
                        <p>In: {new Date(w.checkInTime).toLocaleTimeString('en-AU', { hour: '2-digit', minute: '2-digit' })}</p>
                        {w.checkOutTime ? (
                          <p>Out: {new Date(w.checkOutTime).toLocaleTimeString('en-AU', { hour: '2-digit', minute: '2-digit' })}</p>
                        ) : (
                          <p>Out: Not yet</p>
                        )}
                        {w.totalDurationMinutes && (
                          <p>Total Time: {formatDuration(w.totalDurationMinutes)}</p>
                        )}
                      </div>
                    )}
                  </div>
                </Tooltip>
              </CircleMarker>
            );
          })}
        </MapContainer>
      </div>
    </div>
  );
}

// ─── Legend ───────────────────────────────────────────────────────────────────

function MapLegend({ hasRosterSites = false }: { hasRosterSites?: boolean }) {
  return (
    <div className="flex items-center gap-4 text-xs text-muted-foreground flex-wrap">
      {Object.entries(STATUS_CONFIG).map(([key, cfg]) => (
        <span key={key} className="flex items-center gap-1.5">
          <span
            className="inline-block size-3 rounded-full"
            style={{ backgroundColor: cfg.fill }}
          />
          {cfg.label}
        </span>
      ))}
      {hasRosterSites && (
        <span className="flex items-center gap-1.5">
          <span className="inline-block size-3 rounded-full border-2 border-dashed" style={{ borderColor: '#6366f1' }} />
          Roster geofence
        </span>
      )}
    </div>
  );
}

// ─── Main export: view toggle + map ──────────────────────────────────────────

/**
 * AttendanceMapView — drop-in replacement for the Team Today list.
 * Renders a toggle (Map / List) and conditionally shows the Leaflet map.
 *
 * Usage:
 *   const [viewMode, setViewMode] = useState<'list' | 'map'>('list')
 *   <AttendanceViewToggle mode={viewMode} onChange={setViewMode} />
 *   {viewMode === 'map'
 *     ? <AttendanceMapView workers={workers} />
 *     : <YourExistingList workers={workers} />}
 */

export function AttendanceViewToggle({
  mode,
  onChange,
}: {
  mode: 'list' | 'map';
  onChange: (m: 'list' | 'map') => void;
}) {
  return (
    <div className="flex items-center rounded-lg border overflow-hidden bg-background">
      <button
        onClick={() => onChange('list')}
        title="List view"
        className={[
          'px-2.5 py-1.5 transition-colors flex items-center gap-1.5 text-xs',
          mode === 'list'
            ? 'bg-primary text-primary-foreground'
            : 'text-muted-foreground hover:bg-muted',
        ].join(' ')}
      >
        <List className="size-3.5" /> List
      </button>
      <button
        onClick={() => onChange('map')}
        title="Map view"
        className={[
          'px-2.5 py-1.5 transition-colors flex items-center gap-1.5 text-xs',
          mode === 'map'
            ? 'bg-primary text-primary-foreground'
            : 'text-muted-foreground hover:bg-muted',
        ].join(' ')}
      >
        <LayoutGrid className="size-3.5" /> Map
      </button>
    </div>
  );
}

export function AttendanceMapView({ workers, rosterSites = [] }: { workers: AttendanceWorker[]; rosterSites?: RosterSite[] }) {
  return (
    <div className="space-y-3">
      <AttendanceLeafletMap workers={workers} rosterSites={rosterSites} />
      <MapLegend hasRosterSites={rosterSites.length > 0} />
    </div>
  );
}
