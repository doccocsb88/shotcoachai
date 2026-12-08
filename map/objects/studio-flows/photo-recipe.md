---
type: object
cluster: studio-flows
universe: live
status: verified
verified_at: 2026-12-08
commit: fd18c2f
description: Film simulation preset model (Films tab / PhotoRecipe) with V1 and V2 prompt paths and ghost root JSON.
entity: src/models/photoRecipe.ts
---

# PhotoRecipe

Film-style color-grading preset (`PhotoRecipe`), surfaced in the UI as the **Films** tab (`RecipeListScreen` / `RecipeDetailScreen`).

## Why this shape

`PhotoRecipe` carries both legacy V1 (`title`, `recipeParameters`, `promptPreset`) and Fujifilm-style V2 (`name`, `filmSimulation`, `whiteBalance`, `colorChromeEffect`, numeric tone sliders) fields so existing recipes work while prompt generation switches via env flag.

## Shape

- Runtime prompt selection in `createPhotoRecipeResult` checks `process.env.EXPO_PUBLIC_PHOTO_RECIPE_VERSION === 'v2'` (`buildPhotoRecipePromptV2` vs leftover V1 `buildPhotoRecipePrompt`).
- `PHOTO_RECIPES` in `photoRecipeLibrary.ts` defines the catalog; note early entries (e.g. `coastal-blue-day`) currently repeat V2 property keys inside the JS object literal.
- Root `v2_recipes.json` has zero imports in `src/` (**ghost**).

Citations: `src/models/photoRecipe.ts:71-101`, `src/core/navigation/createFlowResult.ts:59-61`, `src/services/photo-recipes/photoRecipeLibrary.ts:7-45`, `src/services/photo-recipes/photoRecipePromptBuilderV2.ts:4-13`

## Connected to

- **owns:** `RecipeCategory`, `RecipeParameters` (V1), `PromptPreset` (V1), `RecipeParametersV2` (V2), `PHOTO_RECIPES`
- **owned-by:** `AppNavigationProvider` (`selectedRecipe`)
- **joins:** `createPhotoRecipeResult` (`analysisId: recipe:${recipe.id}:...`), `UserManager` (`FREE_PHOTO_RECIPE_COUNT`, `usedRecipes`), `TrackingManager` (`flow_type: 'photo_recipe'`)
- **looks-like-but-is-not:** `v2_recipes.json` at repo root (unreferenced **ghost** file; runtime reads `photoRecipeLibrary.ts`)

## If you change this

- **Hits:** `src/services/photo-recipes/photoRecipeLibrary.ts`, `src/services/photo-recipes/photoRecipePromptBuilder.ts` (V1), `src/services/photo-recipes/photoRecipePromptBuilderV2.ts` (V2), `src/features/photo-recipes/RecipeListScreen.tsx`, `src/features/photo-recipes/RecipeDetailScreen.tsx`, `src/services/api/ApiClient.ts` (`RecipeApplyRequest`)
- **Does not hit:** `src/models/photoAiTool.ts` or `src/features/pose-collection/`

## Surfaces

| Surface | Role |
|---|---|
| `RecipeListScreen`, `RecipeDetailScreen` | browses, gates free vs Pro, and launches recipe generation or camera shoot |
| `createFlowResult.ts` | constructs `AnalysisResult` and chooses V1/V2 prompt builder |
| `shotCoachBackendService` | sends `recipe` payload to backend recipe-apply endpoint |

## See

- Source: [src/models/photoRecipe.ts](../../../src/models/photoRecipe.ts)
- Library: [src/services/photo-recipes/photoRecipeLibrary.ts](../../../src/services/photo-recipes/photoRecipeLibrary.ts)
- V2 prompt builder: [src/services/photo-recipes/photoRecipePromptBuilderV2.ts](../../../src/services/photo-recipes/photoRecipePromptBuilderV2.ts)
- V1 prompt builder (leftover): [src/services/photo-recipes/photoRecipePromptBuilder.ts](../../../src/services/photo-recipes/photoRecipePromptBuilder.ts)
