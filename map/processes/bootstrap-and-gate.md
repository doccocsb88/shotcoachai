---
type: process
status: verified
verified_at: 2026-12-08
commit: fd18c2f
description: App launch hydration, splash handoff, onboarding/paywall gating, and reset flow.
consumes: [../objects/navigation-shell/studio-theme.md, ../objects/backend-platform/firebase-session.md, ../objects/monetization-growth/user-access-state.md, ../objects/monetization-growth/rating-manager.md]
produces: [../objects/navigation-shell/app-gate-shell.md, ../objects/navigation-shell/root-navigation.md, ../objects/monetization-growth/ads-manager.md]
---

# bootstrap-and-gate

Hydrate studio preferences, Firebase auth/App Check, user entitlements, and rating state before routing `AppGate` to onboarding, launch paywall, or the main stack.

## Input → Movement → Output

App launch reads persisted `@shotcoach/v3_studio_prefs_v1`, `@shotcoach/onboarding_complete`, and store entitlements in parallel. Once the minimum `1050ms` splash beat completes, `AppRootShell` transitions `gate` from `'loading'` to `'onboarding'`, `'onboarding_paywall'`, or `'main'`. Entering `'main'` (or finishing onboarding) initializes Google Mobile Ads / ATT and schedules an `'app_open'` paywall if not premium.

## Why this shape

Preventing native splash auto-hide until both `LoadingScreen` layout and `hydrateStudioPrefs()` finish eliminates a white-to-dark flash, while gating `'main'` avoids mounting camera/navigation stacks before Firebase and entitlements are ready.

## Steps

1. Hold native splash screen (`SplashScreen.preventAutoHideAsync()`) and start a `350ms` fallback timer while `hydrateStudioPrefs()` loads theme tokens (`App.tsx:29-85`).
2. After a `1050ms` loading beat, run `getOnboardingComplete()`, `hydrateStudioPrefs()`, `FirebaseSession.ensureReady()`, `UserManager.ensureReady()`, and `RatingManager.ensureHydrated()` in parallel (`App.tsx:104-123`). The Firebase and store entitlement waits are each capped at `5s`; an entitlement that arrives later is still applied by `UserManager`. When a last confirmed entitlement is saved, boot uses it and does not wait for the store.
3. Emit `app_session_ready` and branch: if onboarded, call `prepareAdsTrackingForOnboarding()`, set `launchPaywallSource` (`null` if premium else `'app_open'`), and enter `'main'`; else mark onboarding session on `AdsManager` and enter `'onboarding'` (`App.tsx:125-143`).
4. On onboarding completion (`handleOnboardingDone`), persist `@shotcoach/onboarding_complete`, run `prepareAdsTrackingForOnboarding()`, and route to `'main'` if premium or `'onboarding_paywall'` otherwise (`App.tsx:161-189`).
5. On `'main'` mount with `launchPaywallSource === 'app_open'`, `AppNavigationProvider` opens `DirectStore` paywall after `350ms` if still non-premium (`src/core/navigation/AppNavigationProvider.tsx:785-800`).
6. Settings reset (`handleResetFlow`) clears onboarding & AI consent keys and resets `gate` to `'onboarding'` (`App.tsx:200-207`).

## If you change this

- **Hits:** `App.tsx`, `src/core/navigation/AppNavigationProvider.tsx`, `src/services/ads/mobileAds.ts`, `src/services/firebase/firebaseSession.ts`
- **Does not hit:** `AnalysisResult`, `PhotoRecipe`, or `PoseCollection`

## Surfaces

| Surface | Role |
|---|---|
| `AppRootShell` | owns `AppGate` and splash overlay |
| `AppNavigationProvider` | triggers deferred `'app_open'` paywall |
| `SettingView` | triggers `handleResetFlow` |

## See

- Objects: [app-gate-shell](../objects/navigation-shell/app-gate-shell.md), [studio-theme](../objects/navigation-shell/studio-theme.md), [firebase-session](../objects/backend-platform/firebase-session.md), [user-access-state](../objects/monetization-growth/user-access-state.md)
- Source: [App.tsx](../../App.tsx)
