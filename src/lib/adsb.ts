import { Capacitor, CapacitorHttp } from '@capacitor/core';
import type {
  FeedResult,
  FeedSource,
  Heli,
  HeliCategory,
  LatLng,
  RawAircraft,
} from '../types';
import { computeLandingCone, distanceKm, isValidLatLng, normalizeBearing } from './geo';

export const FALLBACK_CENTER: LatLng = { lat: 48.804, lng: 8.319 };
export const FALLBACK_LABEL = 'Gaggenau, DE';
export const POLL_INTERVAL_MS = 5000;
export const FEED_RADIUS_NM = 100;
export const LOST_RETENTION_MS = 120_000;

const USER_AGENT = 'RotorWatch/1.0 (Android helicopter spotter)';
const ADSB_LOL_BASE = 'https://api.adsb.lol';
const ADSB_FI_BASE = 'https://opendata.adsb.fi';

/** ICAO type designators that identify a helicopter even when category is missing. */
export const HELI_TYPE_CODES = new Set([
  'H135',
  'H145',
  'EC35',
  'EC45',
  'EC55',
  'EC75',
  'BK17',
  'B06',
  'B407',
  'B412',
  'B429',
  'R22',
  'R44',
  'R66',
  'A109',
  'A139',
  'A169',
  'S76',
  'S92',
  'NH90',
  'UH1',
  'CH47',
  'CH53',
  'MI8',
]);

export const RESCUE_PREFIXES = ['CHX', 'DRF', 'ADAC', 'CHR'];
export const POLICE_PREFIXES = ['PBW', 'POL', 'BPO'];
export const MILITARY_PREFIXES = ['SAR', 'GAM'];
export const DETECTION_CALLSIGN_PREFIXES = [
  'CHX',
  'CHR',
  'DRF',
  'ADAC',
  'PBW',
  'POL',
  'BPO',
  'HELI',
  'SAR',
  'GAM',
];

export function normalizeCallsign(value: string | undefined | null): string {
  return (value ?? '').replace(/\s+/g, '').trim().toUpperCase();
}

export function normalizeRegistration(value: string | undefined | null): string {
  return (value ?? '').trim().toUpperCase();
}

export function normalizeType(value: string | undefined | null): string {
  return (value ?? '').trim().toUpperCase();
}

function finiteNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function parseAltitude(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim().toLowerCase() === 'ground') return 0;
  return null;
}

export function isRotorcraft(raw: RawAircraft): boolean {
  const category = (raw.category ?? '').trim().toUpperCase();
  const type = normalizeType(raw.t);
  const callsign = normalizeCallsign(raw.flight);
  return (
    category === 'A7' ||
    HELI_TYPE_CODES.has(type) ||
    DETECTION_CALLSIGN_PREFIXES.some((prefix) => callsign.startsWith(prefix))
  );
}

/**
 * Category precedence: Rescue/HEMS > Police/Federal > Military/SAR > Civil/Private.
 * Callsign prefixes win over type codes so a CHX-crewed NH90 is still Rescue.
 */
export function categorizeHeli(callsign: string, type: string): HeliCategory {
  const cs = normalizeCallsign(callsign);
  const t = normalizeType(type);

  if (RESCUE_PREFIXES.some((prefix) => cs.startsWith(prefix))) return 'rescue';
  if (POLICE_PREFIXES.some((prefix) => cs.startsWith(prefix))) return 'police';
  if (MILITARY_PREFIXES.some((prefix) => cs.startsWith(prefix)) || t === 'NH90' || t === 'CH53') {
    return 'military';
  }
  return 'civil';
}

function descendingCone(heli: Pick<Heli, 'lat' | 'lon' | 'altitudeFt' | 'verticalRateFpm' | 'track'>) {
  if (
    heli.verticalRateFpm !== null &&
    heli.verticalRateFpm < -250 &&
    heli.altitudeFt !== null &&
    heli.altitudeFt < 2500 &&
    heli.track !== null
  ) {
    return computeLandingCone({ lat: heli.lat, lng: heli.lon }, heli.track, 'descending');
  }
  return null;
}

export function buildHeli(
  raw: RawAircraft,
  source: FeedSource,
  now: number,
  previous?: Heli,
): Heli | null {
  const hex = (raw.hex ?? '').trim().toLowerCase();
  const lat = finiteNumber(raw.lat);
  const lon = finiteNumber(raw.lon);
  if (!hex || lat === null || lon === null || !isValidLatLng({ lat, lng: lon })) return null;

  const registration = normalizeRegistration(raw.r) || '—';
  const type = normalizeType(raw.t) || '—';
  const callsign = normalizeCallsign(raw.flight) || (registration !== '—' ? registration : hex.toUpperCase());
  const category = categorizeHeli(callsign, type);

  const altitudeFt = parseAltitude(raw.alt_baro) ?? finiteNumber(raw.alt_geom);
  const verticalRateFpm = finiteNumber(raw.baro_rate) ?? finiteNumber(raw.geom_rate);
  const groundSpeedKt = finiteNumber(raw.gs);
  const track = finiteNumber(raw.track) !== null ? normalizeBearing(raw.track as number) : (previous?.track ?? null);
  const seenPos = finiteNumber(raw.seen_pos) ?? finiteNumber(raw.seen);

  const trail: [number, number][] = previous ? [...previous.trail] : [];
  const lastPoint = trail[trail.length - 1];
  if (!lastPoint || distanceKm({ lat: lastPoint[0], lng: lastPoint[1] }, { lat, lng: lon }) > 0.025) {
    trail.push([lat, lon]);
    if (trail.length > 28) trail.shift();
  }

  const base: Heli = {
    id: hex,
    hex,
    callsign,
    registration,
    type,
    category,
    lat,
    lon,
    altitudeFt,
    verticalRateFpm,
    groundSpeedKt,
    track,
    seenPos,
    source,
    trail,
    firstSeen: previous?.firstSeen ?? now,
    lastSeen: now,
    lost: false,
    lostAt: null,
    landingCone: null,
  };

  return { ...base, landingCone: descendingCone(base) };
}

/** A helicopter that vanished from a successful feed is kept as a lost contact. */
export function markHeliLost(heli: Heli, now: number): Heli {
  const cone =
    heli.altitudeFt !== null && heli.altitudeFt < 3000 && heli.track !== null
      ? computeLandingCone({ lat: heli.lat, lng: heli.lon }, heli.track, 'signal-lost')
      : null;
  return { ...heli, lost: true, lostAt: now, landingCone: cone };
}

/**
 * Merge a successful feed into the previous state:
 * - update active helicopters and their breadcrumb trails
 * - mark missing contacts as lost (and build their signal-loss cone)
 * - drop lost contacts after the retention window
 */
export function mergeFeed(
  rawList: RawAircraft[],
  source: FeedSource,
  now: number,
  previous: Map<string, Heli>,
  retentionMs = LOST_RETENTION_MS,
): Map<string, Heli> {
  const next = new Map(previous);
  const seen = new Set<string>();

  for (const raw of rawList) {
    if (!isRotorcraft(raw)) continue;
    const hex = (raw.hex ?? '').trim().toLowerCase();
    if (!hex) continue;
    const heli = buildHeli(raw, source, now, previous.get(hex));
    if (!heli) continue;
    next.set(heli.id, heli);
    seen.add(heli.id);
  }

  for (const [id, heli] of next) {
    if (seen.has(id)) continue;
    if (!heli.lost) {
      next.set(id, markHeliLost(heli, now));
    } else if (heli.lostAt !== null && now - heli.lostAt > retentionMs) {
      next.delete(id);
    }
  }

  return next;
}

export function extractAircraft(data: unknown, source: FeedSource): RawAircraft[] {
  if (data && typeof data === 'object') {
    const record = data as { ac?: unknown; aircraft?: unknown };
    if (source === 'adsb.lol' && Array.isArray(record.ac)) return record.ac as RawAircraft[];
    if (source === 'adsb.fi' && Array.isArray(record.aircraft)) return record.aircraft as RawAircraft[];
    if (Array.isArray(record.ac)) return record.ac as RawAircraft[];
    if (Array.isArray(record.aircraft)) return record.aircraft as RawAircraft[];
  }
  throw new Error('Unexpected feed format');
}

class RateLimitError extends Error {
  retryAfterSec: number;

  constructor(retryAfterSec: number) {
    super('HTTP 429 rate limit');
    this.name = 'RateLimitError';
    this.retryAfterSec = retryAfterSec;
  }
}

interface JsonResponse {
  status: number;
  data: unknown;
  headers: Record<string, string>;
}

function parseRetryAfter(headers: Record<string, string>, fallbackSec = 900): number {
  const raw = headers['retry-after'] ?? headers['Retry-After'];
  if (!raw) return fallbackSec;
  const seconds = Number(raw);
  if (Number.isFinite(seconds)) return Math.max(1, seconds);
  const date = Date.parse(raw);
  if (Number.isFinite(date)) return Math.max(1, Math.ceil((date - Date.now()) / 1000));
  return fallbackSec;
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}

async function fetchJson(url: string, signal?: AbortSignal): Promise<JsonResponse> {
  if (Capacitor.isNativePlatform()) {
    const response = await CapacitorHttp.get({
      url,
      headers: {
        Accept: 'application/json',
        'User-Agent': USER_AGENT,
      },
      connectTimeout: 10_000,
      readTimeout: 12_000,
    });
    return {
      status: response.status,
      data: response.data,
      headers: (response.headers ?? {}) as Record<string, string>,
    };
  }

  const response = await fetch(url, {
    signal,
    cache: 'no-store',
    headers: { Accept: 'application/json' },
  });
  const text = await response.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }
  const headers: Record<string, string> = {};
  response.headers.forEach((value, key) => {
    headers[key.toLowerCase()] = value;
  });
  return { status: response.status, data, headers };
}

function feedUrls(source: FeedSource, center: LatLng): string[] {
  const path = `/v2/lat/${center.lat.toFixed(4)}/lon/${center.lng.toFixed(4)}/dist/${FEED_RADIUS_NM}`;
  if (source === 'adsb.lol') {
    const direct = `${ADSB_LOL_BASE}${path}`;
    const proxy = `/adsb-api${path}`;
    if (Capacitor.isNativePlatform()) return [direct];
    return import.meta.env.DEV ? [proxy] : [direct, proxy];
  }
  const direct = `${ADSB_FI_BASE}/api${path}`;
  const proxy = `/adsbfi-api/api${path}`;
  if (Capacitor.isNativePlatform()) return [direct];
  return import.meta.env.DEV ? [proxy] : [direct, proxy];
}

async function fetchSource(
  source: FeedSource,
  center: LatLng,
  signal?: AbortSignal,
): Promise<JsonResponse> {
  let lastError: unknown = new Error('No feed URL');
  for (const url of feedUrls(source, center)) {
    try {
      const response = await fetchJson(url, signal);
      if (response.status === 429) {
        throw new RateLimitError(parseRetryAfter(response.headers));
      }
      if (response.status < 200 || response.status >= 300) {
        throw new Error(`HTTP ${response.status}`);
      }
      return response;
    } catch (error) {
      if (error instanceof RateLimitError) throw error;
      if (signal?.aborted) throw error;
      lastError = error;
    }
  }
  throw lastError;
}

// adsb.lol's keyless quota is 500 requests/day per IP. A 5-second poll will reach
// that ceiling, so remember the 429 and use adsb.fi until the window resets.
let adsbLolCooldownUntil = 0;
let adsbLolCooldownLabel = '';

/**
 * Poll adsb.lol first. If its keyless quota is exhausted (or it is unreachable),
 * fall back to adsb.fi so the radar stays live. The returned source is shown in
 * the HUD, so the data origin is always visible.
 */
export async function fetchHelicopters(center: LatLng, signal?: AbortSignal): Promise<FeedResult> {
  const now = Date.now();
  let fallbackReason: string | null = null;

  if (now >= adsbLolCooldownUntil) {
    try {
      const response = await fetchSource('adsb.lol', center, signal);
      return {
        aircraft: extractAircraft(response.data, 'adsb.lol'),
        source: 'adsb.lol',
        fallbackReason: null,
        fetchedAt: Date.now(),
      };
    } catch (error) {
      if (signal?.aborted) throw error;
      if (error instanceof RateLimitError) {
        const waitSec = Math.max(60, error.retryAfterSec);
        adsbLolCooldownUntil = Date.now() + waitSec * 1000;
        adsbLolCooldownLabel = 'adsb.lol quota reached · adsb.fi fallback';
      } else {
        adsbLolCooldownUntil = Date.now() + 30_000;
        adsbLolCooldownLabel = `adsb.lol unavailable · adsb.fi fallback`;
      }
      fallbackReason = adsbLolCooldownLabel;
    }
  } else {
    fallbackReason = adsbLolCooldownLabel || 'adsb.lol cooldown · adsb.fi fallback';
  }

  try {
    const response = await fetchSource('adsb.fi', center, signal);
    return {
      aircraft: extractAircraft(response.data, 'adsb.fi'),
      source: 'adsb.fi',
      fallbackReason,
      fetchedAt: Date.now(),
    };
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new Error(
      fallbackReason
        ? `${fallbackReason}; adsb.fi failed (${errorMessage(error)})`
        : errorMessage(error),
    );
  }
}
