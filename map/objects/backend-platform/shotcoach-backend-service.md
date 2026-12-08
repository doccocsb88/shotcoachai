---
type: object
cluster: backend-platform
universe: live
status: verified
verified_at: 2026-12-08
commit: fd18c2f
description: Image preparation & backend orchestration (shotCoachBackendService, DirectCoachService) plus leftover/ghost openai wrappers.
entity: src/services/api/shotCoachBackendService.ts
---

# ShotCoachBackendService

Backend orchestration layer (`shotCoachBackendService.ts`, `DirectCoachService.ts`) handling local image resize, base64 encoding, persistent original storage, API calls, and output caching.

## Why this shape

Separating image preparation (`src/services/image/*`) and DTO mapping from `ApiClient` keeps timeouts bounded per step (`20s` local steps, `90s` analyze, `300s` image generation) and isolates backend response shapes from UI screens.

## Shape

- Live orchestrators (`shotCoachBackendService.ts`): `analyzePhotoWithBackend`, `generateDirectCoachImageWithBackend`, `generateEditedImageWithBackend`, `generateToolEditedImageWithBackend`, `applyRecipeWithBackend`.
- `DirectCoachService`: builds live camera coach mode prompts (`composition | frame | angle | pose | comprehensive`) and forwards to `generateDirectCoachImage` -> `generateDirectCoachImageWithBackend`.
- **Leftover wrappers** in `src/services/openai/`: `analyzePhoto.ts` (delegates to `analyzePhotoWithBackend`, unless `EXPO_PUBLIC_ANALYSIS_PROVIDER` is `'mock' | 'testing_mockup'`) and `generateImage.ts` (thin pass-through to `shotCoachBackendService`).
- **Ghost** files in `src/services/openai/` (0 callers in `src/`): `mockAnalysis.ts`, `promptBuilder.ts`, `responseParser.ts` (only used by `shouldUseMockupApi()`), `testingMockupApi.ts`.

Citations: `src/services/api/shotCoachBackendService.ts:23-450`, `src/services/coach/DirectCoachService.ts:9-120`, `src/services/openai/analyzePhoto.ts:11-46`, `src/services/openai/generateImage.ts:8-54`

## Connected to

- **owns:** `prepareImagePayload`, `mapAnalyzeResponseToResult`
- **owned-by:** service layer called by hooks/screens
- **joins:** `ApiClient`, `src/services/image/` (`resizeImage.ts`, `fileToBase64.ts`, `persistentImage.ts`, `saveBase64Image.ts`), `AnalysisResult`, `CoachPreferences`
- **looks-like-but-is-not:** direct client-side OpenAI SDK calls (no client-side OpenAI API calls exist in live production paths)

## If you change this

- **Hits:** `src/features/analysis/useAnalyzePhoto.ts`, `src/features/camera/CameraScreen.tsx`, `src/features/result/GeneratedResultScreen.tsx`, `src/services/api/ApiClient.ts`, `src/services/image/resizeImage.ts`, `src/models/analysis.ts`
- **Does not hit:** `PurchaseService`, `AdsManager`, or `PoseCollection`

## Surfaces

| Surface | Role |
|---|---|
| `useAnalyzePhoto.ts` | calls `analyzePhoto` (`aiCoach`) |
| `CameraScreen.tsx` | calls `DirectCoachService.generateCoachImage` |
| `GeneratedResultScreen.tsx` | calls `generateToolEditedImageWithBackend`, `applyRecipeWithBackend`, `generateEditedImage` |

## See

- Backend service: [src/services/api/shotCoachBackendService.ts](../../../src/services/api/shotCoachBackendService.ts)
- Direct coach service: [src/services/coach/DirectCoachService.ts](../../../src/services/coach/DirectCoachService.ts)
- Leftover wrappers: [src/services/openai/analyzePhoto.ts](../../../src/services/openai/analyzePhoto.ts)
- Image helper: [src/services/image/resizeImage.ts](../../../src/services/image/resizeImage.ts)
