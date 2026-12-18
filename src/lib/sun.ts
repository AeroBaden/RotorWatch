import type { Heli, LatLng } from '../types';
import { angleDiff, bearing, clamp, distanceKm, normalizeBearing, toDeg, toRad } from './geo';

export interface SunPosition {
  /** Degrees clockwise from true north. */
  azimuth: number;
  /** Degrees above the horizon (negative below). */
  elevation: number;
}

/**
 * NOAA solar position calculation. Accurate to a fraction of a degree for
 * spotting purposes; no external ephemeris is needed.
 */
export function getSunPosition(date: Date, lat: number, lon: number): SunPosition {
  const jd = date.getTime() / 86_400_000 + 2_440_587.5;
  const t = (jd - 2_451_545) / 36_525;

  const l0 = ((280.46646 + t * (36_000.76983 + t * 0.0003032)) % 360 + 360) % 360;
  const m = 357.52911 + t * (35_999.05029 - 0.0001537 * t);
  const e = 0.016708634 - t * (0.000042037 + 0.0000001267 * t);
  const c =
    Math.sin(toRad(m)) * (1.914602 - t * (0.004817 + 0.000014 * t)) +
    Math.sin(toRad(2 * m)) * (0.019993 - 0.000101 * t) +
    Math.sin(toRad(3 * m)) * 0.000289;
  const trueLong = l0 + c;
  const omega = 125.04 - 1934.136 * t;
  const lambda = trueLong - 0.00569 - 0.00478 * Math.sin(toRad(omega));
  const epsilon0 =
    23 + (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60;
  const epsilon = epsilon0 + 0.00256 * Math.cos(toRad(omega));
  const decl = Math.asin(Math.sin(toRad(epsilon)) * Math.sin(toRad(lambda)));

  const y = Math.tan(toRad(epsilon) / 2) ** 2;
  const eqTime =
    4 *
    toDeg(
      y * Math.sin(2 * toRad(l0)) -
        2 * e * Math.sin(toRad(m)) +
        4 * e * y * Math.sin(toRad(m)) * Math.cos(2 * toRad(l0)) -
        0.5 * y * y * Math.sin(4 * toRad(l0)) -
        1.25 * e * e * Math.sin(2 * toRad(m)),
    );

  const utcMinutes =
    date.getUTCHours() * 60 +
    date.getUTCMinutes() +
    date.getUTCSeconds() / 60 +
    date.getUTCMilliseconds() / 60_000;
  const trueSolarTime = (((utcMinutes + eqTime + 4 * lon) % 1440) + 1440) % 1440;
  let hourAngle = trueSolarTime / 4 - 180;
  if (hourAngle < -180) hourAngle += 360;
  if (hourAngle > 180) hourAngle -= 360;

  const latRad = toRad(lat);
  const cosZenith = clamp(
    Math.sin(latRad) * Math.sin(decl) +
      Math.cos(latRad) * Math.cos(decl) * Math.cos(toRad(hourAngle)),
    -1,
    1,
  );
  const zenith = Math.acos(cosZenith);
  const elevation = 90 - toDeg(zenith);

  const azimuth = normalizeBearing(
    toDeg(
      Math.atan2(
        Math.sin(toRad(hourAngle)),
        Math.cos(toRad(hourAngle)) * Math.sin(latRad) - Math.tan(decl) * Math.cos(latRad),
      ),
    ) + 180,
  );

  return { azimuth, elevation };
}

export interface SunGlareInfo {
  active: boolean;
  sunAzimuth: number;
  sunElevation: number;
  bearing: number;
  delta: number;
  approaching: boolean;
}

/**
 * Sun-glare risk: the helicopter sits within 20 degrees of the Sun's azimuth
 * and is closing on the user (heading toward the user or reducing distance).
 * The Sun must also be above the horizon.
 */
export function getSunGlare(heli: Heli, user: LatLng, date: Date): SunGlareInfo {
  const sun = getSunPosition(date, user.lat, user.lng);
  const aircraftPoint = { lat: heli.lat, lng: heli.lon };
  const dist = distanceKm(user, aircraftPoint);
  const bearingToAircraft = dist > 0.02 ? bearing(user, aircraftPoint) : 0;
  const delta = angleDiff(bearingToAircraft, sun.azimuth);

  const bearingFromAircraftToUser = bearing(aircraftPoint, user);
  const headingTowardUser =
    heli.track !== null &&
    (heli.groundSpeedKt ?? 0) > 5 &&
    angleDiff(heli.track, bearingFromAircraftToUser) <= 75;

  let closing = false;
  if (heli.trail.length >= 2) {
    const prev = heli.trail[heli.trail.length - 2];
    const prevDist = distanceKm({ lat: prev[0], lng: prev[1] }, user);
    closing = prevDist - dist > 0.03;
  }

  const approaching = headingTowardUser || closing;
  const active = sun.elevation > -0.833 && delta <= 20 && approaching && dist > 0.05;

  return {
    active,
    sunAzimuth: sun.azimuth,
    sunElevation: sun.elevation,
    bearing: bearingToAircraft,
    delta,
    approaching,
  };
}
