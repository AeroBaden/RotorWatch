import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { Heli, LatLng, LocationMode, MapMode } from '../types';
import { CATEGORY_META } from '../lib/categories';
import { distanceKm } from '../lib/geo';
import { formatAltitude } from '../lib/format';

const SATELLITE_URL =
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
const SATELLITE_LABELS_URL =
  'https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}';
const DARK_BASE_URL =
  'https://services.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}';
const DARK_LABELS_URL =
  'https://services.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}';

interface RadarMapProps {
  center: LatLng;
  zoom: number;
  userPos: LatLng | null;
  locationMode: LocationMode;
  helicopters: Heli[];
  selectedId: string | null;
  mapMode: MapMode;
  onSelect: (id: string | null) => void;
  onViewChange: (center: LatLng, zoom: number) => void;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function makeHeliIcon(heli: Heli, selected: boolean): L.DivIcon {
  const meta = CATEGORY_META[heli.category];
  const size = selected ? 40 : 32;
  const glyphSize = Math.round(size * 0.58);
  const heading = heli.track ?? 0;
  const classes = ['heli-marker', selected ? 'is-selected' : '', heli.lost ? 'is-lost' : '']
    .filter(Boolean)
    .join(' ');

  const html = `
    <div class="${classes}" style="--cat:${meta.color};width:${size}px;height:${size}px">
      <span class="heli-disc"></span>
      <span class="heli-glyph" style="transform:rotate(${heading}deg)">
        <svg viewBox="0 0 24 24" width="${glyphSize}" height="${glyphSize}" aria-hidden="true">
          <path d="M12 3v3" stroke="#fff" stroke-width="1.7" stroke-linecap="round"/>
          <path d="M4 6h16" stroke="#fff" stroke-width="1.9" stroke-linecap="round"/>
          <path d="M12 8.2c2.2 0 3.6 1.8 3.6 4.2v2.6c0 1.6-1.2 2.8-2.6 2.8h-2c-1.4 0-2.6-1.2-2.6-2.8v-2.6c0-2.4 1.4-4.2 3.6-4.2Z" fill="#fff"/>
          <path d="M12 17.8V22" stroke="#fff" stroke-width="1.7" stroke-linecap="round"/>
          <path d="M10.2 22h3.6" stroke="#fff" stroke-width="1.7" stroke-linecap="round"/>
        </svg>
      </span>
    </div>`;

  return L.divIcon({
    className: 'heli-icon',
    html,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

function makeScanIcon(mode: LocationMode): L.DivIcon {
  return L.divIcon({
    className: 'scan-icon',
    html: `<div class="scan-marker ${mode}"><span class="scan-ring"></span><span class="scan-dot"></span></div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  });
}

function makeGpsDotIcon(): L.DivIcon {
  return L.divIcon({
    className: 'gps-dot-icon',
    html: '<div class="gps-dot"></div>',
    iconSize: [14, 14],
    iconAnchor: [7, 7],
  });
}

function makeConeLabelIcon(reason: 'descending' | 'signal-lost'): L.DivIcon {
  return L.divIcon({
    className: 'cone-label-icon',
    html: `<div class="cone-label"><span class="cone-label-title">Landing zone</span><span class="cone-label-sub">${reason === 'descending' ? 'Descending' : 'Signal lost'}</span></div>`,
    iconSize: [110, 36],
    iconAnchor: [55, 46],
  });
}

function makeConeArrowIcon(heading: number): L.DivIcon {
  return L.divIcon({
    className: 'cone-arrow-icon',
    html: `<div class="cone-arrow" style="transform:rotate(${heading}deg)"><svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><path d="M4 12 10 4l6 8" fill="none" stroke="#000" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><path d="M4 12 10 4l6 8" fill="none" stroke="#ffb020" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg></div>`,
    iconSize: [20, 20],
    iconAnchor: [10, 10],
  });
}

export function RadarMap({
  center,
  zoom,
  userPos,
  locationMode,
  helicopters,
  selectedId,
  mapMode,
  onSelect,
  onViewChange,
}: RadarMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const satelliteRef = useRef<L.TileLayer | null>(null);
  const satelliteLabelsRef = useRef<L.TileLayer | null>(null);
  const darkBaseRef = useRef<L.TileLayer | null>(null);
  const darkLabelsRef = useRef<L.TileLayer | null>(null);
  const attributionRef = useRef<L.Control.Attribution | null>(null);
  const trailsRef = useRef<L.LayerGroup | null>(null);
  const conesRef = useRef<L.LayerGroup | null>(null);
  const scanMarkerRef = useRef<L.Marker | null>(null);
  const gpsMarkerRef = useRef<L.Marker | null>(null);
  const markersRef = useRef<Map<string, L.Marker>>(new Map());
  const ignoreMoveRef = useRef(false);

  const centerRef = useRef(center);
  const zoomRef = useRef(zoom);
  const locationModeRef = useRef(locationMode);
  const onSelectRef = useRef(onSelect);
  const onViewChangeRef = useRef(onViewChange);

  centerRef.current = center;
  zoomRef.current = zoom;
  locationModeRef.current = locationMode;
  onSelectRef.current = onSelect;
  onViewChangeRef.current = onViewChange;

  // Create the map once.
  useEffect(() => {
    const container = containerRef.current;
    if (!container || mapRef.current) return;

    const map = L.map(container, {
      center: [centerRef.current.lat, centerRef.current.lng],
      zoom: zoomRef.current,
      zoomControl: false,
      attributionControl: false,
      minZoom: 3,
      maxZoom: 19,
      zoomSnap: 0.5,
      wheelPxPerZoomLevel: 100,
      worldCopyJump: true,
      preferCanvas: false,
    });
    mapRef.current = map;

    const createPane = (name: string, zIndex: number) => {
      const pane = map.createPane(name);
      pane.style.zIndex = String(zIndex);
      pane.style.pointerEvents = 'none';
    };
    createPane('labelsPane', 350);
    createPane('conesPane', 420);
    createPane('trailsPane', 430);
    createPane('helisPane', 600);
    createPane('userPane', 650);

    const satellite = L.tileLayer(SATELLITE_URL, {
      maxZoom: 19,
      maxNativeZoom: 19,
      className: 'satellite-tile',
    });
    const satelliteLabels = L.tileLayer(SATELLITE_LABELS_URL, {
      maxZoom: 19,
      maxNativeZoom: 19,
      opacity: 0.82,
      pane: 'labelsPane',
    });
    const darkBase = L.tileLayer(DARK_BASE_URL, {
      maxZoom: 19,
      maxNativeZoom: 19,
      className: 'dark-base-tile',
    });
    const darkLabels = L.tileLayer(DARK_LABELS_URL, {
      maxZoom: 19,
      maxNativeZoom: 19,
      opacity: 0.85,
      pane: 'labelsPane',
    });

    satellite.addTo(map);
    satelliteLabels.addTo(map);
    satelliteRef.current = satellite;
    satelliteLabelsRef.current = satelliteLabels;
    darkBaseRef.current = darkBase;
    darkLabelsRef.current = darkLabels;

    const attribution = L.control.attribution({ position: 'bottomleft', prefix: false }).addTo(map);
    attribution.addAttribution('© Esri, Maxar');
    attributionRef.current = attribution;

    trailsRef.current = L.layerGroup().addTo(map);
    conesRef.current = L.layerGroup().addTo(map);

    const scanMarker = L.marker([centerRef.current.lat, centerRef.current.lng], {
      icon: makeScanIcon(locationModeRef.current),
      pane: 'userPane',
      interactive: false,
      keyboard: false,
    }).addTo(map);
    scanMarkerRef.current = scanMarker;

    gpsMarkerRef.current = L.marker([0, 0], {
      icon: makeGpsDotIcon(),
      pane: 'userPane',
      interactive: false,
      keyboard: false,
    });

    map.on('click', () => {
      onSelectRef.current(null);
    });

    map.on('moveend', () => {
      if (ignoreMoveRef.current) {
        ignoreMoveRef.current = false;
        return;
      }
      const next = map.getCenter();
      onViewChangeRef.current({ lat: next.lat, lng: next.lng }, map.getZoom());
    });

    const resizeObserver = new ResizeObserver(() => {
      map.invalidateSize();
    });
    resizeObserver.observe(container);
    window.setTimeout(() => map.invalidateSize(), 0);

    return () => {
      resizeObserver.disconnect();
      map.remove();
      mapRef.current = null;
      satelliteRef.current = null;
      satelliteLabelsRef.current = null;
      darkBaseRef.current = null;
      darkLabelsRef.current = null;
      attributionRef.current = null;
      trailsRef.current = null;
      conesRef.current = null;
      scanMarkerRef.current = null;
      gpsMarkerRef.current = null;
      markersRef.current.clear();
      ignoreMoveRef.current = false;
    };
  }, []);

  // Follow the scan center / requested zoom.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const current = map.getCenter();
    const currentZoom = map.getZoom();
    const moved = distanceKm({ lat: current.lat, lng: current.lng }, center) > 0.02;
    if (!moved && Math.abs(currentZoom - zoom) < 0.01) return;

    ignoreMoveRef.current = true;
    map.setView([center.lat, center.lng], zoom, { animate: true, duration: 0.45 });
    const timer = window.setTimeout(() => {
      ignoreMoveRef.current = false;
    }, 800);
    return () => window.clearTimeout(timer);
  }, [center.lat, center.lng, zoom]);

  // Satellite imagery vs. a clean dark map.
  useEffect(() => {
    const map = mapRef.current;
    const satellite = satelliteRef.current;
    const satelliteLabels = satelliteLabelsRef.current;
    const darkBase = darkBaseRef.current;
    const darkLabels = darkLabelsRef.current;
    if (!map || !satellite || !satelliteLabels || !darkBase || !darkLabels) return;

    for (const layer of [satellite, satelliteLabels, darkBase, darkLabels]) {
      if (map.hasLayer(layer)) map.removeLayer(layer);
    }

    if (mapMode === 'satellite') {
      satellite.addTo(map);
      satelliteLabels.addTo(map);
    } else {
      darkBase.addTo(map);
      darkLabels.addTo(map);
    }

    const attribution = attributionRef.current;
    if (attribution) {
      attribution.removeAttribution('© Esri, Maxar');
      attribution.removeAttribution('© Esri');
      attribution.addAttribution(mapMode === 'satellite' ? '© Esri, Maxar' : '© Esri');
    }
  }, [mapMode]);

  // Scan center marker and optional GPS dot when the user panned away.
  useEffect(() => {
    const map = mapRef.current;
    const scanMarker = scanMarkerRef.current;
    const gpsMarker = gpsMarkerRef.current;
    if (!map || !scanMarker || !gpsMarker) return;

    scanMarker.setLatLng([center.lat, center.lng]);
    scanMarker.setIcon(makeScanIcon(locationMode));

    if (userPos && distanceKm(userPos, center) > 0.08) {
      gpsMarker.setLatLng([userPos.lat, userPos.lng]);
      if (!map.hasLayer(gpsMarker)) gpsMarker.addTo(map);
    } else if (map.hasLayer(gpsMarker)) {
      map.removeLayer(gpsMarker);
    }
  }, [center.lat, center.lng, locationMode, userPos]);

  // Helicopter markers, breadcrumb trails and landing-zone cones.
  useEffect(() => {
    const map = mapRef.current;
    const trails = trailsRef.current;
    const cones = conesRef.current;
    if (!map || !trails || !cones) return;

    const activeIds = new Set(helicopters.map((heli) => heli.id));
    for (const [id, marker] of markersRef.current) {
      if (!activeIds.has(id)) {
        map.removeLayer(marker);
        markersRef.current.delete(id);
      }
    }

    trails.clearLayers();
    cones.clearLayers();

    for (const heli of helicopters) {
      const selected = heli.id === selectedId;
      const meta = CATEGORY_META[heli.category];
      const icon = makeHeliIcon(heli, selected);
      let marker = markersRef.current.get(heli.id);

      if (!marker) {
        marker = L.marker([heli.lat, heli.lon], {
          icon,
          pane: 'helisPane',
          zIndexOffset: selected ? 1000 : 0,
          keyboard: false,
          riseOnHover: true,
        });
        marker.on('click', (event) => {
          L.DomEvent.stopPropagation(event);
          onSelectRef.current(heli.id);
        });
        marker.addTo(map);
        markersRef.current.set(heli.id, marker);
      } else {
        marker.setLatLng([heli.lat, heli.lon]);
        marker.setIcon(icon);
        marker.setZIndexOffset(selected ? 1000 : 0);
      }

      const lostLabel = heli.lost ? ' · Signal lost' : '';
      marker.bindTooltip(
        `<div class="tip-callsign">${escapeHtml(heli.callsign)}</div><div class="tip-meta">${escapeHtml(meta.shortLabel)} · ${escapeHtml(formatAltitude(heli.altitudeFt).ft)}${lostLabel}</div>`,
        {
          direction: 'top',
          offset: [0, -(selected ? 28 : 22)],
          className: 'heli-tooltip',
          opacity: 1,
        },
      );

      if (heli.trail.length >= 2) {
        const points = heli.trail.slice(-24);
        L.polyline(points, {
          pane: 'trailsPane',
          color: meta.color,
          weight: 1.6,
          opacity: heli.lost ? 0.28 : 0.5,
          interactive: false,
          lineCap: 'round',
        }).addTo(trails);
      }

      if (heli.landingCone) {
        const cone = heli.landingCone;
        L.polygon(cone.polygon, {
          pane: 'conesPane',
          color: '#ffb020',
          weight: selected ? 2.8 : 2.2,
          opacity: 0.9,
          fillColor: '#ffb020',
          fillOpacity: selected ? 0.14 : 0.08,
          dashArray: '8 7',
          lineCap: 'round',
          lineJoin: 'round',
          interactive: false,
          className: 'lz-cone',
        }).addTo(cones);

        L.polyline(cone.centerline, {
          pane: 'conesPane',
          color: '#ffb020',
          weight: 1.2,
          opacity: 0.7,
          dashArray: '2 6',
          interactive: false,
        }).addTo(cones);

        L.marker([cone.labelPos.lat, cone.labelPos.lng], {
          icon: makeConeLabelIcon(cone.reason),
          pane: 'conesPane',
          interactive: false,
          keyboard: false,
        }).addTo(cones);

        L.marker([cone.endPos.lat, cone.endPos.lng], {
          icon: makeConeArrowIcon(cone.heading),
          pane: 'conesPane',
          interactive: false,
          keyboard: false,
        }).addTo(cones);
      }
    }
  }, [helicopters, selectedId]);

  return <div ref={containerRef} className="radar-map" aria-label="Live helicopter map" />;
}
