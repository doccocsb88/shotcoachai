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
- `PHOTO_RECIPES` in `photoRecipeLibrary.ts` defines all 40 recipes (22 original + 18 cross-brand profiles across daylight, portrait, street, night, and monochrome) with normalized V2 optical dials (`filmSimulation`, `whiteBalance`, `dynamicRange`, `colorChromeEffect`, `colorChromeFXBlue`, `highlight`, `shadow`, `color`, `clarity`, `sharpness`, `noiseReduction`, `grain`, `exposureCompensation`, `vignette`).
- Local GPU execution (`localFilmRecipeParams.ts`, `localFilmRecipeService.ts`) maps each `PhotoRecipe` to `LocalFilmRecipeParams` (shared 33³ 3D LUTs + 11 WB presets + 512×512 grain + parametric shader dials including linear `exposureBias` EV compensation and optical radial `vignette`) and invokes native `FilmRecipeModule` (`ios/AIPhotoCoach/FilmRecipeModule.swift` + `FilmRecipeKernels.ci.metal` on iOS; `android/app/src/main/java/co/q7labs/shotcoachai/FilmRecipeModule.kt` + `FilmRecipeGlRenderer.kt` on Android).
- Under the local engine (`film_recipe_engine === 'local'`), tapping a card opens `FilmPhotoSourceSheet` (Choose from Library / Shoot with Camera / EXIF Specs). Library routes to `FilmStudioScreen` (single-screen interactive darkroom with 2-tier resolution `1280` preview / `3840` export, 16-entry LRU preview cache, `FilmStudioStrip`, `FilmIntensitySlider` `0–100%`, Press-and-Hold `ORIGINAL` / Split `BeforeAfterSlider`, and Try-Before-You-Buy PRO gating at Save/Share). Shoot with Camera routes to `LiveFilmCameraScreen` (`LiveFilmCameraView` backed by `MTKView` + `AVCaptureSession` + `LiveFilmShader.metal` on iOS and `GLSurfaceView` + CameraX `SurfaceTexture` GLES 3.0 on Android) for 30–60fps real-time grading, applying `exposureCompensation` to the hardware sensor (`setExposureTargetBias` / `setExposureCompensationIndex`) with anti-double-EV handoff (zeroing shader `exposureBias` in live preview and post-capture grading when hardware sensor EV is active, falling back to shader EV otherwise) and capturing an ungraded full-res photo into `FilmStudioScreen` with `initialIntensity`. Previewing/capturing does not burn capture quota or write History.
- Remote Config flag `film_recipe_engine` (`'local' | 'ai'`, default `'local'`) acts as an instant kill-switch back to `RecipeDetailScreen` → `GeneratedResultScreen` → `applyRecipeWithBackend`.
- Root `v2_recipes.json` has zero imports in `src/` (**ghost**).

Citations: `src/models/photoRecipe.ts:71-101`, `src/core/navigation/createFlowResult.ts:59-61`, `src/services/photo-recipes/photoRecipeLibrary.ts:7-45`, `src/services/photo-recipes/photoRecipePromptBuilderV2.ts:4-13`

## Connected to

- **owns:** `RecipeCategory`, `RecipeParameters` (V1), `PromptPreset` (V1), `RecipeParametersV2` (V2), `PHOTO_RECIPES`
- **owned-by:** `AppNavigationProvider` (`selectedRecipe`)
- **joins:** `createPhotoRecipeResult` (`analysisId: recipe:${recipe.id}:...`), `UserManager` (`FREE_PHOTO_RECIPE_COUNT`, `usedRecipes`), `TrackingManager` (`flow_type: 'photo_recipe'`)
- **looks-like-but-is-not:** `v2_recipes.json` at repo root (unreferenced **ghost** file; runtime reads `photoRecipeLibrary.ts`)

## If you change this

- **Hits:** `src/services/photo-recipes/photoRecipeLibrary.ts`, `src/services/photo-recipes/localFilmRecipeParams.ts`, `src/services/photo-recipes/localFilmRecipeService.ts`, `src/services/photo-recipes/photoRecipePromptBuilder.ts` (V1), `src/services/photo-recipes/photoRecipePromptBuilderV2.ts` (V2), `src/features/photo-recipes/RecipeListScreen.tsx`, `src/features/photo-recipes/RecipeDetailScreen.tsx`, `src/features/photo-recipes/FilmStudioScreen.tsx`, `src/features/photo-recipes/LiveFilmCameraScreen.tsx`, `src/features/photo-recipes/components/LiveFilmCameraView.tsx`, `src/features/photo-recipes/components/FilmPhotoSourceSheet.tsx`, `src/features/photo-recipes/components/FilmStudioStrip.tsx`, `src/features/photo-recipes/components/FilmIntensitySlider.tsx`, `src/services/api/ApiClient.ts` (`RecipeApplyRequest`)
- **Does not hit:** `src/models/photoAiTool.ts` or `src/features/pose-collection/`

## Surfaces

| Surface | Role |
|---|---|
| `RecipeListScreen`, `FilmPhotoSourceSheet` | browses 40 profiles and routes straight to Library, Live Camera, or EXIF Specs |
| `LiveFilmCameraScreen`, `LiveFilmCameraView` | real-time 30–60fps GPU film viewfinder (iOS Metal / Android CameraX + GLES 3.0) with 40-recipe hot-switch, 0–100% strength, tap-to-focus, zoom, flash, and ungraded capture to `FilmStudioScreen` |
| `FilmStudioScreen`, `FilmStudioStrip`, `FilmIntensitySlider` | interactive local darkroom with instant 40-recipe switching, 0–100% strength, hold/split compare, and Try-Before-You-Buy PRO Save/Share |
| `RecipeDetailScreen` | EXIF optical dial spec sheet (`asSheet` modal in FilmStudio or full-screen fallback for `'ai'` mode) |
| `createFlowResult.ts` | constructs `AnalysisResult` and chooses V1/V2 prompt builder |
| `localFilmRecipeService.ts` | normalizes recipe dials and runs on-device GPU `FilmRecipeModule` (iOS Core Image + Metal / Android GLES 3.0) |
| `shotCoachBackendService` | sends `recipe` payload to backend recipe-apply endpoint when `film_recipe_engine` is `'ai'` |

## See

- Source: [src/models/photoRecipe.ts](../../../src/models/photoRecipe.ts)
- Live camera screen: [src/features/photo-recipes/LiveFilmCameraScreen.tsx](../../../src/features/photo-recipes/LiveFilmCameraScreen.tsx)
- Live camera native view: [src/features/photo-recipes/components/LiveFilmCameraView.tsx](../../../src/features/photo-recipes/components/LiveFilmCameraView.tsx)
- Studio screen: [src/features/photo-recipes/FilmStudioScreen.tsx](../../../src/features/photo-recipes/FilmStudioScreen.tsx)
- Source sheet: [src/features/photo-recipes/components/FilmPhotoSourceSheet.tsx](../../../src/features/photo-recipes/components/FilmPhotoSourceSheet.tsx)
- Library: [src/services/photo-recipes/photoRecipeLibrary.ts](../../../src/services/photo-recipes/photoRecipeLibrary.ts)
- Local engine service: [src/services/photo-recipes/localFilmRecipeService.ts](../../../src/services/photo-recipes/localFilmRecipeService.ts)
- Local parameter mapper: [src/services/photo-recipes/localFilmRecipeParams.ts](../../../src/services/photo-recipes/localFilmRecipeParams.ts)
- V2 prompt builder: [src/services/photo-recipes/photoRecipePromptBuilderV2.ts](../../../src/services/photo-recipes/photoRecipePromptBuilderV2.ts)
- V1 prompt builder (leftover): [src/services/photo-recipes/photoRecipePromptBuilder.ts](../../../src/services/photo-recipes/photoRecipePromptBuilder.ts)
- Reference catalog: [docs/FILM_RECIPES_REFERENCE.md](../../../docs/FILM_RECIPES_REFERENCE.md)
- Live camera handoff plan: [docs/LIVE_FILM_CAMERA_PLAN.md](../../../docs/LIVE_FILM_CAMERA_PLAN.md)
