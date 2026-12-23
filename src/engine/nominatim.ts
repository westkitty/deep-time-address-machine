/**
 * OpenStreetMap Nominatim place geocoder with client-side rate limiting
 * (>= 1.1s between requests) and graceful offline error handling.
 */

export interface GeocodedPlace {
  name: string;
  shortName: string;
  region: string;
  lat: number;
  lon: number;
}

let lastRequestTime = 0;

export async function geocodePlace(query: string): Promise<GeocodedPlace> {
  const trimmed = query.trim();
  if (!trimmed) {
    throw new Error('Enter a city, town, or landmark name.');
  }

  const now = Date.now();
  const waitMs = Math.max(0, 1100 - (now - lastRequestTime));
  if (waitMs > 0) {
    await new Promise((resolve) => setTimeout(resolve, waitMs));
  }
  lastRequestTime = Date.now();

  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&addressdetails=1&q=${encodeURIComponent(trimmed)}`;
  let res: Response;
  try {
    res = await fetch(url, {
      headers: {
        Accept: 'application/json',
      },
    });
  } catch {
    throw new Error('Offline or network unavailable — tap one of the 5 offline presets above.');
  }

  if (!res.ok) {
    throw new Error(`Geocoding service returned HTTP ${res.status}.`);
  }

  const results = (await res.json()) as Array<{
    display_name?: string;
    name?: string;
    lat?: string;
    lon?: string;
    address?: { country?: string; state?: string };
  }>;

  if (!results || results.length === 0) {
    throw new Error(`No place found for "${trimmed}".`);
  }

  const hit = results[0];
  const lat = Number(hit.lat);
  const lon = Number(hit.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    throw new Error('Invalid coordinates returned by geocoder.');
  }

  const parts = (hit.display_name || trimmed).split(',').map((s) => s.trim());
  const shortName = hit.name || parts[0] || trimmed;
  const region = hit.address?.country || parts[parts.length - 1] || '';
  const name = parts.length >= 2 ? `${shortName}, ${parts[1]}` : shortName;

  return { name, shortName, region, lat, lon };
}
