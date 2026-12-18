import type { LandingCone, LatLng } from '../types';

const EARTH_RADIUS_KM = 6371.0088;
const DEG = Math.PI / 180;

export function toRad(deg: number): number {
  return deg * DEG;
}

export function toDeg(rad: number): number {
  return rad / DEG;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function normalizeBearing(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

/** Smallest absolute angle between two bearings, in degrees (0..180). */
export function angleDiff(a: number, b: number): number {
  const diff = Math.abs(normalizeBearing(a) - normalizeBearing(b));
  return diff > 180 ? 360 - diff : diff;
}

export function distanceKm(a: LatLng, b: LatLng): number {
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const dLat = lat2 - lat1;
  const dLon = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Initial bearing from a to b, clockwise from true north. */
export function bearing(a: LatLng, b: LatLng): number {
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const dLon = toRad(b.lng - a.lng);
  const y = Math.sin(dLon) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);
  return normalizeBearing(toDeg(Math.atan2(y, x)));
}

export function destinationPoint(origin: LatLng, bearingDeg: number, distKm: number): LatLng {
  const angular = distKm / EARTH_RADIUS_KM;
  const brng = toRad(bearingDeg);
  const lat1 = toRad(origin.lat);
  const lon1 = toRad(origin.lng);
  const lat2 = Math.asin(
    Math.sin(lat1) * Math.cos(angular) + Math.cos(lat1) * Math.sin(angular) * Math.cos(brng),
  );
  const lon2 =
    lon1 +
    Math.atan2(
      Math.sin(brng) * Math.sin(angular) * Math.cos(lat1),
      Math.cos(angular) - Math.sin(lat1) * Math.sin(lat2),
    );
  return { lat: toDeg(lat2), lng: ((toDeg(lon2) + 540) % 360) - 180 };
}

export function isValidLatLng(value: LatLng): boolean {
  return (
    Number.isFinite(value.lat) &&
    Number.isFinite(value.lng) &&
    value.lat >= -90 &&
    value.lat <= 90 &&
    value.lng >= -180 &&
    value.lng <= 180
  );
}

/** Parse "48.804, 8.319" or "48.804 8.319" into a coordinate pair. */
export function parseCoordinates(input: string): LatLng | null {
  const match = input
    .trim()
    .match(/^(-?\d{1,2}(?:\.\d+)?)\s*[,;\s]\s*(-?\d{1,3}(?:\.\d+)?)$/);
  if (!match) return null;
  const lat = Number(match[1]);
  const lng = Number(match[2]);
  const point = { lat, lng };
  return isValidLatLng(point) ? point : null;
}

export function formatCoords(point: LatLng): string {
  const lat = `${Math.abs(point.lat).toFixed(3)}°${point.lat >= 0 ? 'N' : 'S'}`;
  const lng = `${Math.abs(point.lng).toFixed(3)}°${point.lng >= 0 ? 'E' : 'W'}`;
  return `${lat} ${lng}`;
}

export const LZ_CONE_MIN_KM = 0.5;
export const LZ_CONE_MAX_KM = 2.5;
export const LZ_CONE_HALF_ANGLE_DEG = 15;

/**
 * Build a truncated sector from 500 m to 2.5 km ahead of the last known position.
 * The polygon is a ring segment, so the near edge starts at 500 m.
 */
export function computeLandingCone(
  origin: LatLng,
  heading: number,
  reason: LandingCone['reason'],
): LandingCone {
  const h = normalizeBearing(heading);
  const arcSteps = 10;
  const polygon: [number, number][] = [];

  for (let i = 0; i <= arcSteps; i += 1) {
    const angle = h - LZ_CONE_HALF_ANGLE_DEG + (i / arcSteps) * LZ_CONE_HALF_ANGLE_DEG * 2;
    const p = destinationPoint(origin, angle, LZ_CONE_MAX_KM);
    polygon.push([p.lat, p.lng]);
  }
  for (let i = arcSteps; i >= 0; i -= 1) {
    const angle = h - LZ_CONE_HALF_ANGLE_DEG + (i / arcSteps) * LZ_CONE_HALF_ANGLE_DEG * 2;
    const p = destinationPoint(origin, angle, LZ_CONE_MIN_KM);
    polygon.push([p.lat, p.lng]);
  }

  const near = destinationPoint(origin, h, LZ_CONE_MIN_KM);
  const far = destinationPoint(origin, h, LZ_CONE_MAX_KM);

  return {
    reason,
    heading: h,
    origin,
    polygon,
    centerline: [
      [near.lat, near.lng],
      [far.lat, far.lng],
    ],
    // The label sits at the far end; its icon anchor lifts it above the arrow
    // so it stays readable even when the whole cone is only a few pixels wide.
    labelPos: far,
    endPos: far,
  };
}
