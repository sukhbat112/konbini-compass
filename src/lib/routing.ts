// Fetches a walking route from the user to a destination, used by "guide the
// road" mode. Uses the public FOSSGIS OSRM foot router — no API key required.
//
// NOTE: the public demo server is fine for development and personal use, but
// asks you not to hammer it. For production, run your own OSRM/Valhalla, or
// swap in a keyed provider (Mapbox / OpenRouteService) here — the rest of the
// app only depends on the returned LatLng[] polyline.

import { LatLng } from './geo';

const OSRM_FOOT = 'https://routing.openstreetmap.de/routed-foot/route/v1/foot';

export type WalkingRoute = {
  polyline: LatLng[]; // ordered points from user to destination
  distanceM: number; // total walking distance along roads
};

/**
 * Request a walking route. Returns null if no route could be found.
 * Coordinates in OSRM are `lon,lat` (note the order).
 */
export async function fetchWalkingRoute(
  from: LatLng,
  to: LatLng
): Promise<WalkingRoute | null> {
  const coords = `${from.lon},${from.lat};${to.lon},${to.lat}`;
  const url = `${OSRM_FOOT}/${coords}?overview=full&geometries=geojson`;

  const res = await fetch(url);
  if (!res.ok) throw new Error(`Routing ${res.status}`);
  const json = (await res.json()) as {
    code: string;
    routes?: {
      distance: number;
      geometry: { coordinates: [number, number][] };
    }[];
  };

  if (json.code !== 'Ok' || !json.routes?.length) return null;

  const route = json.routes[0];
  const polyline = route.geometry.coordinates.map(
    ([lon, lat]): LatLng => ({ lat, lon })
  );
  return { polyline, distanceM: route.distance };
}
