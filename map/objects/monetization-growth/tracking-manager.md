---
type: object
cluster: monetization-growth
universe: live
status: verified
verified_at: 2026-12-08
commit: fd18c2f
description: GA4 v2 analytics facade, flow-context enrichment, commerce deduplication, and error normalization.
entity: src/services/tracking/TrackingManager.ts
---

# TrackingManager

Central GA4 v2 analytics facade (`TrackingManager`) wrapping `@react-native-firebase/analytics`, flow context tagging, and Play/App Store commerce attribution.

## Why this shape

Keeping one typed facade guarantees low-cardinality parameters (`normalizeErrorCode`), avoids reserved GA4 event collisions (`RESERVED_GA4_EVENTS`), and attaches active `flow_type` / `entry_source` / `item_id` across multi-screen studio journeys.

## Shape

- Modules: `TrackingManager.ts` (public API & `featureContext` / `paywallSession` state), `firebaseTracking.ts` (Firebase Analytics calls), `trackingCommerce.ts` (order dedup, pending deferred purchases, `start_trial` vs `purchase`), `trackingConfig.ts` (`EXPO_PUBLIC_GA4_EMIT_PURCHASE`, reserved event filter, error mapper), `trackingFlow.ts` (camera flow helper), `trackingTypes.ts` (unions).
- Revenue double-count guard: setting `EXPO_PUBLIC_GA4_EMIT_PURCHASE=0` suppresses client `purchase` while keeping `billing_purchase_success` and `start_trial` active.
- Reference doc: `src/services/tracking/README.md` documents the 6 user properties and 3 GA4 funnel explorations.

Citations: `src/services/tracking/TrackingManager.ts:45-140`, `src/services/tracking/trackingConfig.ts:12-60`, `src/services/tracking/README.md:1-60`

## Connected to

- **owns:** `featureContext`, `paywallSession`, GA4 event & user-property contracts
- **owned-by:** singleton facade
- **joins:** `UserManager`, `PurchaseService`, `AdsManager`, `RatingManager`, `AppNavigator`, `useStudioThemeStore`
- **looks-like-but-is-not:** `timingLogger.ts` (local dev performance timing logs for backend calls, not GA4 events)

## If you change this

- **Hits:** `src/services/tracking/trackingTypes.ts`, `src/services/tracking/firebaseTracking.ts`, `src/services/tracking/trackingCommerce.ts`, `src/services/tracking/trackingConfig.ts`, `src/services/tracking/README.md`, GA4 Admin custom definitions
- **Does not hit:** `AnalysisResult` persistence or backend AI execution

## Surfaces

| Surface | Role |
|---|---|
| `App.tsx`, `AppNavigator.tsx`, `AppNavigationProvider.tsx` | emits `app_session_ready`, `screen_view`, flow starts |
| `UserManager`, `PaywallScreen`, `AdsManager`, `RatingManager` | syncs user properties and commerce/ad/rating events |

## See

- Facade: [src/services/tracking/TrackingManager.ts](../../../src/services/tracking/TrackingManager.ts)
- Config & error mapper: [src/services/tracking/trackingConfig.ts](../../../src/services/tracking/trackingConfig.ts)
- GA4 v2 Spec: [src/services/tracking/README.md](../../../src/services/tracking/README.md)
