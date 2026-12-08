---
type: object
cluster: navigation-shell
universe: live
status: verified
verified_at: 2026-12-08
commit: fd18c2f
description: Native stack routes, AppNavigationProvider flow state, modal overlays, and leftover PoseAssist route.
entity: src/core/navigation/RootStackNavigator.tsx
---

# Root Navigation

Typed React Navigation native stack (`RootStackParamList`, `RootStackNavigator`) paired with `AppNavigationProvider` context and `NavigationOverlays` modals (`SettingView`, `PaywallScreen`, `AppWebView`).

## Why this shape

`AppNavigationProvider` centralizes flow orchestration (camera intent, dock tab routing, paywall gating, consent checks, and photo picking) so screen components stay decoupled from navigation imperative calls and modal state.

## Shape

- 15 declared routes in `RootStackParamList`: `Home`, `Camera`, `History`, `PoseAssist` (**leftover**), `Preview`, `Analyzing`, `AnalysisResult`, `GeneratedResult`, `RecipeList`, `RecipeDetail`, `PoseCollection`, `PoseCollectionDetail`, `PoseCapturePreview`, `Paywall` (unused in stack — paywall renders as `<Modal>` in `AppNavigator.tsx`), `ImageViewer`.
- `CameraIntent`: `{ type: 'coach' } | { type: 'tool'; toolId } | { type: 'recipe'; recipeId }` plus `CameraViewMode` (`'coach' | 'pose'`).
- `routeNameToTrackingScreen()` maps stack route + `Camera` `initialMode` to GA4 screen names (`camera_coach` vs `camera_pose`).

Citations: `src/core/navigation/navigationTypes.ts:9-99`, `src/core/navigation/RootStackNavigator.tsx:284-333`, `src/core/navigation/AppNavigator.tsx:38-100`, `src/core/navigation/AppNavigationProvider.tsx:56-140`, `src/core/navigation/navigationRef.ts:5-60`

## Connected to

- **owns:** `navigationRef`, `AppNavigationContext`, `SettingView` / `PaywallScreen` / `AppWebView` overlay modals
- **owned-by:** `AppRootShell` (`gate === 'main'`)
- **joins:** `useAnalysisStore`, `UserManager`, `AdsManager`, `TrackingManager`, `createFlowResult`
- **looks-like-but-is-not:** `cameraMode` in `analysisStore.ts` (`'classic' | 'pose_ai'`, **leftover** alongside `cameraViewMode`)

## If you change this

- **Hits:** `src/core/navigation/navigationTypes.ts`, `src/core/navigation/RootStackNavigator.tsx`, `src/core/navigation/AppNavigationProvider.tsx`, `src/core/navigation/AppNavigator.tsx`, `src/services/tracking/trackingTypes.ts`
- **Does not hit:** `src/models/analysis.ts` persistence or `src/services/api/` endpoints

## Surfaces

| Surface | Role |
|---|---|
| `AppNavigator.tsx` | hosts `NavigationContainer` and overlay modals |
| `AppNavigationProvider.tsx` | owns `selectedPose`, `selectedRecipe`, `coachReferenceUri`, `cameraViewMode`, `paywallOpen` |
| All `src/features/*` screens | consume callbacks injected by `RootStackNavigator` |

## See

- Route types: [src/core/navigation/navigationTypes.ts](../../../src/core/navigation/navigationTypes.ts)
- Stack navigator: [src/core/navigation/RootStackNavigator.tsx](../../../src/core/navigation/RootStackNavigator.tsx)
- Flow provider: [src/core/navigation/AppNavigationProvider.tsx](../../../src/core/navigation/AppNavigationProvider.tsx)
- Overlay host: [src/core/navigation/AppNavigator.tsx](../../../src/core/navigation/AppNavigator.tsx)
