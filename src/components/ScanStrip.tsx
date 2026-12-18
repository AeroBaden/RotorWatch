import type { FeedSource, FeedStatus, LatLng, LocationMode } from '../types';
import { formatCoords } from '../lib/geo';
import { formatRelativeTime } from '../lib/format';
import { RefreshIcon, WarningIcon } from './Icons';

interface ScanStripProps {
  locationLabel: string;
  locationMode: LocationMode;
  center: LatLng;
  lastUpdate: number | null;
  now: number;
  source: FeedSource | null;
  fallbackReason: string | null;
  status: FeedStatus;
  error: string | null;
  geoError: string | null;
  onRetry: () => void;
}

export function ScanStrip({
  locationLabel,
  locationMode,
  center,
  lastUpdate,
  now,
  source,
  fallbackReason,
  status,
  error,
  geoError,
  onRetry,
}: ScanStripProps) {
  const modeTitle =
    locationMode === 'gps'
      ? 'GPS position'
      : locationMode === 'manual'
        ? 'Manual map position'
        : 'Gaggenau fallback';

  return (
    <div className="location-cluster">
      <div className="location-pill" title={modeTitle}>
        <span className={`loc-dot ${locationMode}`} aria-hidden="true" />
        <span className="loc-name">{locationLabel}</span>
        <span className="loc-coords">{formatCoords(center)}</span>
      </div>

      <div className="feed-line">
        {status === 'error' ? (
          <button type="button" className="retry-link" onClick={onRetry} title={error ?? 'Feed offline'}>
            <RefreshIcon size={12} /> Retry
          </button>
        ) : lastUpdate === null ? (
          <span>Connecting…</span>
        ) : (
          <span>Updated {formatRelativeTime(lastUpdate, now)}</span>
        )}
        {source && (
          <span
            className="feed-source"
            title={fallbackReason ?? 'Primary feed: api.adsb.lol'}
          >
            {source}
          </span>
        )}
      </div>

      {geoError && locationMode === 'fallback' && (
        <div className="loc-note" role="status">
          <WarningIcon size={12} /> {geoError}
        </div>
      )}
    </div>
  );
}
