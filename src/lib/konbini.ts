// Fetches nearby convenience stores from OpenStreetMap via the Overpass API.
// No API key required. Japan coverage for konbini is excellent.

import { LatLng, distanceMeters } from './geo';

export type KonbiniBrand =
  | 'Seven-Eleven'
  | 'FamilyMart'
  | 'Lawson'
  | 'Ministop'
  | 'Daily Yamazaki'
  | 'NewDays'
  | 'Seicomart'
  | 'Other';

export type Konbini = {
  id: number;
  name: string;
  brand: KonbiniBrand;
  location: LatLng;
  distanceM: number; // filled in relative to the user when we query
};

// All brands we offer as filters. "Other" catches anything tagged
// shop=convenience that we can't confidently map to a known chain.
export const ALL_BRANDS: KonbiniBrand[] = [
  'Seven-Eleven',
  'FamilyMart',
  'Lawson',
  'Ministop',
  'Daily Yamazaki',
  'NewDays',
  'Seicomart',
  'Other',
];

// Map the messy free-text OSM name/brand tags onto our tidy enum.
function classifyBrand(tags: Record<string, string>): KonbiniBrand {
  const haystack = `${tags.brand ?? ''} ${tags['brand:en'] ?? ''} ${
    tags.name ?? ''
  } ${tags['name:en'] ?? ''}`.toLowerCase();

  if (/(seven|7-eleven|7\s*eleven|セブン)/.test(haystack)) return 'Seven-Eleven';
  if (/(family\s*mart|ファミ)/.test(haystack)) return 'FamilyMart';
  if (/(lawson|ローソン)/.test(haystack)) return 'Lawson';
  if (/(ministop|ミニストップ)/.test(haystack)) return 'Ministop';
  if (/(daily\s*yamazaki|デイリーヤマザキ|yamazaki)/.test(haystack)) return 'Daily Yamazaki';
  if (/(newdays|new\s*days|ニューデイズ)/.test(haystack)) return 'NewDays';
  if (/(seicomart|seico\s*mart|セイコーマート)/.test(haystack)) return 'Seicomart';
  return 'Other';
}

// Public Overpass endpoints. We try them in order if one is busy/down.
const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];

type OverpassElement = {
  type: 'node' | 'way' | 'relation';
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
};

/**
 * Query convenience stores within `radiusM` of the user. Results are tagged
 * with brand and distance, and sorted nearest-first.
 */
export async function fetchNearbyKonbini(
  user: LatLng,
  radiusM = 2000
): Promise<Konbini[]> {
  // `nwr` = nodes, ways and relations. `out center` gives us a single
  // coordinate even for store buildings mapped as polygons.
  const query = `
    [out:json][timeout:25];
    nwr(around:${radiusM},${user.lat},${user.lon})[shop=convenience];
    out center tags;
  `.trim();

  let lastError: unknown;
  for (const endpoint of OVERPASS_ENDPOINTS) {
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: `data=${encodeURIComponent(query)}`,
      });
      if (!res.ok) throw new Error(`Overpass ${res.status}`);
      const json = (await res.json()) as { elements: OverpassElement[] };

      const list: Konbini[] = json.elements
        .map((el): Konbini | null => {
          const lat = el.lat ?? el.center?.lat;
          const lon = el.lon ?? el.center?.lon;
          if (lat == null || lon == null) return null;
          const tags = el.tags ?? {};
          const location = { lat, lon };
          return {
            id: el.id,
            name: tags['name:en'] || tags.name || classifyBrand(tags),
            brand: classifyBrand(tags),
            location,
            distanceM: distanceMeters(user, location),
          };
        })
        .filter((k): k is Konbini => k !== null)
        .sort((a, b) => a.distanceM - b.distanceM);

      return list;
    } catch (err) {
      lastError = err;
      // try the next mirror
    }
  }
  throw lastError ?? new Error('All Overpass endpoints failed');
}
