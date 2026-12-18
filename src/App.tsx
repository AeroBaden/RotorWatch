import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AlertSettings,
  AlertToast as AlertToastType,
  ChimeId,
  Heli,
  LatLng,
  LocationMode,
  LogEntry,
  MapMode,
} from './types';
import { FALLBACK_CENTER, FALLBACK_LABEL } from './lib/adsb';
import { ALERT_COOLDOWN_MS, alertFilterKey, filterAlertMatches } from './lib/alerts';
import { CATEGORY_META } from './lib/categories';
import { bearing, clamp, distanceKm, isValidLatLng } from './lib/geo';
import { formatAltitude, formatDistance } from './lib/format';
import { playChime, stopCustomAudio, unlockAudio, vibrateAlert } from './lib/audio';
import { isNativePlatform, sendAlertNotification, setupNotifications } from './lib/notifications';
import {
  loadAlertSettings,
  loadLogbook,
  loadMapMode,
  saveAlertSettings,
  saveLogbook,
  saveMapMode,
} from './lib/storage';
import { deleteCustomAudio, loadCustomAudio, saveCustomAudio } from './lib/audioStore';
import type { PlaceResult } from './lib/geocode';
import { useHelicopterFeed } from './hooks/useHelicopterFeed';
import { TopBar } from './components/TopBar';
import { ScanStrip } from './components/ScanStrip';
import { MapControls } from './components/MapControls';
import { Legend } from './components/Legend';
import { RadarMap } from './components/RadarMap';
import { SearchPanel } from './components/SearchPanel';
import { SpotterHud } from './components/SpotterHud';
import { AlertDrawer } from './components/AlertDrawer';
import { LogbookDrawer } from './components/LogbookDrawer';
import { AlertToast } from './components/AlertToast';
import { RefreshIcon, WarningIcon } from './components/Icons';

function getDefaultZoom(): number {
  return typeof window !== 'undefined' && window.innerWidth < 720 ? 7.5 : 9;
}

export default function App() {
  const [settings, setSettings] = useState<AlertSettings>(() => loadAlertSettings());
  const [mapMode, setMapMode] = useState<MapMode>(() => loadMapMode());
  const [scanCenter, setScanCenter] = useState<LatLng>(FALLBACK_CENTER);
  const [mapZoom, setMapZoom] = useState(getDefaultZoom);
  const [locationMode, setLocationMode] = useState<LocationMode>('fallback');
  const [locationLabel, setLocationLabel] = useState(FALLBACK_LABEL);
  const [userPos, setUserPos] = useState<LatLng | null>(null);
  const [followUser, setFollowUser] = useState(true);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [logbookOpen, setLogbookOpen] = useState(false);
  const [logbook, setLogbook] = useState<LogEntry[]>(() => loadLogbook());
  const [lastLogged, setLastLogged] = useState<{ id: string; at: number } | null>(null);
  const [customAudioUrl, setCustomAudioUrl] = useState<string | null>(null);
  const [customAudioError, setCustomAudioError] = useState<string | null>(null);
  const [notificationMessage, setNotificationMessage] = useState<string | null>(null);
  const [notificationsReady, setNotificationsReady] = useState(false);
  const [alertToast, setAlertToast] = useState<AlertToastType | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const isNative = isNativePlatform();
  const feed = useHelicopterFeed(scanCenter);
  const userRef = userPos ?? FALLBACK_CENTER;

  const followUserRef = useRef(true);
  const userPosRef = useRef<LatLng | null>(null);
  const scanCenterRef = useRef(scanCenter);
  const customAudioUrlRef = useRef<string | null>(null);
  const insideRef = useRef<Set<string>>(new Set());
  const lastAlertRef = useRef<Map<string, number>>(new Map());
  const lastFilterKeyRef = useRef('');

  scanCenterRef.current = scanCenter;
  customAudioUrlRef.current = customAudioUrl;

  const setFollow = useCallback((value: boolean) => {
    followUserRef.current = value;
    setFollowUser(value);
  }, []);

  // Clock for relative times and the Sun position.
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Persist settings, map mode and logbook locally.
  useEffect(() => {
    saveAlertSettings(settings);
  }, [settings]);

  useEffect(() => {
    saveMapMode(mapMode);
  }, [mapMode]);

  useEffect(() => {
    saveLogbook(logbook);
  }, [logbook]);

  // Load a previously picked custom alert sound from IndexedDB.
  useEffect(() => {
    let cancelled = false;
    let loadedUrl: string | null = null;

    loadCustomAudio()
      .then((stored) => {
        if (cancelled) return;
        if (!stored) {
          setSettings((prev) =>
            prev.chime === 'custom' ? { ...prev, chime: 'sonar', customAudioName: null } : prev,
          );
          return;
        }
        loadedUrl = URL.createObjectURL(stored.blob);
        setCustomAudioUrl(loadedUrl);
        setSettings((prev) => ({ ...prev, customAudioName: stored.name }));
      })
      .catch(() => {
        // IndexedDB can be unavailable; the rest of the app still works.
      });

    return () => {
      cancelled = true;
      if (loadedUrl) URL.revokeObjectURL(loadedUrl);
      stopCustomAudio();
    };
  }, []);

  // Unlock WebAudio on the first user gesture so later alerts can play.
  useEffect(() => {
    const unlock = () => {
      void unlockAudio();
    };
    window.addEventListener('pointerdown', unlock, { once: true, passive: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  // GPS: follow the user until they pan or search. Fallback is Gaggenau.
  useEffect(() => {
    if (!('geolocation' in navigator)) {
      setGeoError('GPS is not supported on this device.');
      return;
    }

    let watchId: number | null = null;

    const onSuccess = (position: GeolocationPosition) => {
      const next = { lat: position.coords.latitude, lng: position.coords.longitude };
      if (!isValidLatLng(next)) return;
      userPosRef.current = next;
      setUserPos(next);
      setGeoError(null);
      if (followUserRef.current) {
        setScanCenter(next);
        setLocationMode('gps');
        setLocationLabel('Live position');
      }
    };

    const onError = (error: GeolocationPositionError) => {
      if (error.code === 1) {
        setGeoError('GPS permission denied. Using Gaggenau fallback.');
      } else {
        setGeoError('GPS signal unavailable. Using Gaggenau fallback.');
      }
    };

    try {
      watchId = navigator.geolocation.watchPosition(onSuccess, onError, {
        enableHighAccuracy: true,
        maximumAge: 15_000,
        timeout: 12_000,
      });
    } catch {
      setGeoError('GPS could not start. Using Gaggenau fallback.');
    }

    return () => {
      if (watchId !== null) navigator.geolocation.clearWatch(watchId);
    };
  }, []);

  // Distances and bearings are always relative to the user (GPS or fallback).
  const displayHelicopters = useMemo(
    () =>
      feed.helicopters.map((heli) => {
        const point = { lat: heli.lat, lng: heli.lon };
        return {
          ...heli,
          distanceKm: distanceKm(userRef, point),
          bearing: bearing(userRef, point),
        };
      }),
    [feed.helicopters, userRef],
  );

  const selectedHeli = useMemo(
    () => displayHelicopters.find((heli) => heli.id === selectedId) ?? null,
    [displayHelicopters, selectedId],
  );

  const activeCount = displayHelicopters.filter((heli) => !heli.lost).length;
  const logged =
    selectedHeli !== null &&
    lastLogged !== null &&
    lastLogged.id === selectedHeli.id &&
    now - lastLogged.at < 2500;

  // Request notification permission and create Android channels when needed.
  useEffect(() => {
    if (!settings.nativeNotifications) {
      setNotificationsReady(false);
      return;
    }
    if (!settings.enabled && settings.chime !== 'system') return;

    let cancelled = false;
    void setupNotifications().then((result) => {
      if (cancelled) return;
      setNotificationsReady(result.ok);
      setNotificationMessage(result.message);
      if (!result.ok) {
        setSettings((prev) => ({
          ...prev,
          nativeNotifications: false,
          chime: prev.chime === 'system' ? 'sonar' : prev.chime,
        }));
      }
    });

    return () => {
      cancelled = true;
    };
  }, [settings.nativeNotifications, settings.enabled, settings.chime]);

  const fireAlert = useCallback(
    async (heli: Heli, isTest = false) => {
      const current = settings;
      const nativeHandlesVibration = isNative && current.nativeNotifications && notificationsReady;
      const canUseSystemTone = isNative && current.nativeNotifications && notificationsReady;

      if (current.mode === 'silent') {
        if (!nativeHandlesVibration) await vibrateAlert();
      } else if (current.chime === 'system') {
        if (!canUseSystemTone) await playChime('sonar');
      } else {
        await playChime(current.chime, customAudioUrl);
      }

      if (current.nativeNotifications && notificationsReady) {
        await sendAlertNotification({
          title: isTest
            ? 'RotorWatch · Test alert'
            : `RotorWatch · ${CATEGORY_META[heli.category].label}`,
          body: isTest
            ? `${heli.callsign} · test alert · ${formatDistance(heli.distanceKm)}`
            : `${heli.callsign} · ${formatDistance(heli.distanceKm)} · ${formatAltitude(heli.altitudeFt).ft}`,
          mode: current.mode,
          chime: current.chime,
        });
      }

      if (!isTest) {
        setAlertToast({
          heli,
          at: Date.now(),
          message: `${formatDistance(heli.distanceKm)} · ${formatAltitude(heli.altitudeFt).ft}`,
        });
      }
    },
    [settings, customAudioUrl, notificationsReady, isNative],
  );

  // Proximity engine: alert once on entry, with a cooldown per aircraft.
  useEffect(() => {
    const filterKey = alertFilterKey(settings);
    if (filterKey !== lastFilterKeyRef.current) {
      lastFilterKeyRef.current = filterKey;
      insideRef.current = new Set();
    }

    if (!settings.enabled) {
      insideRef.current = new Set();
      return;
    }

    const matches = filterAlertMatches(displayHelicopters, settings);
    const nextInside = new Set<string>();
    const nowMs = Date.now();

    for (const heli of matches) {
      nextInside.add(heli.id);
      if (!insideRef.current.has(heli.id)) {
        const last = lastAlertRef.current.get(heli.id) ?? 0;
        if (nowMs - last >= ALERT_COOLDOWN_MS) {
          lastAlertRef.current.set(heli.id, nowMs);
          void fireAlert(heli);
        }
      }
    }

    insideRef.current = nextInside;
  }, [displayHelicopters, settings, fireAlert]);

  // Auto-dismiss the proximity toast.
  useEffect(() => {
    if (!alertToast) return;
    const timer = window.setTimeout(() => setAlertToast(null), 6500);
    return () => window.clearTimeout(timer);
  }, [alertToast]);

  const handleSettingsChange = useCallback(
    (next: AlertSettings) => {
      if (settings.nativeNotifications && !next.nativeNotifications) {
        setNotificationMessage(null);
      }
      setSettings(next);
    },
    [settings.nativeNotifications],
  );

  const handlePickCustomAudio = useCallback((file: File) => {
    const ext = file.name.toLowerCase().split('.').pop() ?? '';
    const validExtension = ['mp3', 'wav', 'ogg'].includes(ext);
    if (!validExtension && !file.type.startsWith('audio/')) {
      setCustomAudioError('Choose an .mp3, .wav or .ogg audio file.');
      return;
    }

    setCustomAudioError(null);
    const url = URL.createObjectURL(file);
    if (customAudioUrlRef.current) URL.revokeObjectURL(customAudioUrlRef.current);
    customAudioUrlRef.current = url;
    setCustomAudioUrl(url);
    setSettings((prev) => ({ ...prev, chime: 'custom', customAudioName: file.name }));

    void saveCustomAudio(file).catch(() => {
      setCustomAudioError('Audio loaded for this session only (device storage unavailable).');
    });
  }, []);

  const handleClearCustomAudio = useCallback(() => {
    stopCustomAudio();
    if (customAudioUrlRef.current) {
      URL.revokeObjectURL(customAudioUrlRef.current);
      customAudioUrlRef.current = null;
    }
    setCustomAudioUrl(null);
    setCustomAudioError(null);
    setSettings((prev) => ({
      ...prev,
      chime: prev.chime === 'custom' ? 'sonar' : prev.chime,
      customAudioName: null,
    }));
    void deleteCustomAudio().catch(() => {
      // Nothing to delete if storage is unavailable.
    });
  }, []);

  const handlePreviewChime = useCallback(
    (chime: ChimeId) => {
      void unlockAudio();
      if (chime === 'system') {
        if (!isNative) return;
        void (async () => {
          const result = notificationsReady
            ? { ok: true, message: 'Android notification channels ready.' }
            : await setupNotifications();
          if (!result.ok) {
            setNotificationMessage(result.message);
            return;
          }
          setNotificationsReady(true);
          setNotificationMessage(result.message);
          await sendAlertNotification({
            title: 'RotorWatch · System tone test',
            body: 'This is the Android default notification tone.',
            mode: 'audio',
            chime: 'system',
          });
        })();
        return;
      }
      void playChime(chime, customAudioUrlRef.current);
    },
    [isNative, notificationsReady],
  );

  const handleTestAlert = useCallback(() => {
    const sample: Heli =
      selectedHeli ??
      displayHelicopters[0] ?? {
        id: 'test',
        hex: 'test',
        callsign: 'CHX43',
        registration: 'D-HXRT',
        type: 'H145',
        category: 'rescue',
        lat: userRef.lat,
        lon: userRef.lng,
        altitudeFt: 2800,
        verticalRateFpm: -450,
        groundSpeedKt: 120,
        track: 180,
        seenPos: 0,
        source: 'adsb.lol',
        trail: [],
        firstSeen: now,
        lastSeen: now,
        lost: false,
        lostAt: null,
        landingCone: null,
        distanceKm: 4.2,
        bearing: 180,
      };
    void fireAlert(sample, true);
  }, [selectedHeli, displayHelicopters, fireAlert, userRef.lat, userRef.lng, now]);

  const handleViewChange = useCallback(
    (nextCenter: LatLng, nextZoom: number) => {
      setMapZoom(nextZoom);
      if (distanceKm(scanCenterRef.current, nextCenter) > 0.5) {
        setFollow(false);
        setScanCenter(nextCenter);
        setLocationMode('manual');
        setLocationLabel('Manual scan');
      }
    },
    [setFollow],
  );

  const handleLocate = useCallback(() => {
    setFollow(true);

    if (userPosRef.current) {
      setScanCenter(userPosRef.current);
      setLocationMode('gps');
      setLocationLabel('Live position');
      setMapZoom(12);
      return;
    }

    setScanCenter(FALLBACK_CENTER);
    setLocationMode('fallback');
    setLocationLabel(FALLBACK_LABEL);
    setMapZoom(getDefaultZoom());

    if (!('geolocation' in navigator)) return;
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const next = { lat: position.coords.latitude, lng: position.coords.longitude };
        if (!isValidLatLng(next)) return;
        userPosRef.current = next;
        setUserPos(next);
        setGeoError(null);
        if (followUserRef.current) {
          setScanCenter(next);
          setLocationMode('gps');
          setLocationLabel('Live position');
          setMapZoom(12);
        }
      },
      () => setGeoError('GPS signal unavailable. Using Gaggenau fallback.'),
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 0 },
    );
  }, [setFollow]);

  const handleSelectPlace = useCallback(
    (place: PlaceResult) => {
      setFollow(false);
      setScanCenter({ lat: place.lat, lng: place.lng });
      setMapZoom(12);
      setLocationMode('manual');
      setLocationLabel(place.name);
      setSelectedId(null);
    },
    [setFollow],
  );

  const handleCenterOnHeli = useCallback(
    (heli: Heli) => {
      setFollow(false);
      setScanCenter({ lat: heli.lat, lng: heli.lon });
      setMapZoom(13);
      setLocationMode('manual');
      setLocationLabel(`Tracking ${heli.callsign}`);
    },
    [setFollow],
  );

  const handleLogSpot = useCallback((heli: Heli) => {
    const entry: LogEntry = {
      id: `${heli.id}-${Date.now()}`,
      timestamp: Date.now(),
      hex: heli.hex,
      callsign: heli.callsign,
      registration: heli.registration,
      type: heli.type,
      category: heli.category,
      altitudeFt: heli.altitudeFt,
      verticalRateFpm: heli.verticalRateFpm,
      groundSpeedKt: heli.groundSpeedKt,
      distanceKm: heli.distanceKm ?? null,
      bearing: heli.bearing ?? null,
      lat: heli.lat,
      lon: heli.lon,
      source: heli.source,
    };
    setLogbook((prev) => [entry, ...prev].slice(0, 500));
    setLastLogged({ id: heli.id, at: Date.now() });
  }, []);

  const closeSearch = useCallback(() => setSearchOpen(false), []);
  const closeAlerts = useCallback(() => setAlertsOpen(false), []);
  const closeLogbook = useCallback(() => setLogbookOpen(false), []);
  const handleSelectHeli = useCallback((id: string | null) => setSelectedId(id), []);

  return (
    <div className="app">
      <main
        className={`map-shell ${mapMode === 'dark' ? 'dark-mode' : 'satellite-mode'} ${selectedHeli ? 'has-hud' : ''}`}
      >
        <RadarMap
          center={scanCenter}
          zoom={mapZoom}
          userPos={userPos}
          locationMode={locationMode}
          helicopters={displayHelicopters}
          selectedId={selectedId}
          mapMode={mapMode}
          onSelect={handleSelectHeli}
          onViewChange={handleViewChange}
        />
      </main>

      <TopBar
        status={feed.status}
        heliCount={activeCount}
        alertsActive={settings.enabled}
        logCount={logbook.length}
        onSearch={() => setSearchOpen(true)}
        onAlerts={() => setAlertsOpen(true)}
        onLogbook={() => setLogbookOpen(true)}
      />

      <ScanStrip
        locationLabel={locationLabel}
        locationMode={locationMode}
        center={scanCenter}
        lastUpdate={feed.lastUpdate}
        now={now}
        source={feed.source}
        fallbackReason={feed.fallbackReason}
        status={feed.status}
        error={feed.error}
        geoError={geoError}
        onRetry={feed.retry}
      />

      <MapControls
        mapMode={mapMode}
        followUser={followUser}
        onMapModeChange={setMapMode}
        onLocate={handleLocate}
        onZoomIn={() => setMapZoom((zoom) => clamp(zoom + 1, 3, 19))}
        onZoomOut={() => setMapZoom((zoom) => clamp(zoom - 1, 3, 19))}
      />

      {!selectedHeli && <Legend helicopters={displayHelicopters} />}

      {selectedHeli && (
        <SpotterHud
          heli={selectedHeli}
          userRef={userRef}
          now={now}
          logged={logged}
          onClose={() => setSelectedId(null)}
          onLogSpot={() => handleLogSpot(selectedHeli)}
          onCenter={() => handleCenterOnHeli(selectedHeli)}
        />
      )}

      {feed.status === 'connecting' && feed.lastUpdate === null && (
        <div className="empty-chip" role="status">
          <span className="spinner" aria-hidden="true" /> Connecting to ADS-B feed
        </div>
      )}

      {feed.status === 'live' && activeCount === 0 && (
        <div className="empty-chip" role="status">
          <span className="empty-chip-dot" aria-hidden="true" /> No helicopters in range · scanning
        </div>
      )}

      {feed.status === 'error' && (
        <div className="feed-error" role="alert">
          <WarningIcon size={16} />
          <div>
            <strong>Feed offline</strong>
            <span>{feed.error ?? 'Could not reach the ADS-B feed.'}</span>
          </div>
          <button type="button" className="retry-btn" onClick={feed.retry}>
            <RefreshIcon size={12} /> Retry
          </button>
        </div>
      )}

      <SearchPanel
        open={searchOpen}
        onClose={closeSearch}
        onSelectPlace={handleSelectPlace}
        onUseGps={handleLocate}
      />

      <AlertDrawer
        open={alertsOpen}
        onClose={closeAlerts}
        settings={settings}
        onChange={handleSettingsChange}
        hasCustomAudio={Boolean(customAudioUrl)}
        customAudioName={settings.customAudioName}
        customAudioError={customAudioError}
        notificationMessage={notificationMessage}
        isNative={isNative}
        onPreviewChime={handlePreviewChime}
        onPickCustomAudio={handlePickCustomAudio}
        onClearCustomAudio={handleClearCustomAudio}
        onTestAlert={handleTestAlert}
      />

      <LogbookDrawer
        open={logbookOpen}
        onClose={closeLogbook}
        entries={logbook}
        onDelete={(id) => setLogbook((prev) => prev.filter((entry) => entry.id !== id))}
        onClear={() => setLogbook([])}
      />

      <AlertToast
        toast={alertToast}
        onView={() => {
          if (alertToast) {
            setSelectedId(alertToast.heli.id);
            setAlertToast(null);
          }
        }}
        onDismiss={() => setAlertToast(null)}
      />
    </div>
  );
}
