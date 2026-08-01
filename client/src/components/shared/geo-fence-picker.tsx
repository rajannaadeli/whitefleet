import { useCallback, useEffect, useRef, useState } from 'react';
import { MapContainer, TileLayer, Marker, Circle, useMapEvents, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Navigation, AlertCircle } from 'lucide-react';

// ── Fix Leaflet's broken default icon paths in Vite ──────────────────────────
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png';
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';

delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconUrl: markerIcon,
  iconRetinaUrl: markerIcon2x,
  shadowUrl: markerShadow,
});

// ─── Types ────────────────────────────────────────────────────────────────────

interface GeoFencePickerProps {
  lat: number | null;
  lng: number | null;
  radiusMeters: number;
  onChange: (v: { lat: number; lng: number; radiusMeters: number }) => void;
  className?: string;
}

// ─── Map click handler ────────────────────────────────────────────────────────

function ClickHandler({ onMapClick }: { onMapClick: (lat: number, lng: number) => void }) {
  useMapEvents({
    click(e) {
      onMapClick(e.latlng.lat, e.latlng.lng);
    },
  });
  return null;
}

// ─── Recenter + size-fix handler ──────────────────────────────────────────────

/**
 * Keeps the map centred on the current pin and fixes Leaflet's broken sizing
 * when the map is mounted inside an animating sheet/modal (otherwise it renders
 * grey / off-centre because it measured a 0px container before layout settled).
 */
function MapController({ lat, lng }: { lat: number | null; lng: number | null }) {
  const map = useMap();

  // Recompute size after the container becomes visible (sheet slide-in).
  useEffect(() => {
    const timers = [setTimeout(() => map.invalidateSize(), 120), setTimeout(() => map.invalidateSize(), 400)];
    return () => timers.forEach(clearTimeout);
  }, [map]);

  // Pan to the pin whenever it changes (manual pick, edit-load, or "use my location").
  useEffect(() => {
    if (lat != null && lng != null) {
      map.setView([lat, lng], map.getZoom() ?? 15, { animate: true });
    }
  }, [lat, lng, map]);

  return null;
}

// ─── GeoFencePicker ───────────────────────────────────────────────────────────

/**
 * GeoFencePicker — click-on-map location picker with radius overlay.
 *
 * Uses react-leaflet + OpenStreetMap tiles (no API key needed).
 * Click the map to set a pin; slider controls the geofence radius (50m–2km).
 */
export function GeoFencePicker({
  lat,
  lng,
  radiusMeters,
  onChange,
  className,
}: GeoFencePickerProps) {
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);
  const watchIdRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);

  const centerLat = lat ?? -33.8688; // Sydney fallback
  const centerLng = lng ?? 151.2093;

  const handleMapClick = useCallback(
    (newLat: number, newLng: number) => {
      onChange({ lat: newLat, lng: newLng, radiusMeters });
    },
    [radiusMeters, onChange],
  );

  const stopWatch = useCallback(() => {
    if (watchIdRef.current != null) { navigator.geolocation.clearWatch(watchIdRef.current); watchIdRef.current = null; }
    if (timerRef.current != null) { window.clearTimeout(timerRef.current); timerRef.current = null; }
  }, []);

  // Clean up any in-flight geolocation watch on unmount.
  useEffect(() => stopWatch, [stopWatch]);

  const handleDetectLocation = () => {
    if (!navigator.geolocation) {
      setGeoError('Geolocation is not supported by this browser.');
      return;
    }
    setLocating(true);
    setGeoError(null);
    stopWatch();

    let settled = false;

    // watchPosition (not getCurrentPosition): on macOS the one-shot call routinely
    // fails immediately with kCLErrorLocationUnknown because CoreLocation hasn't warmed
    // up. A watch keeps the subsystem active and delivers a fix once it settles, while
    // we ignore the transient errors and only give up on permission-denied or timeout.
    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        if (settled) return;
        settled = true;
        stopWatch();
        onChange({ lat: pos.coords.latitude, lng: pos.coords.longitude, radiusMeters });
        setLocating(false);
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          settled = true;
          stopWatch();
          setGeoError('Location permission denied. Allow location access for this site, or click the map to set the centre manually.');
          setLocating(false);
        }
        // POSITION_UNAVAILABLE / kCLErrorLocationUnknown is transient — keep waiting.
      },
      { enableHighAccuracy: false, timeout: 27000, maximumAge: 60000 },
    );

    // Overall ceiling so the button doesn't spin forever if no fix ever arrives.
    timerRef.current = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      stopWatch();
      setGeoError("Couldn't get a location fix. Check that macOS Location Services are enabled for your browser, then retry — or click the map to set the centre manually.");
      setLocating(false);
    }, 18000);
  };

  return (
    <div className={['space-y-3', className ?? ''].join(' ')}>
      {/* Map */}
      <div className="overflow-hidden rounded-xl border" style={{ height: 320 }}>
        <MapContainer
          center={[centerLat, centerLng]}
          zoom={15}
          style={{ height: '100%', width: '100%' }}
        >
          <TileLayer
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            attribution='&copy; <a href="https://openstreetmap.org">OpenStreetMap</a>'
          />
          <MapController lat={lat} lng={lng} />
          <ClickHandler onMapClick={handleMapClick} />
          {lat != null && lng != null && (
            <>
              <Marker position={[lat, lng]} />
              <Circle
                center={[lat, lng]}
                radius={radiusMeters}
                pathOptions={{
                  color: '#6366f1',
                  fillColor: '#6366f1',
                  fillOpacity: 0.12,
                  dashArray: '6 4',
                  weight: 2,
                }}
              />
            </>
          )}
        </MapContainer>
      </div>

      {/* Controls */}
      <div className="flex items-center gap-3 flex-wrap">
        <button
          type="button"
          onClick={handleDetectLocation}
          disabled={locating}
          className="flex items-center gap-1.5 text-xs text-primary border border-primary/30 rounded-lg px-3 py-1.5 hover:bg-primary/5 disabled:opacity-50 transition-colors"
        >
          <Navigation className={['size-3.5', locating ? 'animate-spin' : ''].join(' ')} />
          {locating ? 'Detecting…' : 'Use My Location'}
        </button>
        {lat != null && lng != null && (
          <span className="text-xs text-muted-foreground font-mono">
            {lat.toFixed(5)}, {lng.toFixed(5)}
          </span>
        )}
        {geoError && (
          <span className="flex items-center gap-1 text-xs text-destructive">
            <AlertCircle className="size-3" />
            {geoError}
          </span>
        )}
        {lat == null && (
          <span className="text-xs text-muted-foreground italic">
            Click the map to set the geofence centre
          </span>
        )}
      </div>

      {/* Radius slider */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs">
          <span className="text-muted-foreground">Geofence Radius</span>
          <span className="font-medium tabular-nums">
            {radiusMeters >= 1000
              ? `${(radiusMeters / 1000).toFixed(1)} km`
              : `${radiusMeters} m`}
          </span>
        </div>
        <input
          type="range"
          min={50}
          max={2000}
          step={25}
          value={radiusMeters}
          onChange={(e) =>
            onChange({
              lat: lat ?? centerLat,
              lng: lng ?? centerLng,
              radiusMeters: Number(e.target.value),
            })
          }
          className="w-full accent-primary"
        />
        <div className="flex justify-between text-[10px] text-muted-foreground">
          <span>50 m</span>
          <span>2 km</span>
        </div>
      </div>
    </div>
  );
}
