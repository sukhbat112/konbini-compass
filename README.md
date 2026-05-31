# コンビニ Compass (Konbini Compass)

An iOS app that points a compass arrow at the nearest convenience store and shows
the distance. Built with Expo / React Native so it can be developed on Windows
and run on a real iPhone with no Mac.

## Features

- **Compass to nearest konbini** — arrow points at the closest store, accounting
  for which way you're holding the phone.
- **Distance** — straight-line (Direct mode) or walking distance along roads
  (Road mode).
- **Brand filter** — All / Seven-Eleven / FamilyMart / Lawson / Ministop /
  Daily Yamazaki / NewDays / Seicomart.
- **Two guidance modes**
  - **Direct** — points as the crow flies (great-circle bearing).
  - **Road** — fetches a walking route and points toward the next bit of road
    ahead of you, so the arrow swings when you need to turn a corner.

## Run it on your iPhone (no Mac needed)

1. On your iPhone, install **Expo Go** from the App Store.
2. On this PC, in this folder:
   ```
   npm start
   ```
3. Make sure the phone and PC are on the **same Wi-Fi**.
4. Open the **Camera** app on the iPhone and scan the QR code in the terminal.
   It opens the app inside Expo Go.
5. Grant location permission when asked. Go outside / near a window for a GPS fix.

> If the same-Wi-Fi connection is flaky, run `npx expo start --tunnel` instead.

## How it works

| Concern | Source | Key needed? |
|---|---|---|
| Store locations | OpenStreetMap Overpass API (`shop=convenience`) | No |
| Walking routes | FOSSGIS public OSRM foot router | No |
| GPS + heading | `expo-location` | No |

All geographic math (haversine distance, bearing, route look-ahead) lives in
`src/lib/geo.ts` with no framework dependencies.

## Project layout

```
App.tsx                     UI: compass, distance, filter, mode toggle
src/hooks/useDeviceLocation.ts   live GPS position + compass heading
src/lib/geo.ts              distance / bearing / road look-ahead math
src/lib/konbini.ts          Overpass query + brand classification
src/lib/routing.ts          walking-route fetch (swap provider here)
```

## Notes & next steps

- The public Overpass and OSRM servers are great for development and personal
  use but ask you not to hammer them. For a published app, run your own or move
  to a keyed provider (Mapbox / OpenRouteService) — only `src/lib/routing.ts`
  and `src/lib/konbini.ts` would change.
- Heading can be jittery; a smoothing filter would make the arrow calmer.
- To publish to the App Store later: `npx eas build -p ios` (cloud build) +
  an Apple Developer account ($99/yr). No Mac required.
