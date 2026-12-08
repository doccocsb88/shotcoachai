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
- Eligibility gates (`AdsManager.ts`): skips with GA4 `ad_interstitial_skipped` if `UserManager.isPremium`, `onboardingSessionBlocked`, `< 90s` session grace, `< 60s` post-paywall/post-rating grace, 1st `pose_entry`, or `< 90s` ad cooldown; retries load on backoff `[10s, 30s, 60s, 120s]`.

Citations: `src/services/ads/AdsManager.ts:10-271`, `src/services/ads/mobileAds.ts:22-100`, `app.json:87-93`

## Connected to

- **owns:** interstitial lifecycle, `poseEntryCount`, grace timestamps (`lastPaywallDismissTime`, `lastRatingPromptTime`, `lastAdShowTime`)
- **owned-by:** singleton `AdsManager`
- **joins:** `UserManager` (`isPremium`), `RatingManager` (reads `getLastAdShowTime` / calls `markPostPromptGrace`), `TrackingManager.ads`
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
