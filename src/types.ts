export type HeliCategory = 'rescue' | 'police' | 'military' | 'civil';
export type CategoryFilter = 'all' | HeliCategory;
export type ChimeId = 'sonar' | 'cockpit' | 'siren' | 'custom' | 'system';
export type AlertMode = 'silent' | 'audio';
export type MapMode = 'satellite' | 'dark';
export type LocationMode = 'fallback' | 'gps' | 'manual';
export type FeedSource = 'adsb.lol' | 'adsb.fi';
export type FeedStatus = 'connecting' | 'live' | 'syncing' | 'error';

export interface LatLng {
  lat: number;
  lng: number;
}

export interface RawAircraft {
  hex?: string;
  flight?: string;
  r?: string;
  t?: string;
  category?: string;
  lat?: number;
  lon?: number;
  alt_baro?: number | string;
  alt_geom?: number;
  baro_rate?: number;
  geom_rate?: number;
  gs?: number;
  track?: number;
  seen?: number;
  seen_pos?: number;
  dst?: number;
  dir?: number;
  squawk?: string;
  emergency?: string;
  desc?: string;
}

export interface LandingCone {
  reason: 'descending' | 'signal-lost';
  heading: number;
  origin: LatLng;
  polygon: [number, number][];
  centerline: [number, number][];
  labelPos: LatLng;
  endPos: LatLng;
}

export interface Heli {
  id: string;
  hex: string;
  callsign: string;
  registration: string;
  type: string;
  category: HeliCategory;
  lat: number;
  lon: number;
  altitudeFt: number | null;
  verticalRateFpm: number | null;
  groundSpeedKt: number | null;
  track: number | null;
  seenPos: number | null;
  source: FeedSource;
  trail: [number, number][];
  firstSeen: number;
  lastSeen: number;
  lost: boolean;
  lostAt: number | null;
  landingCone: LandingCone | null;
  distanceKm?: number;
  bearing?: number;
}

export interface AlertSettings {
  enabled: boolean;
  radiusKm: number;
  category: CategoryFilter;
  watchlist: string[];
  mode: AlertMode;
  chime: ChimeId;
  customAudioName: string | null;
  nativeNotifications: boolean;
}

export interface LogEntry {
  id: string;
  timestamp: number;
  hex: string;
  callsign: string;
  registration: string;
  type: string;
  category: HeliCategory;
  altitudeFt: number | null;
  verticalRateFpm: number | null;
  groundSpeedKt: number | null;
  distanceKm: number | null;
  bearing: number | null;
  lat: number;
  lon: number;
  source: FeedSource;
}

export interface FeedResult {
  aircraft: RawAircraft[];
  source: FeedSource;
  fallbackReason: string | null;
  fetchedAt: number;
}

export interface AlertToast {
  heli: Heli;
  at: number;
  message: string;
}
