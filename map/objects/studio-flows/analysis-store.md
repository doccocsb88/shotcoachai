---
type: object
cluster: studio-flows
universe: live
status: verified
verified_at: 2026-12-08
commit: fd18c2f
description: Zustand session store for active photo, current analysis/edit, 20-item history, and selected AI tool.
entity: src/core/store/analysisStore.ts
---

# AnalysisStore

Zustand store (`useAnalysisStore`) coordinating the active studio photo, current `AnalysisResult`, persisted `recentResults`, and selected `PhotoAiTool`.

## Why this shape

Keeps transient capture/edit state decoupled from React Navigation params so multi-screen flows (`Camera` -> `Preview` -> `Analyzing` -> `AnalysisResult` -> `GeneratedResult`) share mutable progress without serializing large image URIs through route params.

## Shape

- Live fields: `currentPhoto`, `currentResult`, `recentResults` (capped at 20 on `addRecentResult`), `isAnalyzing`, `error`, `historyLoaded`, `selectedPhotoAiTool`, `selectedPhotoAiInstruction`, `coachPreferences`.
- Selecting a new photo (`setCurrentPhoto`) or `clearCurrent()` resets `selectedPhotoAiTool` to `DEFAULT_PHOTO_AI_TOOL_ID` (`'ai_coach'`) and clears `selectedPhotoAiInstruction`.
- Leftover fields still present: `cameraMode` (`'classic' | 'pose_ai'`, used in `CameraScreen.tsx`) and `poseAiSelectedTemplateId` (used only by leftover `PoseAssistScreen.tsx`), separate from `AppNavigationProvider`'s live `cameraViewMode` (`'coach' | 'pose'`).

Citations: `src/core/store/analysisStore.ts:8-93`

## Connected to

- **owns:** `CoachMode`, `DEFAULT_COACH_MODE`, `CameraMode` (leftover)
- **owned-by:** app-wide singleton store
- **joins:** `AnalysisResult`, `PhotoAiTool`, `CoachPreferences`, `historyStorage` (`hydrateHistory`, `persistHistory`)
- **looks-like-but-is-not:** `useStudioThemeStore` (UI theme/toast store) and `AppNavigationProvider` (`cameraViewMode`, `selectedPose`, `selectedRecipe`)

## If you change this

- **Hits:** `src/features/analysis/useAnalyzePhoto.ts`, `src/features/photo-preview/PhotoPreviewScreen.tsx`, `src/features/result/GeneratedResultScreen.tsx`, `src/features/history/HistoryScreen.tsx`, `src/core/navigation/AppNavigationProvider.tsx`
- **Does not hit:** `UserManager`, `PurchaseService`, or `PoseCollection` state

## Surfaces

| Surface | Role |
|---|---|
| Studio screens & hooks | reads/mutates `currentPhoto`, `currentResult`, `selectedPhotoAiTool` |
| `HistoryScreen` | triggers `hydrateHistory()` and `removeRecentResult()` |
| `historyStorage.ts` | persists `recentResults` on add/remove/hydrate |

## See

- Source: [src/core/store/analysisStore.ts](../../../src/core/store/analysisStore.ts)
- History persistence: [src/services/storage/historyStorage.ts](../../../src/services/storage/historyStorage.ts)
