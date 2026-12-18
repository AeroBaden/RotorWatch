import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { searchPlaces, type PlaceResult } from '../lib/geocode';
import { CloseIcon, LocateIcon, MapPinIcon, SearchIcon } from './Icons';

interface SearchPanelProps {
  open: boolean;
  onClose: () => void;
  onSelectPlace: (place: PlaceResult) => void;
  onUseGps: () => void;
}

export function SearchPanel({ open, onClose, onSelectPlace, onUseGps }: SearchPanelProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<PlaceResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searched, setSearched] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!open) {
      abortRef.current?.abort();
      return;
    }
    const timer = window.setTimeout(() => inputRef.current?.focus(), 60);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  useEffect(() => () => abortRef.current?.abort(), []);

  if (!open) return null;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = query.trim();
    if (!trimmed || loading) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    setError(null);
    setSearched(false);
    setResults([]);

    try {
      const found = await searchPlaces(trimmed, controller.signal);
      if (controller.signal.aborted) return;
      setResults(found);
      setSearched(true);
    } catch {
      if (controller.signal.aborted) return;
      setError('Search failed. Check your connection and try again.');
      setSearched(true);
    } finally {
      if (abortRef.current === controller) {
        setLoading(false);
        abortRef.current = null;
      }
    }
  };

  const clearQuery = () => {
    setQuery('');
    setResults([]);
    setError(null);
    setSearched(false);
    inputRef.current?.focus();
  };

  return (
    <div className="search-layer" role="dialog" aria-modal="true" aria-label="Search location">
      <button
        type="button"
        className="search-backdrop"
        onClick={onClose}
        aria-label="Close search"
        tabIndex={-1}
      />
      <div className="search-panel">
        <form className="search-form" onSubmit={handleSubmit}>
          <SearchIcon size={18} className="search-form-icon" />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Town, airfield or 48.804, 8.319"
            aria-label="Place or coordinates"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="search"
          />
          {query && (
            <button type="button" className="input-clear" onClick={clearQuery} aria-label="Clear search">
              <CloseIcon size={14} />
            </button>
          )}
          <button type="submit" className="search-go" disabled={loading || !query.trim()}>
            {loading ? <span className="spinner" aria-hidden="true" /> : 'Go'}
          </button>
        </form>

        <p className="search-hint">
          Search a place or enter coordinates. You can also pan the map to rescan that area.
        </p>

        {error && <div className="search-error">{error}</div>}

        {results.length > 0 && (
          <div className="search-results">
            {results.map((place) => (
              <button
                type="button"
                className="search-result"
                key={place.id}
                onClick={() => {
                  onSelectPlace(place);
                  onClose();
                }}
              >
                <span className="search-result-icon" aria-hidden="true">
                  <MapPinIcon size={16} />
                </span>
                <span className="search-result-text">
                  <strong>{place.name}</strong>
                  <small>{place.detail}</small>
                </span>
                <span className="search-result-coords">
                  {place.lat.toFixed(3)}, {place.lng.toFixed(3)}
                </span>
              </button>
            ))}
          </div>
        )}

        {searched && !loading && !error && results.length === 0 && (
          <div className="search-empty">No places found. Try a town name or coordinates.</div>
        )}

        <button
          type="button"
          className="search-gps"
          onClick={() => {
            onUseGps();
            onClose();
          }}
        >
          <LocateIcon size={16} /> Use my GPS position
        </button>
      </div>
    </div>
  );
}
