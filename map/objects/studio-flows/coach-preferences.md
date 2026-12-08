---
type: object
cluster: studio-flows
universe: live
status: verified
verified_at: 2026-12-08
commit: fd18c2f
description: Optional AI Coach personalization inputs (scene, gender, age, edit intensity) and coach vocabularies.
entity: src/models/coachPreferences.ts
---

# CoachPreferences

Optional shooting-context personalization (`CoachPreferences`) and coaching mode (`CoachMode`) sent with AI Coach analysis requests.

## Why this shape

All preference fields are optional (`DEFAULT_COACH_PREFERENCES = {}`) and subordinate to visual evidence in the uploaded photo so coaching stays grounded in the actual scene.

## Shape

- `CoachPreferences`: `gender`, `ageRange`, `sceneContext` (9 scenes), `editIntensity` (`'safe' | 'balanced' | 'aggressive'`), guarded by `hasCoachPreferences()`.
- `CoachMode` lives in `analysisStore.ts` (`'composition' | 'frame' | 'angle' | 'pose' | 'comprehensive'`, default `'comprehensive'`).
- UI labels live in `coachPreferenceConfig.ts`; prompt formatting (`buildCoachPersonalizationBlock`, `buildCoachDirectModeContext`) plus photography vocabularies (`COMPOSITION_REFERENCE`, `CAMERA_ANGLE_REFERENCE`) live under `src/services/coach/`.

Citations: `src/models/coachPreferences.ts:1-28`, `src/core/store/analysisStore.ts:9-10`, `src/features/camera/coachPreferenceConfig.ts:13-43`, `src/services/coach/coachPersonalizationBlock.ts:9-62`

## Connected to

- **owns:** `CoachGender`, `CoachAgeRange`, `CoachEditIntensity`, `CoachSceneContext`, option label helpers
- **owned-by:** `useAnalysisStore` (`coachPreferences`)
- **joins:** `ApiClient` (`AnalyzePhotoRequest`, `DirectEditRequest`), `DirectCoachService`, `shotCoachBackendService`
- **looks-like-but-is-not:** `PoseLocation` / `PoseQuery` in `src/models/pose.ts` (pose filtering taxonomy, separate from `CoachSceneContext`)

## If you change this

- **Hits:** `src/features/camera/coachPreferenceConfig.ts`, `src/services/coach/coachPersonalizationBlock.ts`, `src/services/api/ApiClient.ts`, `src/services/coach/DirectCoachService.ts`, backend request schema expectations
- **Does not hit:** `PhotoRecipe`, `PhotoAiTool`, or `PoseCollection`

## Surfaces

| Surface | Role |
|---|---|
| `useAnalysisStore` | holds `coachPreferences` |
| `coachPersonalizationBlock.ts` | formats subordinate prompt context when preferences are set |
| `shotCoachBackendService`, `DirectCoachService` | forwards `coachMode` and `coachPreferences` to backend |

## See

- Source: [src/models/coachPreferences.ts](../../../src/models/coachPreferences.ts)
- Config options: [src/features/camera/coachPreferenceConfig.ts](../../../src/features/camera/coachPreferenceConfig.ts)
- Personalization builder: [src/services/coach/coachPersonalizationBlock.ts](../../../src/services/coach/coachPersonalizationBlock.ts)
- Vocabularies: [src/services/coach/compositionReference.ts](../../../src/services/coach/compositionReference.ts)
