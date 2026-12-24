---
type: process
status: verified
verified_at: 2026-12-08
commit: fd18c2f
description: Free-tier gate -> PaywallScreen -> native StoreKit/Play Billing purchase -> UserManager & GA4 sync.
consumes: [../objects/monetization-growth/purchase-service.md, ../objects/monetization-growth/user-access-state.md]
produces: [../objects/monetization-growth/tracking-manager.md, ../objects/monetization-growth/ads-manager.md]
---

# paywall-and-entitlement

Gate Pro features/quotas, present `PaywallScreen`, execute native StoreKit / Google Play purchases or restores, and synchronize `UserManager` and GA4 commerce tracking.

## Input → Movement → Output

A quota/feature gate (`capture_limit`, `locked_tool`, `locked_recipe`, `locked_direction`), settings CTA, or launch trigger opens `PaywallScreen` (`DirectStore` or `Store`). `PaywallScreen` queries native SKUs via `PurchaseService.getProducts()`, executes `purchase()` or `restore()`, updates `UserManager` (`isPremium = true`), emits GA4 commerce events (`start_trial` / `billing_purchase_success` / `purchase`), and suppresses future `AdsManager` interstitials.

## Why this shape

Handling both synchronous purchase returns (`PaywallScreen`) and async `ShotCoachPurchaseUpdated` events (iOS `Transaction.updates` / `Transaction.unfinished` and Android Play Billing in `UserManager`) prevents missed entitlements on slow, pending, or renewed purchases while keeping revenue attribution tied to the active `paywallSource`.

## Steps

1. A gated action checks `UserManager` (`canStartCapture`, `canUseAiTool`, `canUseRecipe`, `canUseSuggestion`), logs `TrackingManager.gate.hit(...)`, and opens `PaywallScreen` (or launch/settings triggers open it directly). `PaywallScreen` dispatches between `PaywallV1View` and `PaywallV2View` based on `RemoteConfigService.getPaywallDesign()` (`paywall_configV2.design`, default `'v2'`) or the debug override in `paywallStorage.ts`. Both views share `usePaywallController` and `paywallPlanUtils.ts` (`src/core/navigation/AppNavigationProvider.tsx`, `src/features/paywall/PaywallScreen.tsx`, `src/features/paywall/usePaywallController.ts`).
2. `usePaywallController` fetches SKUs via `PurchaseService.getProducts()`, aligns them to configured plans, and logs `paywall_view` (including `paywall_design`) plus `productsLoaded` or `productsFailed` (`src/features/paywall/usePaywallController.ts`).
3. On CTA tap, `purchasePlan()` logs `checkoutStart`, awaits `PurchaseService.purchase(id)`, and branches:
   - `'purchased'`: logs `purchaseCompleted` (deduped by order ID) and calls `UserManager.applyEntitlements(...)` when active entitlements are returned (falling back to `UserManager.markPremiumActive(...)`);
   - `'already_owned'` (including iOS StoreKit `.userCancelled` when active verified entitlements exist): applies returned `activeEntitlements`, calls `UserManager.refresh()`, and only shows unlocked UI when `UserManager.getState().isPremium` is `true` (otherwise prompts user to Restore / check store account);
   - `'pending'`: calls `TrackingManager.paywall.purchasePending` (later completed via `ShotCoachPurchaseUpdated` listener or `UserManager.loadState()`);
   - `'cancelled'` / error: logs `purchaseCancelled` or `purchaseFailed`.
4. On Restore tap, `handleRestore()` calls `PurchaseService.restore()`, applies returned `activeEntitlements` via `UserManager.applyEntitlements(...)`, and calls `UserManager.refresh()`.
5. When `UserManager` transitions to `isPremium = true`, `AdsManager` immediately clears retry timers and disposes any preloaded interstitial. Dismissing the paywall calls `AdsManager.markPaywallDismissed()` and `TrackingManager.paywall.dismiss(...)` (`App.tsx`, `src/core/navigation/AppNavigationProvider.tsx`).
6. On app foreground (throttled `30s`) and on `revoked` updates, `UserManager.refresh()` re-verifies entitlements without revoking access on transient `verify()` failures or within the `15s` post-purchase grace window.

## If you change this

- **Hits:** `src/features/paywall/PaywallScreen.tsx`, `src/services/purchase/PurchaseService.ts`, `src/services/user/UserManager.ts`, `src/services/tracking/trackingCommerce.ts`, native `PurchaseModule` (iOS/Android)
- **Does not hit:** `src/services/api/ApiClient.ts` or `src/features/pose-collection/`

## Surfaces

| Surface | Role |
|---|---|
| `PaywallScreen` | A/B dispatcher resolving `v1`/`v2` via `paywall_configV2.design` & debug override |
| `PaywallV1View`, `PaywallV2View` | V1 V3-themed carousel paywall and V2 cinematic dark contextual-hero paywall |
| `usePaywallController`, `paywallPlanUtils` | shared StoreKit/Play Billing fetch, plan math, purchase/restore flow & GA4 events |
| `PurchaseService` | invokes `NativeModules.PurchaseModule` |
| `UserManager`, `TrackingManager` | updates entitlement state, syncs GA4 properties & commerce events |

## See

- Objects: [purchase-service](../objects/monetization-growth/purchase-service.md), [user-access-state](../objects/monetization-growth/user-access-state.md), [tracking-manager](../objects/monetization-growth/tracking-manager.md)
- Sources: [PaywallScreen.tsx](../../src/features/paywall/PaywallScreen.tsx), [PaywallV1View.tsx](../../src/features/paywall/PaywallV1View.tsx), [PaywallV2View.tsx](../../src/features/paywall/PaywallV2View.tsx), [usePaywallController.ts](../../src/features/paywall/usePaywallController.ts), [PurchaseService.ts](../../src/services/purchase/PurchaseService.ts), [UserManager.ts](../../src/services/user/UserManager.ts)
