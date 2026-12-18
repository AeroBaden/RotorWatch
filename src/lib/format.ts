const FEET_TO_METERS = 0.3048;
const KT_TO_KMH = 1.852;

export function formatNumber(value: number, digits = 0): string {
  return value.toLocaleString('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function formatAltitude(ft: number | null): { ft: string; m: string } {
  if (ft === null) return { ft: '—', m: '—' };
  return {
    ft: `${formatNumber(Math.round(ft))} ft`,
    m: `${formatNumber(Math.round(ft * FEET_TO_METERS))} m`,
  };
}

export function formatVerticalSpeed(fpm: number | null): string {
  if (fpm === null) return '—';
  const rounded = Math.round(fpm);
  const sign = rounded > 0 ? '+' : '';
  return `${sign}${formatNumber(rounded)} ft/min`;
}

export function formatSpeed(kt: number | null): { kmh: string; kt: string } {
  if (kt === null) return { kmh: '—', kt: '—' };
  return {
    kmh: `${formatNumber(Math.round(kt * KT_TO_KMH))} km/h`,
    kt: `${formatNumber(Math.round(kt))} kt`,
  };
}

export function formatHeading(deg: number | null): string {
  if (deg === null) return '—';
  return `${String(Math.round(((deg % 360) + 360) % 360)).padStart(3, '0')}°`;
}

export function formatBearing(deg: number | null | undefined): string {
  if (deg === undefined || deg === null) return '—';
  return `${String(Math.round(((deg % 360) + 360) % 360)).padStart(3, '0')}°`;
}

export function formatDistance(km: number | null | undefined): string {
  if (km === undefined || km === null) return '—';
  if (km < 0.1) return '< 0.1 km';
  if (km < 10) return `${km.toFixed(1)} km`;
  return `${formatNumber(Math.round(km))} km`;
}

export function formatRelativeTime(timestamp: number | null, now: number): string {
  if (timestamp === null) return 'waiting';
  const seconds = Math.max(0, Math.floor((now - timestamp) / 1000));
  if (seconds < 2) return 'just now';
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  return `${hours}h ago`;
}

export function formatClock(timestamp: number): string {
  const date = new Date(timestamp);
  const day = String(date.getDate()).padStart(2, '0');
  const month = date.toLocaleString('en-US', { month: 'short' });
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${day} ${month} · ${hours}:${minutes}`;
}

export function formatTime(timestamp: number): string {
  const date = new Date(timestamp);
  return [date.getHours(), date.getMinutes(), date.getSeconds()]
    .map((part) => String(part).padStart(2, '0'))
    .join(':');
}

export function formatDateGroup(timestamp: number, now = Date.now()): string {
  const date = new Date(timestamp);
  const today = new Date(now);
  const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  const startOfDate = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const dayDiff = Math.round((startOfToday - startOfDate) / 86_400_000);
  if (dayDiff === 0) return 'Today';
  if (dayDiff === 1) return 'Yesterday';
  return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function formatDurationShort(seconds: number): string {
  if (seconds < 60) return `${Math.max(1, Math.round(seconds))}s`;
  if (seconds < 3600) return `${Math.round(seconds / 60)} min`;
  return `${(seconds / 3600).toFixed(1)} h`;
}

export function formatSigned(value: number, digits = 0): string {
  const rounded = Number(value.toFixed(digits));
  return `${rounded > 0 ? '+' : ''}${rounded}`;
}
