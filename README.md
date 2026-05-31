# コンビニ Compass

A little compass that points to the nearest konbini and shows how far it is.
Expo / React Native. Built on Windows, runs on a real iPhone, no Mac.

- Arrow points at the closest convenience store (adjusts as you turn)
- **Direct** mode = straight-line, **Road** mode = follows the walking route
- Filter by brand (Seven-Eleven, Lawson, FamilyMart, …)

## Run

```
npm start
```
Then scan the QR with Expo Go (SDK 54). Flaky Wi-Fi? `npm run tunnel`.

Android build: `eas build -p android --profile preview` → installable APK.

## Stack

Store data from OSM Overpass, walking routes from FOSSGIS OSRM, location from
`expo-location`. All free, no API keys. The geo math (`src/lib/geo.ts`) is plain
TypeScript with no dependencies.
