---
type: object
cluster: monetization-growth
universe: live
status: verified
verified_at: 2026-12-08
commit: fd18c2f
description: Native StoreKit / Google Play Billing bridge, 3 product SKUs, and error stage normalization.
entity: src/services/purchase/PurchaseService.ts
---

# PurchaseService

JavaScript bridge over `NativeModules.PurchaseModule` exposing product queries, purchases, restores, entitlement verification, subscription management, and Android purchase update events.

## Why this shape

Delegating directly to custom native `PurchaseModule` (StoreKit on iOS, Play Billing on Android) avoids third-party subscription SDK bloat while normalizing platform-specific errors into finite GA4 `billing_stage` + `billing_code` pairs.

## Shape

- Product SKUs (`purchaseProductIds`): `co.q7labs.shotcoachai.weekly1`, `co.q7labs.shotcoachai.monthlytrial1`, `co.q7labs.shotcoachai.lifetime1`.
- Event stream: `ShotCoachPurchaseUpdated` via `NativeEventEmitter` (attached on both iOS via `RCTEventEmitter` and Android).
- iOS `PurchaseModule.swift` observes `Transaction.updates` and drains `Transaction.unfinished`, maps `.userCancelled` with active verified entitlements to `already_owned`, emits `purchased` / `renewed` / `revoked` updates, and logs `.unverified` transactions without granting them.
- `PurchaseResult['status']`: `'purchased' | 'cancelled' | 'pending' | 'already_owned' | 'renewed' | 'revoked' | 'unknown'`.
- Error mapping (`parseBillingError`): parses `billing_<stage>:<code?>` (Android) and `IOS_ERROR_STAGE_MAP` (`purchase_products_failed`, `purchase_failed`, etc. on iOS).
- Falls back gracefully when `NativeModules.PurchaseModule` is missing (`isAvailable === false`, returning empty/non-premium results on `getProducts`/`restore`/`verify`).

Citations: `src/services/purchase/PurchaseService.ts:3-237`, `ios/AIPhotoCoach/PurchaseModule.swift`

## Connected to

- **owns:** `PurchaseProductId`, `PurchaseProduct`, `PurchaseTransaction`, `PurchaseResult`, `parseBillingError`
- **owned-by:** `NativeModules.PurchaseModule` (iOS & Android native code)
- **joins:** `UserManager`, `PaywallScreen`, `TrackingManager` (`trackingCommerce.ts`), `SettingView` (`manageSubscriptions`)
- **looks-like-but-is-not:** `UserManager` (caches/derives app access state from `PurchaseService` entitlements)

## If you change this

- **Hits:** Native iOS/Android `PurchaseModule` implementations, `src/services/tracking/trackingCommerce.ts` (`productPlanVariant`), `src/features/paywall/PaywallScreen.tsx`, `src/services/user/UserManager.ts`, App Store Connect / Google Play Console product IDs
- **Does not hit:** `AdsManager` (reads `UserManager`), `shotCoachBackendService`, or `PoseCollection`

## Surfaces

| Surface | Role |
|---|---|
| `PaywallScreen` | calls `getProducts()`, `purchase()`, `restore()` |
| `UserManager` | calls `verify()` and subscribes to `ShotCoachPurchaseUpdated` |
| `SettingView` | calls `manageSubscriptions()` |

## See

- Source: [src/services/purchase/PurchaseService.ts](../../../src/services/purchase/PurchaseService.ts)
- Commerce tracking helpers: [src/services/tracking/trackingCommerce.ts](../../../src/services/tracking/trackingCommerce.ts)
