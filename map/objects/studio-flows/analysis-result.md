---
type: object
cluster: studio-flows
universe: live
status: verified
verified_at: 2026-12-08
commit: fd18c2f
description: Core session, AI critique, and generated edit payload persisted in Saved history.
entity: src/models/analysis.ts
---

# AnalysisResult

Core result record for all four studio flows (`aiCoach`, `poseGuide`, `photoRecipe`, `editingTool`), persisted to the **Saved** tab (`HistoryScreen`).

## Why this shape

One unified shape lets `GeneratedResultScreen`, `ImageResultView`, and `historyStorage` render and store AI Coach critiques, Film recipes, and Darkroom edits identically while preserving multi-suggestion edits and legacy saved records.

## Shape

- Discriminated at runtime by `getFlowType(result)`: explicit `flowType` wins, else `analysisId` / `sourceAnalysisId` prefix (`recipe:` -> `'photoRecipe'`, `pose:` -> `'poseGuide'`, `direct:` -> `'editingTool'`, default `'aiCoach'`).
- Multi-edit storage: `suggestionGenerations` (`SuggestionGenerationEntry[]`) is preferred over legacy single-edit `generatedImageUri` + `selectedSuggestionIndex` (`getStoredGenerationUri`, `mergeSuggestionGeneration`).
- Persistence (`historyStorage`): stores up to `HISTORY_LIMIT = 60` items **per flow type** (`capHistory`) under AsyncStorage key `@shotcoach/history`, splits multi-generation records on load, and re-resolves iOS container UUID image paths via `resolveLocalImageUri`.

Citations: `src/models/analysis.ts:197-324`, `src/services/storage/historyStorage.ts:6-172`

## Connected to

- **owns:** `Suggestion`, `ProductionPhotoAnalysis`, `CoachPhotoAnalysisV2`, `CreativeDirection`, `CoachDirectionV2`, `GenerationRecipe`, `ImageQualityEvaluation`, `SuggestionGenerationEntry`, `VisualOutput`
- **owned-by:** `useAnalysisStore` (`currentResult`, `recentResults`)
- **joins:** `createFlowResult` (`createDirectToolResult`, `createPhotoRecipeResult`), `shotCoachBackendService` (`analyzePhotoWithBackend`)
- **looks-like-but-is-not:** `CoachAnalyzeResponse` (backend wire DTO mapped into `AnalysisResult` by `shotCoachBackendService`)

## If you change this

- **Hits:** `src/services/storage/historyStorage.ts` (`normalizeHistoryShape`, `persistHistoryResultImages`), `src/core/navigation/createFlowResult.ts`, `src/features/result/AnalysisResultScreen.tsx`, `src/features/result/GeneratedResultScreen.tsx`, `src/features/history/HistoryScreen.tsx`
- **Does not hit:** `Pose` catalog definitions (captured pose shots are saved as `AnalysisResult` records with `flowType: 'poseGuide'`)

## Surfaces

| Surface | Role |
|---|---|
| `useAnalysisStore` | holds `currentResult` and `recentResults` (max `HISTORY_LIMIT = 60` per flow type; evicted/deleted entries' files in `shotcoach-images/` are removed unless still referenced) |
| `historyStorage.ts` | reads/writes `@shotcoach/history` in AsyncStorage |
| `AnalysisResultScreen`, `GeneratedResultScreen`, `HistoryScreen` | renders suggestions, before/after edits, and saved items |

## See

- Source: [src/models/analysis.ts](../../../src/models/analysis.ts)
- Persistence: [src/services/storage/historyStorage.ts](../../../src/services/storage/historyStorage.ts)
- Factory helpers: [src/core/navigation/createFlowResult.ts](../../../src/core/navigation/createFlowResult.ts)
