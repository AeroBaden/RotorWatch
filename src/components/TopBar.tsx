import type { FeedStatus } from '../types';
import { BellIcon, BookIcon, RotorMark, SearchIcon } from './Icons';

interface TopBarProps {
  status: FeedStatus;
  heliCount: number;
  alertsActive: boolean;
  logCount: number;
  onSearch: () => void;
  onAlerts: () => void;
  onLogbook: () => void;
}

export function TopBar({
  status,
  heliCount,
  alertsActive,
  logCount,
  onSearch,
  onAlerts,
  onLogbook,
}: TopBarProps) {
  const statusTitle =
    status === 'error'
      ? 'Feed offline — retrying'
      : status === 'live'
        ? 'Live ADS-B feed'
        : 'Syncing ADS-B feed';

  return (
    <header className="topbar">
      <div className="brand-pill" title={statusTitle}>
        <RotorMark size={26} className="brand-mark" />
        <span className="brand-name">RotorWatch</span>
        <span className={`live-dot ${status}`} aria-hidden="true" />
        <span className="brand-count" aria-label={`${heliCount} helicopters`}>
          {heliCount}
        </span>
      </div>

      <div className="top-actions">
        <button type="button" className="round-btn" onClick={onSearch} aria-label="Search location">
          <SearchIcon size={19} />
        </button>
        <button
          type="button"
          className={`round-btn ${alertsActive ? 'is-active' : ''}`}
          onClick={onAlerts}
          aria-label="Open alert settings"
        >
          <BellIcon size={19} />
          {alertsActive && <span className="dot-indicator" aria-hidden="true" />}
        </button>
        <button
          type="button"
          className="round-btn"
          onClick={onLogbook}
          aria-label="Open spotter logbook"
        >
          <BookIcon size={19} />
          {logCount > 0 && (
            <span className="count-badge" aria-hidden="true">
              {logCount > 99 ? '99+' : logCount}
            </span>
          )}
        </button>
      </div>
    </header>
  );
}
