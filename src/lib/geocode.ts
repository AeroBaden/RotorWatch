import { parseCoordinates } from './geo';

export interface PlaceResult {
  id: string;
  name: string;
  detail: string;
  lat: number;
  lng: number;
}

interface NominatimItem {
  place_id?: number;
  lat?: string;
  lon?: string;
  name?: string;
  display_name?: string;
}

interface PhotonFeature {
  properties?: {
    osm_id?: number;
    osm_type?: string;
    name?: string;
    city?: string;
    county?: string;
    state?: string;
    country?: string;
  };
  geometry?: { coordinates?: [number, number] };
}

function withTimeout(signal?: AbortSignal): AbortSignal {
  const timeout = AbortSignal.timeout(9000);
  if (!signal) return timeout;
  if (typeof AbortSignal.any === 'function') return AbortSignal.any([signal, timeout]);
  return signal;
}

async function searchNominatim(query: string, signal?: AbortSignal): Promise<PlaceResult[]> {
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&accept-language=en&q=${encodeURIComponent(query)}`;
  const response = await fetch(url, {
    signal: withTimeout(signal),
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) throw new Error(`Geocoder HTTP ${response.status}`);
  const data = (await response.json()) as NominatimItem[];
  if (!Array.isArray(data)) return [];
  return data
    .map((item, index): PlaceResult | null => {
      const lat = Number(item.lat);
      const lng = Number(item.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
      const display = item.display_name ?? '';
      const name = item.name || display.split(',')[0] || 'Result';
      return {
        id: `nominatim-${item.place_id ?? index}`,
        name,
        detail: display,
        lat,
        lng,
      };
    })
    .filter((item): item is PlaceResult => item !== null);
}

async function searchPhoton(query: string, signal?: AbortSignal): Promise<PlaceResult[]> {
  const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(query)}&limit=6&lang=en`;
  const response = await fetch(url, { signal: withTimeout(signal) });
  if (!response.ok) throw new Error(`Geocoder HTTP ${response.status}`);
  const data = (await response.json()) as { features?: PhotonFeature[] };
  if (!Array.isArray(data.features)) return [];
  return data.features
    .map((feature, index): PlaceResult | null => {
      const coords = feature.geometry?.coordinates;
      if (!coords || coords.length < 2) return null;
      const [lng, lat] = coords;
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
      const props = feature.properties ?? {};
      const name = props.name || props.city || props.county || 'Result';
      const detail = [props.city, props.county, props.state, props.country]
        .filter((part, i, arr) => Boolean(part) && arr.indexOf(part) === i && part !== name)
        .join(', ');
      return {
        id: `photon-${props.osm_type ?? 'x'}-${props.osm_id ?? index}`,
        name,
        detail: detail || name,
        lat,
        lng,
      };
    })
    .filter((item): item is PlaceResult => item !== null);
}

/** Search by place name, or jump straight to "lat, lon" coordinates. */
export async function searchPlaces(query: string, signal?: AbortSignal): Promise<PlaceResult[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const coords = parseCoordinates(trimmed);
  if (coords) {
    return [
      {
        id: 'coords',
        name: `${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)}`,
        detail: 'Go to coordinates',
        ...coords,
      },
    ];
  }

  try {
    const results = await searchNominatim(trimmed, signal);
    if (results.length > 0) return results;
  } catch (error) {
    if (signal?.aborted) throw error;
  }

  return searchPhoton(trimmed, signal);
}
