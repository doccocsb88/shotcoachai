---
type: process
status: verified
verified_at: 2026-12-08
commit: fd18c2f
description: Darkroom (PhotoAiTool) and Films (PhotoRecipe) edit flows from selection through backend generation and history.
consumes: [../objects/studio-flows/photo-ai-tool.md, ../objects/studio-flows/photo-recipe.md, ../objects/monetization-growth/user-access-state.md, ../objects/backend-platform/api-client.md]
produces: [../objects/studio-flows/analysis-result.md, ../objects/studio-flows/analysis-store.md]
---

# direct-edit-and-recipe

Execute a single-pass Darkroom (`PhotoAiTool`) edit or Film (`PhotoRecipe`) color grade and persist the generated image to Saved history.

## Input → Movement → Output

User selects an editing tool in `PhotoPreviewScreen` or a film recipe in `RecipeListScreen` / `RecipeDetailScreen`, paired with a `PickedPhoto` (from camera or gallery). `AppNavigationProvider` checks capture/recipe gates (and skips AI processing consent when `shouldUseLocalFilmEngine()` is active), constructs a synthetic `AnalysisResult` (`direct:` or `recipe:` prefix), and navigates to `GeneratedResultScreen`, which executes on-device GPU `FilmRecipeModule` for `photoRecipe` (or `/api/v1/recipes/apply` if `film_recipe_engine` Remote Config is `'ai'`) or `/api/v1/tools/edit` for Darkroom tools and saves the output.

## Why this shape

Constructing a synthetic `AnalysisResult` upfront in `createFlowResult.ts` lets Darkroom tools and Film recipes reuse `GeneratedResultScreen`, before/after slider, quota tracking, and `historyStorage` without a separate analysis step.

## Steps

1. **Darkroom (`PhotoAiTool`) entry:** `PhotoPreviewScreen` collects `selectedPhotoAiTool` + `buildDirectEditInstruction`, then `openSelectedPreviewFlow()` verifies `UserManager.canStartCapture()`, sets `createDirectToolResult(latestPhoto, tool, instruction)`, and navigates to `GeneratedResult` (`src/core/navigation/AppNavigationProvider.tsx:398-432`).
2. **Films (`PhotoRecipe`) entry:** `importAndGenerateRecipe()` / `handleSelectRecipeFromList()` checks `UserManager.canUseRecipe(recipe.id)` (opening `'locked_recipe'` paywall if gated), bypasses AI processing consent when `shouldUseLocalFilmEngine()` is true (otherwise checks `@shotcoach/ai_processing_consent`), sets `createPhotoRecipeResult(latestPhoto, recipe)`, and navigates to `GeneratedResult` (`src/core/navigation/AppNavigationProvider.tsx`).
3. Note prompt version switch: `createPhotoRecipeResult` chooses `buildPhotoRecipePromptV2` when `EXPO_PUBLIC_PHOTO_RECIPE_VERSION === 'v2'`, else leftover V1 `buildPhotoRecipePrompt` (`src/core/navigation/createFlowResult.ts:59-61`).
4. `GeneratedResultScreen` dispatches based on `flowType` / `analysisId` prefix: `photoRecipe` -> `applyRecipeLocally()` via native GPU `FilmRecipeModule` when `shouldUseLocalFilmEngine()` is true, else fallback `applyRecipeWithBackend` (`/api/v1/recipes/apply`); `editingTool` -> `generateToolEditedImageWithBackend` (`/api/v1/tools/edit`) (`src/features/result/GeneratedResultScreen.tsx`).
5. On success, `GeneratedResultScreen` calls `trackCaptureCompleted()` + `trackAiToolUsed()` or `trackRecipeUsed()`, saves `historyResult` to `addRecentResult()` (`@shotcoach/history`), and emits `studio_gen_success` (`src/features/result/GeneratedResultScreen.tsx:279-302`).

## If you change this

- **Hits:** `src/core/navigation/createFlowResult.ts`, `src/core/navigation/AppNavigationProvider.tsx`, `src/features/result/GeneratedResultScreen.tsx`, `src/services/photo-recipes/localFilmRecipeService.ts`, `src/services/firebase/remoteConfigService.ts`, `src/services/api/shotCoachBackendService.ts`, `src/services/user/UserManager.ts`
- **Does not hit:** `src/features/analysis/useAnalyzePhoto.ts` or `src/features/pose-collection/`

## Surfaces

| Surface | Role |
|---|---|
| `PhotoPreviewScreen`, `RecipeDetailScreen` | gathers tool/recipe + consent + photo |
| `AppNavigationProvider`, `createFlowResult` | gates quotas and constructs synthetic `AnalysisResult` |
| `GeneratedResultScreen` | executes backend edit, updates `UserManager`, persists history |

## See

- Objects: [photo-ai-tool](../objects/studio-flows/photo-ai-tool.md), [photo-recipe](../objects/studio-flows/photo-recipe.md), [analysis-result](../objects/studio-flows/analysis-result.md)
- Sources: [createFlowResult.ts](../../src/core/navigation/createFlowResult.ts), [AppNavigationProvider.tsx](../../src/core/navigation/AppNavigationProvider.tsx), [GeneratedResultScreen.tsx](../../src/features/result/GeneratedResultScreen.tsx)
