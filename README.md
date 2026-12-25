# MotoNav v2 — Phone GPS edition

A development prototype for iOS + Android and Amazfit Active 2 (Round/NFC). The phone computes motorcycle navigation and gets GPS; the watch is a secondary turn/route display and does not start its GPS sensor.

## Current verification
- iOS and Android React Native JS/Hermes exports completed successfully.
- Zepp watch preview compiled to bytecode, including phone side service and settings; no watch GPS permission.
- Local Node tests for route parsing, relative drawing, freshness and relay token isolation.
- NOT a signed IPA/APK; no native-device builds or background-lock tests have run yet. The supplied CI workflow is a build candidate, not an executed release.
- No production relay is deployed in this source package. Host the HTTPS relay before pairing.
- Native app sends start/destination to a public Valhalla routing demo for low-volume tests. The relay receives only a short-lived relative route shape, maneuver, distance, speed and ETA (not absolute coordinates or place names).
- Google Maps link copy/paste is supported when coordinates can be resolved; no screen mirroring or reading Google Maps live turns. Short links depend on Google redirect behavior. No full street-map tiles.
- This is a prototype; test while stopped or walking, not as the sole motorcycle navigation.

## Native phone build
`cd mobile && npm ci`. Expo SDK 54. Use a native development/release build for background location; Expo Go cannot provide the required background service. Android: `npx expo run:android` with configured Android SDK. iOS: `npx expo run:ios` on macOS/Xcode with proper signing. For a cloud build, add this project to a GitHub repository and manually run the **MotoNav native packages** workflow. It builds Android and an unsigned iPhone-device IPA intended for signing by the device owner's legitimate signing method. The workflow is untested until CI runs. iOS distribution also requires valid provisioning and device compatibility. No credentials are supplied.

## Relay and pairing
Run `node relay/server.mjs` on a privately controlled machine behind an HTTPS reverse proxy. By default it listens on localhost:8080. A fresh cryptographic 256-bit token is generated in MotoNav Phone. Enter the relay's HTTPS origin and copy the token to Watch Settings (Zepp) exactly. Keep it secret. User starts/stops sharing explicitly. The relay is a personal prototype, keeps only the newest valid frame per token in memory, rejects coordinates or other extra data, and does not serve old frames after 15 seconds. Restart clears all sessions. The current relay has a session count limit; restrict public access, rate-limit the reverse proxy and use a trusted HTTPS host before field testing. Do not use real ride data in diagnostic logs.

1. Install native phone app and give foreground + background location permissions only when starting navigation.
2. Paste a Google Maps place link or decimal coordinates; enter the relay origin; copy pairing token.
3. Install compiled preview watch package using the Zepp preview method; it may have a short preview expiry; rebuild if necessary. Keep v0.1.1 installed until both the phone app and relay are ready.
4. In Zepp MotoNav settings, enter the HTTPS relay and private pairing code. 
5. Start navigation on phone, then Connect on watch. Keep Zepp paired and online. If updates stop, the watch hides stale navigation after 15 seconds. Verify actual locked-phone updates on each platform; Zepp side service may be suspended depending on OS and firmware.

## Tests
`node --test tests/*.test.mjs`
