---
type: object
cluster: monetization-growth
universe: live
status: verified
verified_at: 2026-12-08
commit: fd18c2f
description: AdMob interstitial manager, UMP/ATT consent bootstrap, and placement grace/cooldown rules.
entity: src/services/ads/AdsManager.ts
---

# AdsManager

Interstitial ad controller (`AdsManager`) and consent/ATT initializer (`mobileAds.ts`) using `react-native-google-mobile-ads` and `expo-tracking-transparency`.

## Why this shape

Centralizing all interstitial eligibility checks (`showInterstitialIfAppropriate`) enforces non-intrusive grace windows (first session, onboarding, post-paywall, post-rating, first pose) and avoids competing ad/prompt modals.

## Shape

- Ad unit IDs: uses `TestIds.INTERSTITIAL` in `__DEV__`, else platform production interstitial ID (`app.json` configures AdMob App IDs + `delayAppMeasurementInit: true`).
- Consent & ATT (`mobileAds.ts`): gathers UMP `AdsConsent`, requests iOS IDFA via `requestTrackingPermissionsAsync`, syncs GA4 `att_status` user property, and falls back to `nonPersonalizedOnly` when denied.
- Eligibility gates (`AdsManager.ts` + `adsPlacements.ts`): configured via single Firebase Remote Config JSON `ads_config` (`enabled`, `maxPerSession`, grace windows, `cooldownSec`, and per-placement `placements[id]` supporting boolean or `{ enabled, minCount, everyN, cooldownSec }`). Skips with GA4 `ads_interstitial_skipped` (`premium`, `already_showing`, `ads_disabled`, `placement_disabled`, `first_session_grace`, `session_cap`, `session_grace`, `post_paywall_grace`, `post_rating_grace`, `placement_frequency`, `cooldown`, `not_loaded`).

Citations: `src/services/ads/AdsManager.ts:1-360`, `src/services/ads/adsPlacements.ts:1-60`, `src/services/ads/mobileAds.ts:22-100`, `src/services/firebase/remoteConfigService.ts:50-220`, `app.json:87-93`

## Connected to

- **owns:** interstitial lifecycle, `sessionShowCount`, `placementCounts`, grace timestamps (`lastPaywallDismissTime`, `lastRatingPromptTime`, `lastAdShowTime`)
- **owned-by:** singleton `AdsManager`
- **joins:** `UserManager` (`isPremium`), `RemoteConfigService` (`ads_config`), `RatingManager` (reads `getLastAdShowTime` / calls `markPostPromptGrace`), `TrackingManager.ads`
- **looks-like-but-is-not:** `PaywallScreen` (subscription monetization, whereas `AdsManager` monetizes free users)

## If you change this

- **Hits:** `src/services/ads/mobileAds.ts`, `src/services/rating/RatingManager.ts`, `app.json` (AdMob plugin + `skAdNetworkItems`), `src/services/tracking/README.md` (ad skip reasons), call sites in result/pose/navigation screens
- **Does not hit:** `PurchaseService` or backend AI routes

## Surfaces

| Surface | Role |
|---|---|
| `AppRootShell` | calls `prepareAdsTrackingForOnboarding()`, `markOnboardingSession()`, `markPaywallDismissed()` |
| Result & Pose flows | calls `showInterstitialIfAppropriate(placement, ...)` |
| `RatingManager` | coordinates `post_rating_grace` and reads ad timestamps |

## See

- Source: [src/services/ads/AdsManager.ts](../../../src/services/ads/AdsManager.ts)
- Consent & ATT: [src/services/ads/mobileAds.ts](../../../src/services/ads/mobileAds.ts)
- Ad/tracking spec: [src/services/tracking/README.md](../../../src/services/tracking/README.md)
