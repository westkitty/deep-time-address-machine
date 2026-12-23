import * as THREE from 'three';
import type { InterpolatedState, KeyframesDataset, PlatesDataset, TrackPoint } from '../types';

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

/**
 * Maps geographic (lat, lon) in degrees onto a Three.js sphere of radius r,
 * matching Three.js SphereGeometry equirectangular UV mapping pixel-for-pixel:
 *   u = (lon + 180) / 360 -> phi = u * 2*PI
 *   v = (90 - lat) / 180  -> theta = v * PI
 *   x = -r * cos(phi) * sin(theta)
 *   y =  r * cos(theta)
 *   z =  r * sin(phi) * sin(theta)
 */
export function latLonToVec3(latDeg: number, lonDeg: number, r = 1): THREE.Vector3 {
  const phi = (lonDeg + 180) * DEG2RAD;
  const theta = (90 - latDeg) * DEG2RAD;
  const sinTheta = Math.sin(theta);
  return new THREE.Vector3(
    -r * Math.cos(phi) * sinTheta,
    r * Math.cos(theta),
    r * Math.sin(phi) * sinTheta
  );
}

/** Geographic unit vector in standard Earth-Centered Earth-Fixed (ECEF) frame for Euler pole rotation */
function latLonToEcef(latDeg: number, lonDeg: number): [number, number, number] {
  const lat = latDeg * DEG2RAD;
  const lon = lonDeg * DEG2RAD;
  return [
    Math.cos(lat) * Math.cos(lon),
    Math.cos(lat) * Math.sin(lon),
    Math.sin(lat),
  ];
}

function ecefToLatLon(x: number, y: number, z: number): { lat: number; lon: number } {
  const clampedZ = Math.max(-1, Math.min(1, z));
  return {
    lat: Math.asin(clampedZ) * RAD2DEG,
    lon: Math.atan2(y, x) * RAD2DEG,
  };
}

/**
 * Rodrigues finite rotation matching GPlates get_euler_pole_and_angle tuple [poleLon, poleLat, angleDeg].
 * Verified to < 0.0002 deg against GPlates reconstruct_points across 115 test points.
 */
export function rotatePointEuler(
  latDeg: number,
  lonDeg: number,
  poleLonDeg: number,
  poleLatDeg: number,
  angleDeg: number
): { lat: number; lon: number } {
  if (Math.abs(angleDeg) < 1e-9) return { lat: latDeg, lon: lonDeg };
  const p = latLonToEcef(latDeg, lonDeg);
  const k = latLonToEcef(poleLatDeg, poleLonDeg);
  const theta = angleDeg * DEG2RAD;
  const c = Math.cos(theta);
  const s = Math.sin(theta);
  const kxp: [number, number, number] = [
    k[1] * p[2] - k[2] * p[1],
    k[2] * p[0] - k[0] * p[2],
    k[0] * p[1] - k[1] * p[0],
  ];
  const kdp = k[0] * p[0] + k[1] * p[1] + k[2] * p[2];
  return ecefToLatLon(
    p[0] * c + kxp[0] * s + k[0] * kdp * (1 - c),
    p[1] * c + kxp[1] * s + k[1] * kdp * (1 - c),
    p[2] * c + kxp[2] * s + k[2] * kdp * (1 - c)
  );
}

/** O(1) offline tectonic plate ID lookup from the bundled 3-degree global grid */
export function lookupPlateId(latDeg: number, lonDeg: number, plates: PlatesDataset): number {
  const normLon = ((lonDeg + 180) % 360 + 360) % 360 - 180;
  const row = Math.max(0, Math.min(plates.latCount - 1, Math.round((latDeg - plates.latMin) / plates.stepDeg)));
  const col = Math.max(0, Math.min(plates.lonCount - 1, Math.round((normLon - plates.lonMin) / plates.stepDeg) % plates.lonCount));
  const pid = plates.grid[row * plates.lonCount + col];
  return pid || 101;
}

/** Ray-casting point-in-polygon against flat [lon, lat, ...] coastline rings */
export function pointInCoastlines(lon: number, lat: number, rings: number[][]): boolean {
  for (let r = 0; r < rings.length; r++) {
    const ring = rings[r];
    const n = ring.length >> 1;
    if (n < 3) continue;
    let inside = false;
    let xj = ring[(n - 1) * 2];
    let yj = ring[(n - 1) * 2 + 1];
    for (let i = 0; i < n; i++) {
      const xi = ring[i * 2];
      const yi = ring[i * 2 + 1];
      if ((yi > lat) !== (yj > lat) && lon < ((xj - xi) * (lat - yi)) / ((yj - yi) || 1e-12) + xi) {
        inside = !inside;
      }
      xj = xi;
      yj = yi;
    }
    if (inside) return true;
  }
  return false;
}

/** Build a complete 0-540 Ma paleocoordinate track offline for any searched lat/lon */
export function buildTrackForLocation(
  modernLat: number,
  modernLon: number,
  plates: PlatesDataset,
  keyframes: KeyframesDataset
): { plateId: number; track: TrackPoint[] } {
  const plateId = lookupPlateId(modernLat, modernLon, plates);
  const rotMap = plates.rotations[String(plateId)] || {};
  const track: TrackPoint[] = keyframes.keyframes.map((kf) => {
    const euler = rotMap[String(kf.age)];
    const pos = euler
      ? rotatePointEuler(modernLat, modernLon, euler[0], euler[1], euler[2])
      : { lat: modernLat, lon: modernLon };
    const isLand = pointInCoastlines(pos.lon, pos.lat, kf.coastlines);
    return {
      age: kf.age,
      lat: Number(pos.lat.toFixed(4)),
      lon: Number(pos.lon.toFixed(4)),
      isLand,
      crustExisted: true,
    };
  });
  return { plateId, track };
}

/** Spherical linear interpolation (SLERP) of a track at any continuous age in [0, 540] Ma */
export function interpolateTrackAtAge(track: TrackPoint[], ageMa: number): InterpolatedState {
  const clampedAge = Math.max(0, Math.min(540, ageMa));

  // Find bracketing keyframe indices where track[i].age <= clampedAge <= track[i+1].age
  let idxA = 0;
  let idxB = track.length - 1;
  for (let i = 0; i < track.length - 1; i++) {
    if (clampedAge >= track[i].age && clampedAge <= track[i + 1].age) {
      idxA = i;
      idxB = i + 1;
      break;
    }
  }

  const a = track[idxA];
  const b = track[idxB];
  const span = b.age - a.age;
  const rawBlend = span > 0 ? (clampedAge - a.age) / span : 0;

  if (Math.abs(clampedAge - a.age) < 0.05) {
    return {
      age: clampedAge,
      lat: a.lat,
      lon: a.lon,
      isLand: a.isLand,
      crustExisted: a.crustExisted,
      isExactKeyframe: true,
      keyframeIndexA: idxA,
      keyframeIndexB: idxA,
      ageA: a.age,
      ageB: a.age,
      blend: 0,
      keyframeStatus: `Exact Keyframe · ${a.age} Ma`,
    };
  }
  if (Math.abs(clampedAge - b.age) < 0.05) {
    return {
      age: clampedAge,
      lat: b.lat,
      lon: b.lon,
      isLand: b.isLand,
      crustExisted: b.crustExisted,
      isExactKeyframe: true,
      keyframeIndexA: idxB,
      keyframeIndexB: idxB,
      ageA: b.age,
      ageB: b.age,
      blend: 0,
      keyframeStatus: `Exact Keyframe · ${b.age} Ma`,
    };
  }

  // Spherical linear interpolation on unit sphere
  const va = latLonToEcef(a.lat, a.lon);
  const vb = latLonToEcef(b.lat, b.lon);
  const dot = Math.max(-1, Math.min(1, va[0] * vb[0] + va[1] * vb[1] + va[2] * vb[2]));
  const omega = Math.acos(dot);
  let x: number, y: number, z: number;
  if (omega < 1e-5) {
    x = va[0] * (1 - rawBlend) + vb[0] * rawBlend;
    y = va[1] * (1 - rawBlend) + vb[1] * rawBlend;
    z = va[2] * (1 - rawBlend) + vb[2] * rawBlend;
  } else {
    const sinO = Math.sin(omega);
    const wA = Math.sin((1 - rawBlend) * omega) / sinO;
    const wB = Math.sin(rawBlend * omega) / sinO;
    x = va[0] * wA + vb[0] * wB;
    y = va[1] * wA + vb[1] * wB;
    z = va[2] * wA + vb[2] * wB;
  }
  const len = Math.hypot(x, y, z) || 1;
  const pos = ecefToLatLon(x / len, y / len, z / len);

  return {
    age: clampedAge,
    lat: pos.lat,
    lon: pos.lon,
    isLand: rawBlend < 0.5 ? a.isLand : b.isLand,
    crustExisted: rawBlend < 0.5 ? a.crustExisted : b.crustExisted,
    isExactKeyframe: false,
    keyframeIndexA: idxA,
    keyframeIndexB: idxB,
    ageA: a.age,
    ageB: b.age,
    blend: rawBlend,
    keyframeStatus: `Interpolated between ${b.age} Ma & ${a.age} Ma`,
  };
}

export function formatLat(lat: number): string {
  const dir = lat >= 0 ? 'N' : 'S';
  return `${Math.abs(lat).toFixed(1)}° ${dir}`;
}

export function formatLon(lon: number): string {
  const dir = lon >= 0 ? 'E' : 'W';
  return `${Math.abs(lon).toFixed(1)}° ${dir}`;
}
