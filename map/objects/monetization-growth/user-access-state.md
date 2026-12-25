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

- Storage keys: `@shotcoach/ai_credit_state` and `@shotcoach/non_ai_credit_state` (migrates & cleans up legacy `@shotcoach/free_capture_count`, `@shotcoach/free_pose_match_count`, `@shotcoach/used_ai_tools`, `@shotcoach/used_recipes`).
- Remote quota config (`lock_config` in `remoteConfigService.ts` via `usageLimits.ts`):
  - **AI pool (`ai`):** defaults to `2` lifetime credits (`resetPeriod: 'none'`, `lockExtraCoachDirections: true`) across Live AI Coach, AI Coach Critique, AI Darkroom tools, AI Pose Scene Match, and AI-engine recipes.
  - **Non-AI pool (`nonAi`):** defaults to `poolMode: 'separate'`, `resetPeriod: 'daily'`, `limit: 4` (shared fallback), with Local Film (`film.mode: 'premium_locked'`, `limit: 2`, `freeRecipeCount: 2` prioritizing `everyday_film` & `afternoon-warm` in `isPremiumRecipe`) and Live Pose Guides (`pose.mode: 'premium_locked'`, `limit: 2`, `freePosesPerCollection: 1`). Supports switching remotely between `shared`/`separate` and `all_with_credit`/`premium_with_credit`/`premium_locked`/`free`. Gate hits open the contextual Paywall directly without intermediate `Alert.alert` dialogs.
- Subscribes to `PurchaseService.subscribeToPurchaseUpdates` (iOS `Transaction.updates` and Android delayed/pending purchases, handling `purchased`, `renewed`, and `revoked`), `AppState` foreground daily-reset + throttled entitlement refresh (`30s` cooldown), and syncs GA4 user properties (`subscription_status`, `active_plan_id`, `free_captures_used`).
- Preserves existing `isPremium` state when `PurchaseService.verify()` rejects transiently (`ok: false`) and applies a `15s` post-purchase grace (`PURCHASE_VERIFY_GRACE_MS`) so immediate `refresh()` calls after purchase/close do not overwrite a newly unlocked entitlement during store propagation lag.
- Saves the last store-confirmed entitlement in `@shotcoach/entitlement_state`. `ensureReady()` starts from it and re-verifies in the background; `refresh()` still waits for the store (max `5s`). A saved premium status is trusted for `7` days after its last confirmation; failed or timed-out checks neither renew nor erase it.
- Exposes `applyEntitlements(entitlements, options)` for immediate verified entitlement application from purchase, `already_owned`, restore, and background update events.

Citations: `src/services/user/UserManager.ts:1-770`, `src/services/user/usageLimits.ts:1-50`, `src/services/firebase/remoteConfigService.ts:70-310`

## Connected to

- **owns:** `UserAccessState`, AI & Non-AI credit counters (`aiCreditsUsed`, `nonAiCreditsUsed`, `nonAiFilmCreditsUsed`, `nonAiPoseCreditsUsed`)
- **owned-by:** singleton `UserManager`
- **joins:** `PurchaseService`, `RemoteConfigService` (`lock_config`), `TrackingManager`, `photoRecipeLibrary` (`isPremiumRecipe`), `AdsManager` (checks `UserManager.getState().isPremium`), `RatingManager`
- **looks-like-but-is-not:** `FirebaseSession` (anonymous/App Check auth for backend API calls, not subscription state)

## If you change this

- **Hits:** `src/services/user/usageLimits.ts`, `src/services/firebase/remoteConfigService.ts`, `src/features/paywall/PaywallScreen.tsx`, `src/features/photo-preview/PhotoPreviewScreen.tsx`, `src/features/photo-recipes/LiveFilmCameraScreen.tsx`, `src/features/photo-recipes/FilmStudioScreen.tsx`, `src/features/camera/CameraScreen.tsx`, `src/features/pose-reference/PoseReferenceCameraScreen.tsx`, `src/core/navigation/AppNavigationProvider.tsx`
- **Does not hit:** `AnalysisResult` schema or `PoseCollection` browsing (browsing poses is free; Non-AI Pose credits are charged on capture)

## Surfaces

| Surface | Role |
|---|---|
| `AppRootShell` | calls `UserManager.ensureReady()` on boot and `refresh()` after onboarding paywall |
| `CameraScreen`, `LiveFilmCameraScreen`, `PhotoPreviewScreen`, `PoseReferenceCameraScreen`, `RecipeDetailScreen`, `AnalysisResultScreen` | checks `canUseAi`, `canUseNonAi`, `canUseAiRecipe`, `canUseCoachDirection` |
| `AdsManager`, `RatingManager` | reads `isPremium` to skip ads or emit `pro_first_save` |

## See

- Source: [src/services/user/UserManager.ts](../../../src/services/user/UserManager.ts)
- Quota limits: [src/services/user/usageLimits.ts](../../../src/services/user/usageLimits.ts)
