---
type: object
cluster: monetization-growth
universe: live
status: verified
verified_at: 2026-12-08
commit: fd18c2f
description: Delight-moment store rating sheet (RatingManager + RatingPromptSheet) with strict cooldown/cap gates.
entity: src/services/rating/RatingManager.ts
---

# RatingManager

Delight-moment review prompt orchestrator (`RatingManager`) paired with the UI sheet `RatingPromptSheet` mounted in `AppRootShell`.

## Why this shape

Pre-gating with an in-app "Optical Delight Sheet" on successful saves/shares protects OS review quotas (max 3 prompts/365 days, 120-day native cooldown) and prevents prompting right after errors, ads, or paywall dismissals.

## Shape

- Persisted under `@shotcoach/rating_state_v1` in AsyncStorage (`aiDelightCount`, `poseDelightCount`, `proAiDelightCount`, `promptTimestamps`, `lastDismissedAt`, `savesAtLastDismiss`, `lastNativeRequestAt`, `hasPromptedAsPro`).
- Triggers (`DelightTrigger`): `'result_save' | 'result_share' | 'pose_save' | 'pose_share'`; first Pro AI save promotes to `'pro_first_save'`.
- Hard gates: skips on `openedFromHistory`, `hadGenerationError`, `isRetry`, `onboardingActive`, session cap, `< 45s` uptime, `< 60s` post-paywall, `< 90s` post-ad, `14d` + `2 saves` after dismiss, or `3/year` cap.
- Native trigger uses `expo-store-review` with App Store (`id6773058480`) / Play Store (`co.q7labs.shotcoachai`) URL fallback.

Citations: `src/services/rating/RatingManager.ts:9-280`, `src/components/v3/RatingPromptSheet.tsx:13-40`

## Connected to

- **owns:** `RatingPromptRequest`, `PersistedRatingState` (`@shotcoach/rating_state_v1`)
- **owned-by:** singleton `RatingManager`
- **joins:** `RatingPromptSheet` (`App.tsx`), `AdsManager` (uptime, ad/paywall grace, `markPostPromptGrace`), `UserManager` (`isPremium`), `TrackingManager.rating`
- **looks-like-but-is-not:** `StudioToast` (ephemeral notification, not persisted review gating)

## If you change this

- **Hits:** `src/components/v3/RatingPromptSheet.tsx`, `src/services/ads/AdsManager.ts`, `src/services/tracking/README.md`, save/share handlers in `GeneratedResultScreen.tsx` & `PoseCapturePreviewScreen.tsx`
- **Does not hit:** `PurchaseService` or `ApiClient`

## Surfaces

| Surface | Role |
|---|---|
| `AppRootShell` | hydrates state, sets `onboardingActive`, renders `<RatingPromptSheet />` |
| `GeneratedResultScreen`, `PoseCapturePreviewScreen` | calls `tryPromptAfterDelight()` on save/share |

## See

- Source: [src/services/rating/RatingManager.ts](../../../src/services/rating/RatingManager.ts)
- UI sheet: [src/components/v3/RatingPromptSheet.tsx](../../../src/components/v3/RatingPromptSheet.tsx)
