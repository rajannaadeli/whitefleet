/** Earth radius in meters (WGS84 mean). */
const R = 6371000;

export function haversineDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export type ParsedRosterGeofence = {
  centerLat: number;
  centerLng: number;
  radiusMeters: number;
};

/** Matches `location_json` shape used by roster templates / operations clock-in map. */
export function parseRosterLocationJson(raw: unknown): ParsedRosterGeofence | null {
  let j: unknown = raw;
  if (typeof j === 'string') {
    try {
      j = JSON.parse(j) as unknown;
    } catch {
      return null;
    }
  }
  if (!j || typeof j !== 'object') return null;
  const o = j as Record<string, unknown>;
  const lat = o.lat;
  const lng = o.lng;
  if (typeof lat !== 'number' || typeof lng !== 'number' || Number.isNaN(lat) || Number.isNaN(lng)) {
    return null;
  }
  const r = o.radiusMeters ?? o.radius;
  const radiusMeters = typeof r === 'number' && r > 0 && !Number.isNaN(r) ? r : 100;
  return { centerLat: lat, centerLng: lng, radiusMeters };
}

export function utcDayRange(d = new Date()): { start: Date; end: Date } {
  const start = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 0, 0, 0, 0));
  const end = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 23, 59, 59, 999));
  return { start, end };
}
