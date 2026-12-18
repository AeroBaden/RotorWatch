import type { AlertSettings, CategoryFilter, Heli } from '../types';

export const DEFAULT_ALERT_SETTINGS: AlertSettings = {
  enabled: false,
  radiusKm: 15,
  category: 'all',
  watchlist: [],
  mode: 'audio',
  chime: 'sonar',
  customAudioName: null,
  nativeNotifications: false,
};

export const MIN_ALERT_RADIUS_KM = 5;
export const MAX_ALERT_RADIUS_KM = 50;
export const ALERT_COOLDOWN_MS = 120_000;

export function normalizeWatchEntry(entry: string): string {
  return entry.replace(/\s+/g, '').trim().toUpperCase();
}

export function parseWatchlistInput(input: string): string[] {
  return input
    .split(/[\s,;]+/)
    .map(normalizeWatchEntry)
    .filter(Boolean);
}

export function normalizeWatchlist(entries: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const entry of entries) {
    const normalized = normalizeWatchEntry(entry);
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    out.push(normalized);
  }
  return out;
}

/**
 * Plain entries match exactly (CHX43). Entries with "*" or "..." match as a
 * prefix/pattern (D-HX... or D-HX*). Matching is against callsign and registration.
 */
export function watchEntryMatches(entry: string, heli: Pick<Heli, 'callsign' | 'registration'>): boolean {
  const normalized = normalizeWatchEntry(entry).replace(/\.\.\./g, '*');
  if (!normalized) return false;

  const callsign = normalizeWatchEntry(heli.callsign);
  const registration = normalizeWatchEntry(heli.registration);

  if (!normalized.includes('*')) {
    return callsign === normalized || registration === normalized;
  }

  const escaped = normalized
    .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
    .replace(/\*/g, '.*');
  const pattern = new RegExp(`^${escaped}$`);
  return pattern.test(callsign) || pattern.test(registration);
}

export function matchesCategoryFilter(heli: Heli, filter: CategoryFilter): boolean {
  return filter === 'all' || heli.category === filter;
}

/**
 * A helicopter matches when it is inside the radius and either matches the
 * selected category or matches a watchlist entry. Watchlist entries override
 * the category filter so a specific aircraft is never missed.
 */
export function matchesAlertFilter(heli: Heli, settings: AlertSettings): boolean {
  if (matchesCategoryFilter(heli, settings.category)) return true;
  return settings.watchlist.some((entry) => watchEntryMatches(entry, heli));
}

export function alertFilterKey(settings: AlertSettings): string {
  return `${settings.radiusKm}|${settings.category}|${settings.watchlist.join(',')}`;
}

export function filterAlertMatches(helicopters: Heli[], settings: AlertSettings): Heli[] {
  return helicopters.filter(
    (heli) =>
      !heli.lost &&
      heli.distanceKm !== undefined &&
      heli.distanceKm <= settings.radiusKm &&
      matchesAlertFilter(heli, settings),
  );
}

export function alertSummary(heli: Heli): string {
  const distance = heli.distanceKm !== undefined ? `${heli.distanceKm.toFixed(1)} km` : 'in range';
  const altitude = heli.altitudeFt !== null ? `${Math.round(heli.altitudeFt).toLocaleString('en-US')} ft` : 'altitude n/a';
  return `${heli.callsign} · ${distance} · ${altitude}`;
}
