// Pure geographic math. No React, no side effects — easy to reason about and test.

export type LatLng = { lat: number; lon: number };

const toRad = (deg: number) => (deg * Math.PI) / 180;
const toDeg = (rad: number) => (rad * 180) / Math.PI;

const EARTH_RADIUS_M = 6_371_000;

/** Great-circle distance between two points, in meters (haversine). */
export function distanceMeters(a: LatLng, b: LatLng): number {
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);

  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(h));
}

/**
 * Initial bearing from `a` to `b`, in degrees clockwise from true north (0–360).
 * This is the "point straight at it" direction.
 */
export function bearingDegrees(a: LatLng, b: LatLng): number {
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const dLon = toRad(b.lon - a.lon);

  const y = Math.sin(dLon) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);

  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

/** Human-friendly distance string. */
export function formatDistance(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(meters < 10000 ? 2 : 1)} km`;
}

/**
 * Approximate local meters-per-degree, used for cheap planar projection of a
 * route polyline near the user. Good enough at the scale of a few hundred meters.
 */
function metersPerDegree(lat: number): { mPerLat: number; mPerLon: number } {
  const latRad = toRad(lat);
  return {
    mPerLat: 111_132.92 - 559.82 * Math.cos(2 * latRad),
    mPerLon: 111_412.84 * Math.cos(latRad),
  };
}

/**
 * Project a point onto a line segment (all in local meters) and return the
 * closest point plus how far along the segment it is (0..1) and the distance to it.
 */
function projectOntoSegment(
  p: { x: number; y: number },
  s1: { x: number; y: number },
  s2: { x: number; y: number }
) {
  const dx = s2.x - s1.x;
  const dy = s2.y - s1.y;
  const lenSq = dx * dx + dy * dy;
  let t = lenSq === 0 ? 0 : ((p.x - s1.x) * dx + (p.y - s1.y) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  const cx = s1.x + t * dx;
  const cy = s1.y + t * dy;
  const dist = Math.hypot(p.x - cx, p.y - cy);
  return { t, cx, cy, dist };
}

/**
 * "Guide the road" direction.
 *
 * Given the user's position and a walking route (ordered polyline), find the
 * point on the route nearest the user, then look `lookAheadM` meters further
 * along the route and return the bearing toward that look-ahead point. Because
 * we follow the polyline, the arrow naturally swings as the road turns a corner.
 *
 * Returns null if the route is empty.
 */
export function routeGuidanceBearing(
  user: LatLng,
  route: LatLng[],
  lookAheadM = 25
): number | null {
  if (route.length === 0) return null;
  if (route.length === 1) return bearingDegrees(user, route[0]);

  const { mPerLat, mPerLon } = metersPerDegree(user.lat);
  // Project every point into a local planar frame centered on the user.
  const toXY = (pt: LatLng) => ({
    x: (pt.lon - user.lon) * mPerLon,
    y: (pt.lat - user.lat) * mPerLat,
  });
  const xy = route.map(toXY);
  const userXY = { x: 0, y: 0 };

  // 1. Find the segment whose projection is closest to the user.
  let best = { seg: 0, t: 0, dist: Infinity, cx: 0, cy: 0 };
  for (let i = 0; i < xy.length - 1; i++) {
    const proj = projectOntoSegment(userXY, xy[i], xy[i + 1]);
    if (proj.dist < best.dist) {
      best = { seg: i, t: proj.t, dist: proj.dist, cx: proj.cx, cy: proj.cy };
    }
  }

  // 2. Walk forward `lookAheadM` along the polyline from that closest point.
  let remaining = lookAheadM;
  let cur = { x: best.cx, y: best.cy };
  let targetXY = xy[xy.length - 1]; // default: end of route
  for (let i = best.seg + 1; i < xy.length; i++) {
    const next = xy[i];
    const segLen = Math.hypot(next.x - cur.x, next.y - cur.y);
    if (segLen >= remaining) {
      const f = remaining / segLen;
      targetXY = { x: cur.x + (next.x - cur.x) * f, y: cur.y + (next.y - cur.y) * f };
      break;
    }
    remaining -= segLen;
    cur = next;
    targetXY = next;
  }

  // 3. Bearing from user (origin) to the look-ahead point in the planar frame.
  //    atan2(east, north) gives clockwise-from-north, matching bearingDegrees.
  return (toDeg(Math.atan2(targetXY.x, targetXY.y)) + 360) % 360;
}
