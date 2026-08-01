/**
 * Roster geofence helpers.
 *
 * A roster's geofence centre can live in one of two places depending on when it
 * was saved:
 *   1. `locationGeo` (the `location_json` column) — the correct, structured home.
 *   2. `location` (a text column) — legacy rows where the geo JSON was stringified
 *      into the human-readable location field.
 *
 * `extractRosterGeo` reads both so old and new rosters both resolve a centre.
 */

export interface RosterGeo {
  lat: number;
  lng: number;
  radiusMeters: number;
}

interface RosterGeoSource {
  locationType?: string | null;
  locationGeo?: Record<string, unknown> | null;
  location?: string | null;
}

export function extractRosterGeo(r: RosterGeoSource): RosterGeo | null {
  if (r.locationType !== 'geo') return null;

  // Preferred: structured location_json.
  const g = r.locationGeo as { lat?: unknown; lng?: unknown; radiusMeters?: unknown } | null | undefined;
  if (g && g.lat != null && g.lng != null) {
    return { lat: Number(g.lat), lng: Number(g.lng), radiusMeters: Number(g.radiusMeters ?? 200) };
  }

  // Legacy fallback: geo JSON stringified into the location text column.
  if (r.location) {
    try {
      const p = JSON.parse(r.location) as { lat?: unknown; lng?: unknown; radiusMeters?: unknown };
      if (p && p.lat != null && p.lng != null) {
        return { lat: Number(p.lat), lng: Number(p.lng), radiusMeters: Number(p.radiusMeters ?? 200) };
      }
    } catch {
      /* not JSON — a plain text address */
    }
  }

  return null;
}
