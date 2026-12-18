import { useEffect, useMemo, useState } from 'react';
import type { CSSProperties } from 'react';
import type { LogEntry } from '../types';
import { CATEGORY_META } from '../lib/categories';
import { formatAltitude, formatDateGroup, formatDistance, formatTime } from '../lib/format';
import { BookIcon, CloseIcon, TrashIcon } from './Icons';

interface LogbookDrawerProps {
  open: boolean;
  onClose: () => void;
  entries: LogEntry[];
  onDelete: (id: string) => void;
  onClear: () => void;
}

export function LogbookDrawer({ open, onClose, entries, onDelete, onClear }: LogbookDrawerProps) {
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    if (!open) setConfirming(false);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!confirming) return;
    const timer = window.setTimeout(() => setConfirming(false), 3200);
    return () => window.clearTimeout(timer);
  }, [confirming]);

  const groups = useMemo(() => {
    const map = new Map<string, LogEntry[]>();
    for (const entry of entries) {
      const key = formatDateGroup(entry.timestamp);
      const list = map.get(key) ?? [];
      list.push(entry);
      map.set(key, list);
    }
    return Array.from(map.entries());
  }, [entries]);

  if (!open) return null;

  return (
    <div className="drawer-layer">
      <button
        type="button"
        className="drawer-backdrop"
        onClick={onClose}
        aria-label="Close logbook"
        tabIndex={-1}
      />
      <aside className="drawer logbook-drawer" role="dialog" aria-modal="true" aria-label="Spotter logbook">
        <header className="drawer-head">
          <div>
            <h2>Logbook</h2>
            <p>
              {entries.length} {entries.length === 1 ? 'sighting' : 'sightings'} saved on this device
            </p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close logbook">
            <CloseIcon size={18} />
          </button>
        </header>

        <div className="drawer-body">
          {entries.length === 0 ? (
            <div className="log-empty">
              <span className="log-empty-icon" aria-hidden="true">
                <BookIcon size={34} />
              </span>
              <strong>No spots logged yet</strong>
              <p>Tap a helicopter on the map, then press Log spot. Your sightings stay on this device.</p>
            </div>
          ) : (
            groups.map(([label, items]) => (
              <section className="log-group" key={label}>
                <h3>{label}</h3>
                {items.map((entry) => {
                  const meta = CATEGORY_META[entry.category] ?? CATEGORY_META.civil;
                  const style = { '--cat': meta.color } as CSSProperties;
                  return (
                    <article className="log-entry" style={style} key={entry.id}>
                      <span className="log-accent" aria-hidden="true" />
                      <div className="log-main">
                        <div className="log-top">
                          <strong>{entry.callsign}</strong>
                          <span className="log-time">{formatTime(entry.timestamp)}</span>
                        </div>
                        <div className="log-sub">
                          {entry.registration !== '—' ? entry.registration : 'NO REG'} ·{' '}
                          {entry.type !== '—' ? entry.type : 'TYPE UNKNOWN'}
                        </div>
                        <div className="log-meta">
                          <span className="log-badge">{meta.shortLabel}</span>
                          <span>{formatDistance(entry.distanceKm)}</span>
                          <span>{formatAltitude(entry.altitudeFt).ft}</span>
                        </div>
                      </div>
                      <button
                        type="button"
                        className="log-delete"
                        onClick={() => onDelete(entry.id)}
                        aria-label={`Delete ${entry.callsign}`}
                      >
                        <TrashIcon size={15} />
                      </button>
                    </article>
                  );
                })}
              </section>
            ))
          )}
        </div>

        {entries.length > 0 && (
          <footer className="drawer-foot">
            <button
              type="button"
              className={`btn secondary danger wide ${confirming ? 'is-confirming' : ''}`}
              onClick={() => {
                if (confirming) {
                  onClear();
                  setConfirming(false);
                } else {
                  setConfirming(true);
                }
              }}
            >
              <TrashIcon size={15} /> {confirming ? 'Confirm clear all' : 'Clear all'}
            </button>
          </footer>
        )}
      </aside>
    </div>
  );
}
