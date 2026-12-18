# RotorWatch

Live helicopter map for Android. Built with React, Vite, TypeScript, Leaflet and Capacitor.

## Features

- Live ADS-B feed from `api.adsb.lol`, with automatic `adsb.fi` fallback.
- Default satellite map with a clean dark map mode.
- Rotorcraft detection by ADS-B category, ICAO type code and callsign prefix.
- Four colour-coded categories: Rescue / HEMS, Police / Federal, Military / SAR and Civil / Private.
- Landing-zone cone for descending helicopters and lost signals below 3,000 ft.
- Proximity alerts with radius, category filter, callsign watchlist and multiple alert tones.
- Spotter HUD with sun-glare warning and a local logbook.
- Android notification channels with silent, in-app audio and system default tones.

## Download

Get the latest debug APK from [Releases](https://github.com/AeroBaden/RotorWatch/releases).

## Build

```bash
npm ci
npm run build
npm run assets
npx cap sync android
cd android
./gradlew assembleDebug
```

The APK is written to `android/app/build/outputs/apk/debug/app-debug.apk`.

## GitHub Actions

The workflow builds `app-debug.apk` on every push and attaches the APK to published releases.

## Data

Helicopter positions come from `api.adsb.lol` and `adsb.fi`. Satellite and dark map tiles come from Esri. Search uses OpenStreetMap Nominatim and Photon.
