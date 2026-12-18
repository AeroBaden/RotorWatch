import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent as ReactKeyboardEvent } from 'react';
import type { AlertSettings, ChimeId } from '../types';
import {
  CATEGORY_FILTERS,
  CATEGORY_META,
} from '../lib/categories';
import {
  MAX_ALERT_RADIUS_KM,
  MIN_ALERT_RADIUS_KM,
  normalizeWatchlist,
  parseWatchlistInput,
} from '../lib/alerts';
import {
  CloseIcon,
  PlayIcon,
  UploadIcon,
  VibrateIcon,
  VolumeIcon,
} from './Icons';

interface AlertDrawerProps {
  open: boolean;
  onClose: () => void;
  settings: AlertSettings;
  onChange: (next: AlertSettings) => void;
  hasCustomAudio: boolean;
  customAudioName: string | null;
  customAudioError: string | null;
  notificationMessage: string | null;
  isNative: boolean;
  onPreviewChime: (chime: ChimeId) => void;
  onPickCustomAudio: (file: File) => void;
  onClearCustomAudio: () => void;
  onTestAlert: () => void;
}

const SYNTH_CHIMES: { id: ChimeId; name: string; description: string }[] = [
  { id: 'sonar', name: 'Tactical Sonar Ping', description: 'Deep radar ping with two echoes' },
  { id: 'cockpit', name: 'Aviation Cockpit Chime', description: 'Two-note cabin bell' },
  { id: 'siren', name: 'Two-Tone Siren', description: 'Alternating alert sweep' },
];

function isErrorMessage(message: string): boolean {
  const lower = message.toLowerCase();
  return ['denied', 'failed', 'blocked', 'not supported', 'unavailable'].some((word) =>
    lower.includes(word),
  );
}

export function AlertDrawer({
  open,
  onClose,
  settings,
  onChange,
  hasCustomAudio,
  customAudioName,
  customAudioError,
  notificationMessage,
  isNative,
  onPreviewChime,
  onPickCustomAudio,
  onClearCustomAudio,
  onTestAlert,
}: AlertDrawerProps) {
  const [watchInput, setWatchInput] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) {
      setWatchInput('');
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const addWatchlist = () => {
    const entries = parseWatchlistInput(watchInput);
    if (entries.length === 0) return;
    onChange({
      ...settings,
      watchlist: normalizeWatchlist([...settings.watchlist, ...entries]),
    });
    setWatchInput('');
  };

  const removeWatchlist = (entry: string) => {
    onChange({
      ...settings,
      watchlist: settings.watchlist.filter((item) => item !== entry),
    });
  };

  const handleWatchKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault();
      addWatchlist();
    } else if (event.key === 'Backspace' && watchInput === '' && settings.watchlist.length > 0) {
      removeWatchlist(settings.watchlist[settings.watchlist.length - 1]);
    }
  };

  const selectChime = (chime: ChimeId) => {
    if (chime === 'system') {
      if (!isNative) return;
      onChange({ ...settings, chime: 'system', nativeNotifications: true });
      return;
    }
    onChange({ ...settings, chime });
  };

  const toggleNativeNotifications = () => {
    const next = !settings.nativeNotifications;
    onChange({
      ...settings,
      nativeNotifications: next,
      chime: !next && settings.chime === 'system' ? 'sonar' : settings.chime,
    });
  };

  const radiusPercent =
    ((settings.radiusKm - MIN_ALERT_RADIUS_KM) /
      (MAX_ALERT_RADIUS_KM - MIN_ALERT_RADIUS_KM)) *
    100;

  return (
    <div className="drawer-layer">
      <button
        type="button"
        className="drawer-backdrop"
        onClick={onClose}
        aria-label="Close alert settings"
        tabIndex={-1}
      />
      <aside className="drawer alert-drawer" role="dialog" aria-modal="true" aria-label="Alert settings">
        <header className="drawer-head">
          <div>
            <h2>Alerts</h2>
            <p>Get notified when a helicopter comes close.</p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close alerts">
            <CloseIcon size={18} />
          </button>
        </header>

        <div className="drawer-body">
          <div className="setting-card">
            <div>
              <strong>Proximity alerts</strong>
              <small>Triggers once when a matching helicopter enters the radius.</small>
            </div>
            <button
              type="button"
              className={`switch big ${settings.enabled ? 'is-on' : ''}`}
              role="switch"
              aria-checked={settings.enabled}
              aria-label="Enable proximity alerts"
              onClick={() => onChange({ ...settings, enabled: !settings.enabled })}
            >
              <span />
            </button>
          </div>

          <section className="drawer-section">
            <div className="section-head">
              <span className="section-title">Radius</span>
              <span className="section-value">{settings.radiusKm} km</span>
            </div>
            <input
              className="range"
              type="range"
              min={MIN_ALERT_RADIUS_KM}
              max={MAX_ALERT_RADIUS_KM}
              step={1}
              value={settings.radiusKm}
              onChange={(event) =>
                onChange({ ...settings, radiusKm: Number(event.target.value) })
              }
              aria-label="Alert radius in kilometers"
              style={{ '--pct': `${radiusPercent}%` } as CSSProperties}
            />
            <div className="range-scale">
              <span>{MIN_ALERT_RADIUS_KM} km</span>
              <span>25 km</span>
              <span>{MAX_ALERT_RADIUS_KM} km</span>
            </div>
          </section>

          <section className="drawer-section">
            <div className="section-head">
              <span className="section-title">Categories</span>
              <span className="section-hint">Watchlist wins</span>
            </div>
            <div className="category-grid">
              {CATEGORY_FILTERS.map((filter) => {
                const active = settings.category === filter.id;
                const color =
                  filter.id === 'all' ? '#f4f7fa' : CATEGORY_META[filter.id].color;
                return (
                  <button
                    type="button"
                    key={filter.id}
                    className={`category-option ${active ? 'is-active' : ''}`}
                    onClick={() => onChange({ ...settings, category: filter.id })}
                    aria-pressed={active}
                  >
                    <span className="category-dot" style={{ background: color }} aria-hidden="true" />
                    <span className="category-text">
                      <strong>{filter.label}</strong>
                      <small>{filter.hint}</small>
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="drawer-section">
            <div className="section-head">
              <span className="section-title">Watchlist</span>
              <span className="section-hint">
                {settings.watchlist.length} tracked
              </span>
            </div>
            <div className="watch-input-row">
              <input
                value={watchInput}
                onChange={(event) => setWatchInput(event.target.value)}
                onKeyDown={handleWatchKeyDown}
                placeholder="CHX43, CHX53, D-HX..."
                aria-label="Add callsign or registration"
                autoCapitalize="characters"
                autoCorrect="off"
                spellCheck={false}
              />
              <button
                type="button"
                className="btn secondary small"
                onClick={addWatchlist}
                disabled={!watchInput.trim()}
              >
                Add
              </button>
            </div>
            {settings.watchlist.length > 0 && (
              <div className="watch-chips">
                {settings.watchlist.map((entry) => (
                  <span className="watch-chip" key={entry}>
                    {entry}
                    <button
                      type="button"
                      onClick={() => removeWatchlist(entry)}
                      aria-label={`Remove ${entry}`}
                    >
                      <CloseIcon size={11} />
                    </button>
                  </span>
                ))}
              </div>
            )}
            <p className="section-note">
              Plain entries match exactly. Use <code>D-HX*</code> or <code>D-HX...</code> for a
              prefix. Watchlist matches alert even when the category filter differs.
            </p>
          </section>

          <section className="drawer-section">
            <div className="section-head">
              <span className="section-title">Alert mode</span>
            </div>
            <div className="segmented two">
              <button
                type="button"
                className={settings.mode === 'silent' ? 'is-active' : ''}
                onClick={() => onChange({ ...settings, mode: 'silent' })}
                aria-pressed={settings.mode === 'silent'}
              >
                <VibrateIcon size={15} /> Silent / vibrate
              </button>
              <button
                type="button"
                className={settings.mode === 'audio' ? 'is-active' : ''}
                onClick={() => onChange({ ...settings, mode: 'audio' })}
                aria-pressed={settings.mode === 'audio'}
              >
                <VolumeIcon size={15} /> Audio alert
              </button>
            </div>

            {settings.mode === 'silent' ? (
              <div className="silent-note">
                <VibrateIcon size={16} />
                <span>Vibrate only. No sound will play. Android notifications use the silent channel.</span>
              </div>
            ) : (
              <div className="tone-list">
                {SYNTH_CHIMES.map((chime) => {
                  const active = settings.chime === chime.id;
                  return (
                    <div className={`tone-row ${active ? 'is-active' : ''}`} key={chime.id}>
                      <button
                        type="button"
                        className="tone-select"
                        onClick={() => selectChime(chime.id)}
                        aria-pressed={active}
                      >
                        <span className="radio-dot" aria-hidden="true" />
                        <span className="tone-text">
                          <strong>{chime.name}</strong>
                          <small>{chime.description}</small>
                        </span>
                      </button>
                      <button
                        type="button"
                        className="tone-preview"
                        onClick={() => onPreviewChime(chime.id)}
                        aria-label={`Preview ${chime.name}`}
                      >
                        <PlayIcon size={14} />
                      </button>
                    </div>
                  );
                })}

                <div className={`tone-row ${settings.chime === 'custom' ? 'is-active' : ''}`}>
                  <button
                    type="button"
                    className="tone-select"
                    onClick={() => selectChime('custom')}
                    aria-pressed={settings.chime === 'custom'}
                  >
                    <span className="radio-dot" aria-hidden="true" />
                    <span className="tone-text">
                      <strong>Custom audio file</strong>
                      <small>
                        {customAudioName ?? 'Pick an .mp3, .wav or .ogg file'}
                      </small>
                    </span>
                  </button>
                  <div className="tone-actions">
                    <button
                      type="button"
                      className="tone-preview"
                      onClick={() => onPreviewChime('custom')}
                      disabled={!hasCustomAudio}
                      aria-label="Preview custom audio"
                    >
                      <PlayIcon size={14} />
                    </button>
                    <button
                      type="button"
                      className="tone-upload"
                      onClick={() => fileInputRef.current?.click()}
                      aria-label={customAudioName ? 'Replace custom audio' : 'Choose custom audio'}
                    >
                      <UploadIcon size={14} />
                    </button>
                  </div>
                </div>

                {customAudioName && (
                  <div className="custom-file-row">
                    <span>{customAudioName}</span>
                    <button type="button" onClick={onClearCustomAudio}>
                      REMOVE
                    </button>
                  </div>
                )}
                {customAudioError && <div className="inline-status is-error">{customAudioError}</div>}

                <div
                  className={`tone-row ${settings.chime === 'system' ? 'is-active' : ''} ${!isNative ? 'is-disabled' : ''}`}
                >
                  <button
                    type="button"
                    className="tone-select"
                    onClick={() => selectChime('system')}
                    disabled={!isNative}
                    aria-pressed={settings.chime === 'system'}
                  >
                    <span className="radio-dot" aria-hidden="true" />
                    <span className="tone-text">
                      <strong>
                        System notification tone <span className="mini-badge">Android</span>
                      </strong>
                      <small>
                        {isNative
                          ? 'Android default notification sound'
                          : 'Available in the Android app'}
                      </small>
                    </span>
                  </button>
                  <button
                    type="button"
                    className="tone-preview"
                    onClick={() => onPreviewChime('system')}
                    disabled={!isNative}
                    aria-label="Test system notification tone"
                  >
                    <PlayIcon size={14} />
                  </button>
                </div>
              </div>
            )}

            <input
              ref={fileInputRef}
              type="file"
              accept="audio/*,.mp3,.wav,.ogg"
              className="sr-only"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) onPickCustomAudio(file);
                event.target.value = '';
              }}
            />

            <div className="setting-card notification-row">
              <div>
                <strong>Notification shade</strong>
                <small>
                  Post alerts to Android notifications. Silent mode vibrates; system tone uses the
                  default Android sound.
                </small>
              </div>
              <button
                type="button"
                className={`switch ${settings.nativeNotifications ? 'is-on' : ''}`}
                role="switch"
                aria-checked={settings.nativeNotifications}
                aria-label="Notification shade alerts"
                onClick={toggleNativeNotifications}
              >
                <span />
              </button>
            </div>

            {notificationMessage && (
              <div className={`inline-status ${isErrorMessage(notificationMessage) ? 'is-error' : 'is-ok'}`}>
                {notificationMessage}
              </div>
            )}

            <button type="button" className="btn secondary wide test-btn" onClick={onTestAlert}>
              <PlayIcon size={14} /> Test alert
            </button>
            <p className="section-note">
              Test uses the current mode, tone and notification settings. Alerts fire once when a
              helicopter enters the radius; a 2-minute cooldown prevents repeats.
            </p>
          </section>

          <p className="drawer-footnote">
            Distances are measured from your GPS position, or from the Gaggenau fallback when GPS is
            unavailable.
          </p>
        </div>
      </aside>
    </div>
  );
}
