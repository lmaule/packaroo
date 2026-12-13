import type { NewPlace } from "./trips";

interface PhotonFeature {
  geometry?: { coordinates?: [number, number] };
  properties?: {
    osm_type?: string; osm_id?: number; name?: string; street?: string; housenumber?: string;
    city?: string; state?: string; country?: string; osm_value?: string;
  };
}

/** Converts a Photon (OpenStreetMap) GeoJSON response into places, skipping malformed features. */
export function parsePhoton(json: unknown): NewPlace[] {
  const features = (json as { features?: PhotonFeature[] } | null)?.features;
  if (!Array.isArray(features)) return [];
  const out: NewPlace[] = [];
  for (const f of features) {
    const c = f.geometry?.coordinates;
    const p = f.properties;
    if (!c || !p?.name || typeof c[0] !== "number" || typeof c[1] !== "number") continue;
    const address = [p.street && `${p.street}${p.housenumber ? ` ${p.housenumber}` : ""}`, p.city, p.state, p.country]
      .filter(Boolean)
      .join(", ");
    out.push({
      providerId: p.osm_type && p.osm_id ? `osm:${p.osm_type}${p.osm_id}` : null,
      name: p.name,
      lon: c[0],
      lat: c[1],
      category: p.osm_value ?? null,
      address: address || null,
    });
  }
  return out;
}

export async function searchPlaces(query: string, signal?: AbortSignal, near?: { lat: number; lon: number }): Promise<NewPlace[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const res = await fetch(`https://photon.komoot.io/api/?limit=6&q=${encodeURIComponent(q)}${near ? `&lat=${near.lat}&lon=${near.lon}` : ""}`, { signal });
  if (!res.ok) throw new Error(`Place search failed (${res.status}).`);
  return parsePhoton(await res.json());
}

/** Great-circle distance in kilometres. */
export function distanceKm(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const rad = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lon - a.lon) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}
