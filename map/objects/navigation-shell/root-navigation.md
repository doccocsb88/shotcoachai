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

Typed React Navigation native stack (`RootStackParamList`, `RootStackNavigator`) hosting a nested `@react-navigation/bottom-tabs` `MainTabs` navigator (`MainTabsParamList`, `MainTabsNavigator`) with a single persistent `FloatingBottomDock`, paired with `AppNavigationProvider` context and `NavigationOverlays` modals (`SettingView`, `PaywallScreen`, `AppWebView`).

## Why this shape

`AppNavigationProvider` centralizes flow orchestration (camera intent, dock tab routing, paywall gating, consent checks, and photo picking) so screen components stay decoupled from navigation imperative calls and modal state. Nesting `MainTabsNavigator` as the root stack's `MainTabs` screen keeps the 4 top-level tabs (`Home`, `PosesTab`, `FilmsTab`, `SavedTab`) mounted with preserved scroll/filter state and one fixed `FloatingBottomDock`, while pushing `PoseCollection` and `RecipeList` onto the stack only for sub-flows from `Camera` and `Preview`.

## Shape

- `MainTabsParamList` (inside `MainTabsNavigator`): 4 bottom-tab routes `Home` (Studio), `PosesTab` (Poses), `FilmsTab` (Films), `SavedTab` (Saved), rendered with `FloatingBottomDock` as custom `tabBar`.
- `RootStackParamList`: `MainTabs` (initial route), `Camera`, `PoseAssist` (**leftover**), `Preview`, `Analyzing`, `AnalysisResult`, `GeneratedResult`, `RecipeList` (sub-flow), `RecipeDetail`, `PoseCollection` (sub-flow), `PoseCollectionDetail`, `PoseCapturePreview`, `PoseReferenceCamera`, `PoseMatchReview`, `Paywall` (unused in stack — paywall renders as `<Modal>` in `AppNavigator.tsx`), `ImageViewer`.
- `CameraIntent`: `{ type: 'coach' } | { type: 'tool'; toolId } | { type: 'recipe'; recipeId }` plus `CameraViewMode` (`'coach' | 'pose'`).
- `routeNameToTrackingScreen()` maps both `RootStackParamList` and `MainTabsParamList` routes + `Camera` `initialMode` to GA4 screen names (`camera_coach` vs `camera_pose`).

Citations: `src/core/navigation/navigationTypes.ts:9-109`, `src/core/navigation/MainTabsNavigator.tsx:1-145`, `src/core/navigation/RootStackNavigator.tsx:310-360`, `src/core/navigation/AppNavigator.tsx:22-116`, `src/core/navigation/AppNavigationProvider.tsx:56-140`, `src/core/navigation/navigationRef.ts:5-100`

## Connected to

- **owns:** `navigationRef`, `AppNavigationContext`, `SettingView` / `PaywallScreen` / `AppWebView` overlay modals
- **owned-by:** `AppRootShell` (`gate === 'main'`)
- **joins:** `useAnalysisStore`, `UserManager`, `AdsManager`, `TrackingManager`, `createFlowResult`
- **looks-like-but-is-not:** `cameraMode` in `analysisStore.ts` (`'classic' | 'pose_ai'`, **leftover** alongside `cameraViewMode`)

## If you change this

- **Hits:** `src/core/navigation/navigationTypes.ts`, `src/core/navigation/MainTabsNavigator.tsx`, `src/core/navigation/RootStackNavigator.tsx`, `src/core/navigation/AppNavigationProvider.tsx`, `src/core/navigation/AppNavigator.tsx`, `src/services/tracking/trackingTypes.ts`
- **Does not hit:** `src/models/analysis.ts` persistence or `src/services/api/` endpoints

## Surfaces

| Surface | Role |
|---|---|
| `AppNavigator.tsx` | hosts `NavigationContainer` and overlay modals |
| `MainTabsNavigator.tsx` | hosts `@react-navigation/bottom-tabs` (`Home`, `PosesTab`, `FilmsTab`, `SavedTab`) + persistent `FloatingBottomDock` |
| `AppNavigationProvider.tsx` | owns `selectedPose`, `selectedRecipe`, `coachReferenceUri`, `cameraViewMode`, `paywallOpen` |
| All `src/features/*` screens | consume callbacks injected by `RootStackNavigator` |

## See

- Route types: [src/core/navigation/navigationTypes.ts](../../../src/core/navigation/navigationTypes.ts)
- Bottom tabs navigator: [src/core/navigation/MainTabsNavigator.tsx](../../../src/core/navigation/MainTabsNavigator.tsx)
- Stack navigator: [src/core/navigation/RootStackNavigator.tsx](../../../src/core/navigation/RootStackNavigator.tsx)
- Flow provider: [src/core/navigation/AppNavigationProvider.tsx](../../../src/core/navigation/AppNavigationProvider.tsx)
- Overlay host: [src/core/navigation/AppNavigator.tsx](../../../src/core/navigation/AppNavigator.tsx)
