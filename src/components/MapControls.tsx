import type { MapMode } from '../types';
import { LocateIcon, MinusIcon, MoonIcon, PlusIcon, SatelliteIcon } from './Icons';

interface MapControlsProps {
  mapMode: MapMode;
  followUser: boolean;
  onMapModeChange: (mode: MapMode) => void;
  onLocate: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
}

export function MapControls({
  mapMode,
  followUser,
  onMapModeChange,
  onLocate,
  onZoomIn,
  onZoomOut,
}: MapControlsProps) {
  return (
    <div className="map-controls">
      <div className="style-toggle" role="group" aria-label="Map style">
        <button
          type="button"
          className={mapMode === 'satellite' ? 'is-active' : ''}
          onClick={() => onMapModeChange('satellite')}
          aria-label="Satellite map"
          aria-pressed={mapMode === 'satellite'}
          title="Satellite"
        >
          <SatelliteIcon size={17} />
        </button>
        <button
          type="button"
          className={mapMode === 'dark' ? 'is-active' : ''}
          onClick={() => onMapModeChange('dark')}
          aria-label="Dark map"
          aria-pressed={mapMode === 'dark'}
          title="Dark map"
        >
          <MoonIcon size={17} />
        </button>
      </div>

      <div className="zoom-pill">
        <button
          type="button"
          className={`map-btn locate ${followUser ? 'is-following' : ''}`}
          onClick={onLocate}
          aria-label="Center on my position"
          title="Center on my position"
        >
          <LocateIcon size={19} />
        </button>
        <span className="divider" aria-hidden="true" />
        <button type="button" className="map-btn" onClick={onZoomIn} aria-label="Zoom in" title="Zoom in">
          <PlusIcon size={19} />
        </button>
        <span className="divider" aria-hidden="true" />
        <button type="button" className="map-btn" onClick={onZoomOut} aria-label="Zoom out" title="Zoom out">
          <MinusIcon size={19} />
        </button>
      </div>
    </div>
  );
}
