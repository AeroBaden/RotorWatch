import type { CSSProperties } from 'react';
import type { Heli, LatLng } from '../types';
import { CATEGORY_META } from '../lib/categories';
import {
  formatAltitude,
  formatBearing,
  formatDistance,
  formatHeading,
  formatSpeed,
  formatVerticalSpeed,
} from '../lib/format';
import { getSunGlare } from '../lib/sun';
import {
  BookIcon,
  CheckIcon,
  CloseIcon,
  CrosshairIcon,
  SunIcon,
  WarningIcon,
} from './Icons';

interface SpotterHudProps {
  heli: Heli;
  userRef: LatLng;
  now: number;
  logged: boolean;
  onClose: () => void;
  onLogSpot: () => void;
  onCenter: () => void;
}

function compassPoint(deg: number | null | undefined): string {
  if (deg === undefined || deg === null) return '—';
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return dirs[Math.round((((deg % 360) + 360) % 360) / 45) % 8];
}

interface StatProps {
  label: string;
  value: string;
  sub: string;
  tone?: 'default' | 'descending' | 'climbing' | 'level';
}

function Stat({ label, value, sub, tone = 'default' }: StatProps) {
  return (
    <div className={`hud-stat tone-${tone}`}>
      <span className="hud-stat-label">{label}</span>
      <span className="hud-stat-value">{value}</span>
      <span className="hud-stat-sub">{sub}</span>
    </div>
  );
}

export function SpotterHud({
  heli,
  userRef,
  now,
  logged,
  onClose,
  onLogSpot,
  onCenter,
}: SpotterHudProps) {
  const meta = CATEGORY_META[heli.category];
  const style = { '--cat': meta.color } as CSSProperties;
  const altitude = formatAltitude(heli.altitudeFt);
  const speed = formatSpeed(heli.groundSpeedKt);
  const sunGlare = getSunGlare(heli, userRef, new Date(now));

  const verticalTone =
    heli.verticalRateFpm !== null && heli.verticalRateFpm < -250
      ? 'descending'
      : heli.verticalRateFpm !== null && heli.verticalRateFpm > 250
        ? 'climbing'
        : 'level';
  const verticalSub =
    heli.verticalRateFpm === null
      ? 'No data'
      : verticalTone === 'descending'
        ? 'Descending'
        : verticalTone === 'climbing'
          ? 'Climbing'
          : 'Level';
  const sunLine =
    sunGlare.sunElevation > -0.833
      ? `Sun ${formatBearing(sunGlare.sunAzimuth)} · ${Math.round(sunGlare.sunElevation)}° elevation`
      : 'Sun below horizon';

  return (
    <section
      className={`spotter-hud ${heli.lost ? 'is-lost' : ''}`}
      style={style}
      aria-label={`Spotter details for ${heli.callsign}`}
    >
      <header className="hud-head">
        <div className="hud-title">
          <div className="hud-eyebrow">
            <span className="hud-dot" aria-hidden="true" />
            {meta.label}
            {heli.lost && <span className="hud-lost">Signal lost</span>}
          </div>
          <h2>{heli.callsign}</h2>
          <p>
            {heli.registration !== '—' ? heli.registration : 'No registration'} ·{' '}
            {heli.type !== '—' ? heli.type : 'Type unknown'} · {heli.hex.toUpperCase()}
          </p>
        </div>
        <button type="button" className="hud-close" onClick={onClose} aria-label="Close details">
          <CloseIcon size={18} />
        </button>
      </header>

      {sunGlare.active && (
        <div className="hud-banner sun" role="alert">
          <SunIcon size={16} />
          <span>
            <strong>Sun glare</strong> Approaching from the sun ({formatBearing(sunGlare.sunAzimuth)}).
            It may be hard to see.
          </span>
        </div>
      )}

      {heli.landingCone && (
        <div className="hud-banner cone">
          <WarningIcon size={15} />
          <span>
            <strong>Landing zone</strong>{' '}
            {heli.landingCone.reason === 'descending'
              ? 'Descending below 2,500 ft'
              : 'Signal lost below 3,000 ft'}{' '}
            · 0.5–2.5 km ahead
          </span>
        </div>
      )}

      <div className="hud-stats">
        <Stat label="Altitude" value={altitude.ft} sub={altitude.m} />
        <Stat label="Speed" value={speed.kmh} sub={speed.kt} />
        <Stat label="Distance" value={formatDistance(heli.distanceKm)} sub="from you" />
        <Stat label="Bearing" value={formatBearing(heli.bearing)} sub={compassPoint(heli.bearing)} />
        <Stat
          label="Vertical speed"
          value={formatVerticalSpeed(heli.verticalRateFpm)}
          sub={verticalSub}
          tone={verticalTone}
        />
        <Stat label="Heading" value={formatHeading(heli.track)} sub={compassPoint(heli.track)} />
      </div>

      <footer className="hud-foot">
        <div className="hud-sunline">
          <SunIcon size={13} /> {sunLine}
        </div>
        <div className="hud-actions">
          <button type="button" className="btn secondary" onClick={onCenter}>
            <CrosshairIcon size={15} /> Center
          </button>
          <button
            type="button"
            className={`btn primary ${logged ? 'is-logged' : ''}`}
            onClick={onLogSpot}
            disabled={logged}
          >
            {logged ? (
              <>
                <CheckIcon size={16} /> Logged
              </>
            ) : (
              <>
                <BookIcon size={16} /> Log spot
              </>
            )}
          </button>
        </div>
      </footer>
    </section>
  );
}
