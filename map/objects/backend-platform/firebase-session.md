---
type: object
cluster: backend-platform
universe: live
status: verified
verified_at: 2026-12-08
commit: fd18c2f
description: Anonymous Firebase Auth, App Check (Play Integrity / App Attest), and Crashlytics user binding.
entity: src/services/firebase/firebaseSession.ts
---

# FirebaseSession

Singleton auth and attestation manager (`FirebaseSession`) providing anonymous Firebase ID tokens and App Check tokens for every backend API request.

## Why this shape

Anonymous Firebase Auth plus native App Check protects the Vercel AI proxy (`shotcoachai-backend.vercel.app`) from unauthorized abuse without forcing users to create an account before shooting.

## Shape

- Bootstraps via `ensureReady()`: anonymous sign-in (`auth().signInAnonymously()`) + `appCheck().initializeAppCheck()` + initial forced token refresh.
- App Check providers: Android uses `playIntegrity` (or `debug` in `__DEV__` when `EXPO_PUBLIC_FIREBASE_APP_CHECK_DEBUG_TOKEN_ANDROID` is set); iOS uses `appAttestWithDeviceCheckFallback` in release, `deviceCheck` in `__DEV__` (or `debug` with `EXPO_PUBLIC_FIREBASE_APP_CHECK_DEBUG_TOKEN_IOS`).
- Token listener (`onIdTokenChanged`) propagates `uid` to `TrackingManager.identity.setUserId` and `setCrashlyticsUserId`.
- `firebase.json` disables Crashlytics JS exception handler chaining (`false`).

Citations: `src/services/firebase/firebaseSession.ts:19-171`, `src/services/firebase/firebaseCrashlytics.ts:14-21`, `firebase.json:1-5`

## Connected to

- **owns:** `FirebaseSessionSnapshot` (`uid`, `idToken`, `appCheckToken`)
- **owned-by:** singleton `FirebaseSession`
- **joins:** `shotCoachApiClient` (`authHeadersProvider`), `TrackingManager.identity`, `firebaseCrashlytics`
- **looks-like-but-is-not:** `UserManager` (manages StoreKit/Play Billing entitlements, not Firebase auth)

## If you change this

- **Hits:** `src/services/api/ApiClient.ts`, `src/services/firebase/firebaseCrashlytics.ts`, `GoogleService-Info.plist`, `google-services.json`, iOS Release App Attest entitlements, backend Firebase/App Check verification
- **Does not hit:** `PurchaseService`, `AdsManager`, or `historyStorage`

## Surfaces

| Surface | Role |
|---|---|
| `AppRootShell` | calls `FirebaseSession.ensureReady()` during launch |
| `shotCoachApiClient` | calls `getRequestHeaders(forceRefresh)` on every POST & 401/403 retry |

## See

- Source: [src/services/firebase/firebaseSession.ts](../../../src/services/firebase/firebaseSession.ts)
- Crashlytics helper: [src/services/firebase/firebaseCrashlytics.ts](../../../src/services/firebase/firebaseCrashlytics.ts)
- Firebase config: [firebase.json](../../../firebase.json)
