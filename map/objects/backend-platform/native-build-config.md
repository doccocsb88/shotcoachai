---
type: object
cluster: backend-platform
universe: live
status: verified
verified_at: 2026-12-08
commit: fd18c2f
description: Expo 54 / RN 0.81 build manifest, patch-package overrides, native iOS/Android targets, and dynamic app icons.
entity: app.json
---

# Native Build Config

Expo/React Native build configuration (`app.json`, `package.json`, `patches/`) bridging JS modules to native iOS (`ios/AIPhotoCoach`) and Android (`android/`) targets.

## Why this shape

Custom native modules (`PurchaseModule`, `AppIconModule`), AdMob (`react-native-google-mobile-ads`), and RN `0.81.5` / Expo `54` patches require checked-in `ios/` and `android/` projects plus `postinstall: patch-package` rather than pure Expo managed runtime.

## Shape

- Bundle & identity: `"name": "AI Photo Coach"`, `"slug": "shotcoach-ai"`, bundle/package `co.q7labs.shotcoachai`, `newArchEnabled: false`, Hermes JS engine, iOS deployment target `16.4`, Android `compileSdkVersion` / `targetSdkVersion` `36` (`proguard` + `shrinkResources` enabled).
- Permissions (`app.json`): iOS/Android camera & photo library only; `android.blockedPermissions` explicitly strips `RECORD_AUDIO`, `READ_MEDIA_*`, `READ_EXTERNAL_STORAGE`, `SYSTEM_ALERT_WINDOW`.
- `patches/` holds 5 active `patch-package` diffs applied on `npm install` (`postinstall`).
- Dynamic launcher icons: `AppIconService` bridges `NativeModules.AppIconModule`; `scripts/generate-android-icons.py` generates adaptive icons from iOS `AppIcon*.appiconset` PNGs.

Citations: `app.json:2-160`, `package.json:6-65`, `src/services/app-icon/AppIconService.ts:11-53`, `scripts/generate-android-icons.py:15-45`

## Connected to

- **owns:** Expo config plugins, `skAdNetworkItems`, `patches/`, Android/iOS build settings
- **owned-by:** repo root (`app.json`, `package.json`)
- **joins:** `PurchaseService` (`PurchaseModule`), `AppIconService` (`AppIconModule`), `AdsManager` (AdMob app IDs), `FirebaseSession` (`GoogleService-Info.plist`, `google-services.json`)
- **looks-like-but-is-not:** `studioThemeStore` (changes in-app React Native colors; `AppIconService` changes OS home-screen icon)

## If you change this

- **Hits:** `ios/AIPhotoCoach`, `android/app`, `package.json` (`postinstall`), `src/services/app-icon/appIconCatalog.ts`, `store-listing/`, native rebuilds (`expo run:ios` / `expo run:android`)
- **Does not hit:** TypeScript domain models (`AnalysisResult`, `PhotoRecipe`, `Pose`)

## Surfaces

| Surface | Role |
|---|---|
| `AppIconPickerScreen` -> `AppIconService` | switches native launcher icon |
| `scripts/generate-android-icons.py` | syncs Android mipmaps from iOS `AppIcon*.appiconset` |
| `npm run bundle:ios`, `expo run:*` | builds native binaries |

## See

- Expo config: [app.json](../../../app.json)
- Package manifest: [package.json](../../../package.json)
- App icon bridge: [src/services/app-icon/AppIconService.ts](../../../src/services/app-icon/AppIconService.ts)
- Android icon generator: [scripts/generate-android-icons.py](../../../scripts/generate-android-icons.py)
