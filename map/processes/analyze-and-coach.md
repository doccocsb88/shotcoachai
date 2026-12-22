---
type: process
status: verified
verified_at: 2026-12-08
commit: fd18c2f
description: Live camera AI Coach reference loop and gallery critique analysis -> GeneratedResult flow.
consumes: [../objects/studio-flows/coach-preferences.md, ../objects/monetization-growth/user-access-state.md, ../objects/backend-platform/api-client.md]
produces: [../objects/studio-flows/analysis-result.md, ../objects/studio-flows/analysis-store.md, ../objects/backend-platform/shotcoach-backend-service.md]
---

# analyze-and-coach

Run either the live camera AI Coach reference/reshoot loop or the gallery/preview critique pipeline (`AnalyzingScreen` -> `AnalysisResultScreen` -> `GeneratedResultScreen`).

## Input → Movement → Output

A captured or picked `PickedPhoto` plus `CoachMode` and optional `CoachPreferences` enter via `CameraScreen` or `PhotoPreviewScreen`. Depending on entry path, the app calls `DirectCoachService.generateCoachImage` (`/api/v1/coach/direct-edit`) for a visual reference overlay or `useAnalyzePhoto` -> `analyzePhotoWithBackend` (`/api/v1/coach/analyze`) for structured suggestions. Output is stored as an `AnalysisResult` in `useAnalysisStore` and `@shotcoach/history`, then viewed in `AnalysisResultScreen` / `GeneratedResultScreen`.

## Why this shape

Live camera coaching (`USE_DIRECT_COACH_FLOW = true`) skips the text critique screen so the shooter immediately sees an on-camera visual target for a reshoot without paying a second API round-trip when taking the follow-up photo.

## Steps

1. Gate capture or import via `UserManager.canStartCapture()`; if exhausted, open `DirectStore` paywall (`src/features/camera/CameraScreen.tsx:352-389`).
2. **Live Camera Coach path:** `CameraScreen` (`intent.type === 'coach'`) calls `DirectCoachService.generateCoachImage` (`src/services/coach/DirectCoachService.ts:105-120`) -> `generateDirectCoachImageWithBackend` (`/api/v1/coach/direct-edit`), stores `coachReferenceUri` via `handleCoachReferenceCreated`, auto-saves the Before/After coach reference (`COACH REF`) to Saved Studio (`addRecentResult`), and displays the reference card in the top-right corner with **Delete Ref** (`clearCoachReference`) and **Expand to Ghost Overlay** (full-viewfinder translucent overlay with opacity slider and collapse/delete controls) actions. Once `coachReferenceUri` is active, subsequent shutter taps save full-resolution photos directly to the device Photo Library via `saveImageToLibrary`, persist a copy and auto-save to Saved Studio (`COACH SHOT`), emit tracking + toast feedback (`Saved photo to Library ✓`), and run `RatingManager` / `AdsManager` prompts in place without leaving the camera (`src/features/camera/CameraScreen.tsx`).
3. **Preview Critique path:** `PhotoPreviewScreen` (`ai_coach`) -> `Analyzing` -> `useAnalyzePhoto` (`src/features/analysis/useAnalyzePhoto.ts:18-66`). Note `useAnalyzePhoto` itself branches: when `selectedPhotoAiTool === 'ai_coach'`, it also invokes `DirectCoachService.generateCoachImage` into a synthetic 1-suggestion `AnalysisResult`; otherwise it calls `analyzePhotoWithBackend` (`/api/v1/coach/analyze`).
4. From `AnalysisResultScreen`, picking a suggestion opens `GeneratedResultScreen`, which calls `generateEditedImage` (`/api/v1/images/edit`) when no cached `getStoredGenerationUri` exists (`src/features/result/GeneratedResultScreen.tsx:164-265`).
5. On completion, `GeneratedResultScreen` increments `UserManager.trackCaptureCompleted()` (for `direct_coach:`), merges `suggestionGenerations`, persists via `addRecentResult`, and on save/share invokes `RatingManager.tryPromptAfterDelight()` or `AdsManager.showInterstitialIfAppropriate()` (`src/features/result/GeneratedResultScreen.tsx:279-302`).

## If you change this

- **Hits:** `src/features/camera/CameraScreen.tsx`, `src/features/analysis/useAnalyzePhoto.ts`, `src/services/coach/DirectCoachService.ts`, `src/services/api/shotCoachBackendService.ts`, `src/features/result/GeneratedResultScreen.tsx`
- **Does not hit:** `src/features/pose-collection/` or `src/services/photo-recipes/`

## Surfaces

| Surface | Role |
|---|---|
| `CameraScreen` | captures shot, displays live coach ref card or ghost overlay (expand/collapse/delete), and saves follow-up shots directly to Photo Library |
| `useAnalyzePhoto` | executes preview analysis and updates `useAnalysisStore` |
| `GeneratedResultScreen` | generates/displays before-after edit, saves to history, triggers rating/ads |

## See

- Objects: [analysis-result](../objects/studio-flows/analysis-result.md), [coach-preferences](../objects/studio-flows/coach-preferences.md), [shotcoach-backend-service](../objects/backend-platform/shotcoach-backend-service.md)
- Sources: [CameraScreen.tsx](../../src/features/camera/CameraScreen.tsx), [useAnalyzePhoto.ts](../../src/features/analysis/useAnalyzePhoto.ts), [GeneratedResultScreen.tsx](../../src/features/result/GeneratedResultScreen.tsx)
