---
type: object
cluster: monetization-growth
universe: live
status: verified
verified_at: 2026-12-08
commit: fd18c2f
description: Entitlement state, EncryptedStorage free-usage counters, and dev vs production quota limits.
entity: src/services/user/UserManager.ts
---

# UserAccessState (UserManager)

Singleton entitlement and free-tier quota manager (`UserManager`) combining live store verification (`PurchaseService.verify()`) with `EncryptedStorage` usage counters.

## Why this shape

Persisting capture, tool, and recipe usage in `EncryptedStorage` survives app restarts without requiring a backend user database, while `PurchaseService` remains the source of truth for `isPremium`.

## Shape

- Storage keys: `@shotcoach/free_capture_count`, `@shotcoach/used_ai_tools`, `@shotcoach/used_recipes`.
- Quota limits (`usageLimits.ts`): production allows `3` free captures and `3` free recipes; `__DEV__` or simulator/emulator allows `10` each.
- Suggestion gating: free users only unlock `suggestionIndex === 0` (`FREE_SUGGESTION_INDEX`).
- Subscribes to `PurchaseService.subscribeToPurchaseUpdates` (Android delayed/pending purchases) and syncs GA4 user properties (`subscription_status`, `active_plan_id`, `free_captures_used`).

Citations: `src/services/user/UserManager.ts:21-328`, `src/services/user/usageLimits.ts:4-48`

## Connected to

- **owns:** `UserAccessState`, free capture/tool/recipe counters
- **owned-by:** singleton `UserManager`
- **joins:** `PurchaseService`, `TrackingManager`, `photoRecipeLibrary` (`isPremiumRecipe`), `AdsManager` (checks `UserManager.getState().isPremium`), `RatingManager`
- **looks-like-but-is-not:** `FirebaseSession` (anonymous/App Check auth for backend API calls, not subscription state)

## If you change this

- **Hits:** `src/services/user/usageLimits.ts`, `src/features/paywall/PaywallScreen.tsx`, `src/features/photo-preview/PhotoPreviewScreen.tsx`, `src/features/photo-recipes/RecipeDetailScreen.tsx`, `src/features/camera/CameraScreen.tsx`, `src/core/navigation/AppNavigationProvider.tsx`
- **Does not hit:** `AnalysisResult` schema or `PoseCollection` browsing (poses are not Pro-gated)

## Surfaces

| Surface | Role |
|---|---|
| `AppRootShell` | calls `UserManager.ensureReady()` on boot and `refresh()` after onboarding paywall |
| `CameraScreen`, `PhotoPreviewScreen`, `RecipeDetailScreen`, `AnalysisResultScreen` | checks `canStartCapture`, `canUseAiTool`, `canUseRecipe`, `canUseSuggestion` |
| `AdsManager`, `RatingManager` | reads `isPremium` to skip ads or emit `pro_first_save` |

## See

- Source: [src/services/user/UserManager.ts](../../../src/services/user/UserManager.ts)
- Quota limits: [src/services/user/usageLimits.ts](../../../src/services/user/usageLimits.ts)
