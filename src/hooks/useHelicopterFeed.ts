import { useCallback, useEffect, useRef, useState } from 'react';
import type { FeedSource, FeedStatus, Heli, LatLng } from '../types';
import {
  fetchHelicopters,
  LOST_RETENTION_MS,
  mergeFeed,
  POLL_INTERVAL_MS,
} from '../lib/adsb';
import { distanceKm } from '../lib/geo';

export interface FeedState {
  helicopters: Heli[];
  status: FeedStatus;
  lastUpdate: number | null;
  source: FeedSource | null;
  fallbackReason: string | null;
  error: string | null;
}

const INITIAL_STATE: FeedState = {
  helicopters: [],
  status: 'connecting',
  lastUpdate: null,
  source: null,
  fallbackReason: null,
  error: null,
};

export function useHelicopterFeed(center: LatLng) {
  const [state, setState] = useState<FeedState>(INITIAL_STATE);
  const [retryNonce, setRetryNonce] = useState(0);
  const aircraftRef = useRef<Map<string, Heli>>(new Map());
  const inFlightRef = useRef(false);
  const seqRef = useRef(0);
  const lastCenterRef = useRef<LatLng | null>(null);

  useEffect(() => {
    let disposed = false;
    const controller = new AbortController();
    seqRef.current += 1;
    inFlightRef.current = false;

    const previousCenter = lastCenterRef.current;
    if (previousCenter && distanceKm(previousCenter, center) > 15) {
      // A large pan or a new search is a new scan area, not a signal loss.
      aircraftRef.current = new Map();
      setState({
        ...INITIAL_STATE,
        status: 'connecting',
      });
    }
    lastCenterRef.current = center;

    const run = async () => {
      if (disposed || inFlightRef.current) return;
      inFlightRef.current = true;
      const seq = seqRef.current;
      setState((prev) => ({
        ...prev,
        status: prev.lastUpdate === null ? 'connecting' : 'syncing',
      }));

      try {
        const result = await fetchHelicopters(center, controller.signal);
        if (disposed || seq !== seqRef.current) return;
        const now = Date.now();
        const merged = mergeFeed(
          result.aircraft,
          result.source,
          now,
          aircraftRef.current,
          LOST_RETENTION_MS,
        );
        aircraftRef.current = merged;
        setState({
          helicopters: Array.from(merged.values()),
          status: 'live',
          lastUpdate: now,
          source: result.source,
          fallbackReason: result.fallbackReason,
          error: null,
        });
      } catch (error) {
        if (disposed || seq !== seqRef.current || controller.signal.aborted) return;
        setState((prev) => ({
          ...prev,
          status: 'error',
          error: error instanceof Error ? error.message : String(error),
        }));
      } finally {
        if (seq === seqRef.current) inFlightRef.current = false;
      }
    };

    void run();
    const interval = window.setInterval(() => {
      void run();
    }, POLL_INTERVAL_MS);

    return () => {
      disposed = true;
      window.clearInterval(interval);
      controller.abort();
      seqRef.current += 1;
      inFlightRef.current = false;
    };
  }, [center.lat, center.lng, retryNonce]);

  const retry = useCallback(() => {
    setRetryNonce((value) => value + 1);
  }, []);

  return { ...state, retry };
}
