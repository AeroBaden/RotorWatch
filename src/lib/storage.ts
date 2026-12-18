import { Capacitor } from '@capacitor/core';
import type { AlertSettings, CategoryFilter, ChimeId, LogEntry, MapMode } from '../types';
import {
  DEFAULT_ALERT_SETTINGS,
  MAX_ALERT_RADIUS_KM,
  MIN_ALERT_RADIUS_KM,
  normalizeWatchlist,
} from './alerts';

const SETTINGS_KEY = 'rotorwatch.settings.v1';
const MAP_MODE_KEY = 'rotorwatch.mapMode.v1';
const LOGBOOK_KEY = 'rotorwatch.logbook.v1';

const CATEGORY_VALUES: CategoryFilter[] = ['all', 'rescue', 'police', 'military', 'civil'];
const CHIME_VALUES: ChimeId[] = ['sonar', 'cockpit', 'siren', 'custom', 'system'];

function readJson(key: string): unknown {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage can be unavailable in private mode; the app still works in memory.
  }
}

export function loadAlertSettings(): AlertSettings {
  const stored = readJson(SETTINGS_KEY);
  if (!stored || typeof stored !== 'object') {
    return {
      ...DEFAULT_ALERT_SETTINGS,
      nativeNotifications: Capacitor.isNativePlatform(),
    };
  }

  const value = stored as Partial<AlertSettings>;
  const radius = Number(value.radiusKm);
  const category = CATEGORY_VALUES.includes(value.category as CategoryFilter)
    ? (value.category as CategoryFilter)
    : DEFAULT_ALERT_SETTINGS.category;
  const chime = CHIME_VALUES.includes(value.chime as ChimeId)
    ? (value.chime as ChimeId)
    : DEFAULT_ALERT_SETTINGS.chime;

  return {
    enabled: Boolean(value.enabled),
    radiusKm: Number.isFinite(radius)
      ? Math.min(MAX_ALERT_RADIUS_KM, Math.max(MIN_ALERT_RADIUS_KM, Math.round(radius)))
      : DEFAULT_ALERT_SETTINGS.radiusKm,
    category,
    watchlist: Array.isArray(value.watchlist)
      ? normalizeWatchlist(value.watchlist.filter((item): item is string => typeof item === 'string'))
      : [],
    mode: value.mode === 'silent' ? 'silent' : 'audio',
    chime,
    customAudioName: typeof value.customAudioName === 'string' ? value.customAudioName : null,
    nativeNotifications:
      typeof value.nativeNotifications === 'boolean'
        ? value.nativeNotifications
        : Capacitor.isNativePlatform(),
  };
}

export function saveAlertSettings(settings: AlertSettings): void {
  writeJson(SETTINGS_KEY, settings);
}

export function loadMapMode(): MapMode {
  try {
    const stored = localStorage.getItem(MAP_MODE_KEY);
    if (stored === 'dark' || stored === 'radar') return 'dark';
    return 'satellite';
  } catch {
    return 'satellite';
  }
}

export function saveMapMode(mode: MapMode): void {
  try {
    localStorage.setItem(MAP_MODE_KEY, mode);
  } catch {
    // Ignore storage failures.
  }
}

function isLogEntry(value: unknown): value is LogEntry {
  if (!value || typeof value !== 'object') return false;
  const entry = value as Partial<LogEntry>;
  return (
    typeof entry.id === 'string' &&
    typeof entry.timestamp === 'number' &&
    Number.isFinite(entry.timestamp) &&
    typeof entry.callsign === 'string' &&
    typeof entry.category === 'string'
  );
}

export function loadLogbook(): LogEntry[] {
  const stored = readJson(LOGBOOK_KEY);
  if (!Array.isArray(stored)) return [];
  return stored.filter(isLogEntry).sort((a, b) => b.timestamp - a.timestamp).slice(0, 500);
}

export function saveLogbook(entries: LogEntry[]): void {
  writeJson(LOGBOOK_KEY, entries.slice(0, 500));
}
