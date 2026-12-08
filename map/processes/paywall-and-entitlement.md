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

Handling both synchronous purchase returns (`PaywallScreen`) and async Play Billing `ShotCoachPurchaseUpdated` events (`UserManager`) prevents missed entitlements on slow/pending Android payment methods while keeping revenue attribution tied to the active `paywallSource`.

## Steps

1. A gated action checks `UserManager` (`canStartCapture`, `canUseAiTool`, `canUseRecipe`, `canUseSuggestion`), logs `TrackingManager.gate.hit(...)`, and opens `PaywallScreen` (or launch/settings triggers open it directly) (`src/core/navigation/AppNavigationProvider.tsx:415-423`, `src/features/paywall/PaywallScreen.tsx:201-210`).
2. `PaywallScreen` fetches SKUs via `PurchaseService.getProducts()`, aligns them to `configuredPlans` (`weekly1`, `monthlytrial1`, `lifetime1`), and logs `productsLoaded` or `productsFailed` (`src/features/paywall/PaywallScreen.tsx:76-90`, `211-269`).
3. On CTA tap, `purchasePlan()` logs `checkoutStart`, awaits `PurchaseService.purchase(id)`, and branches:
   - `'purchased'`: logs `purchaseCompleted` (deduped by order ID) and calls `UserManager.markPremiumActive(...)`;
   - `'already_owned'`: refreshes `UserManager.refresh()`;
   - `'pending'`: calls `TrackingManager.paywall.purchasePending` (later completed via `ShotCoachPurchaseUpdated` listener or `UserManager.loadState()`);
   - `'cancelled'` / error: logs `purchaseCancelled` or `purchaseFailed` (`src/features/paywall/PaywallScreen.tsx:289-342`, `src/services/user/UserManager.ts:116-163`).
4. On Restore tap, `handleRestore()` calls `PurchaseService.restore()` and `UserManager.refresh()` (`src/features/paywall/PaywallScreen.tsx:344-360`).
5. Dismissing the paywall calls `AdsManager.markPaywallDismissed()` (`60s` grace) and `TrackingManager.paywall.dismiss(...)` (`App.tsx:192-198`, `src/core/navigation/AppNavigationProvider.tsx:860-872`).

## If you change this

- **Hits:** `src/features/paywall/PaywallScreen.tsx`, `src/services/purchase/PurchaseService.ts`, `src/services/user/UserManager.ts`, `src/services/tracking/trackingCommerce.ts`, native `PurchaseModule` (iOS/Android)
- **Does not hit:** `src/services/api/ApiClient.ts` or `src/features/pose-collection/`

## Surfaces

| Surface | Role |
|---|---|
| `PaywallScreen` | fetches products, runs purchase/restore UI |
| `PurchaseService` | invokes `NativeModules.PurchaseModule` |
| `UserManager`, `TrackingManager` | updates entitlement state, syncs GA4 properties & commerce events |

## See

- Objects: [purchase-service](../objects/monetization-growth/purchase-service.md), [user-access-state](../objects/monetization-growth/user-access-state.md), [tracking-manager](../objects/monetization-growth/tracking-manager.md)
- Sources: [PaywallScreen.tsx](../../src/features/paywall/PaywallScreen.tsx), [PurchaseService.ts](../../src/services/purchase/PurchaseService.ts), [UserManager.ts](../../src/services/user/UserManager.ts)
