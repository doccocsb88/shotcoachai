---
type: process
status: verified
verified_at: 2026-12-08
commit: fd18c2f
description: Offline pose asset pipeline converting ../pose/collections into bundled WebP + generated TS catalogs.
consumes: [../objects/pose-library/pose-asset-pipeline.md]
produces: [../objects/pose-library/pose-and-collection.md]
---

# pose-catalog-generation

Convert source pose photos and outlines in `../pose/collections` into WebP and regenerate the bundled TypeScript asset map and collection data.

## Input → Movement → Output

Source JPG/PNG files and collection metadata in the external sibling directory `../pose/collections` are converted to `.webp` via `cwebp`, copied into `assets/pose-collection/collections/`, and compiled into static `require(...)` TypeScript modules under `src/features/pose-collection/generated/` for Metro bundling.

## Why this shape

React Native Metro cannot dynamically `require(variablePath)` at runtime; generating `poseAssetMap.ts` and `poseCollectionsData.ts` keeps ~100+ WebP pose images and outlines tree-shakeable and type-checked.

## Steps

1. Ensure `cwebp` is installed (`brew install webp`) and source collections exist in `../pose/collections` (`scripts/convert-pose-assets-to-webp.mjs:26-41`).
2. Run `npm run convert:poses:webp` to encode `beauty__*.jpg` (`-q 85`) and `outline__*.png` (`-lossless -exact`) to `.webp` (`scripts/convert-pose-assets-to-webp.mjs:45-90`).
3. Run `npm run generate:poses` (`scripts/generate-pose-catalog.mjs`) to normalize scene/mood/framing/angle taxonomies, sync WebP assets to `assets/pose-collection/collections/`, and regenerate `src/features/pose-collection/generated/poseAssetMap.ts` and `poseCollectionsData.ts` (`scripts/generate-pose-catalog.mjs:14-98`, `package.json:13-14`).
4. Run `npm run typecheck` to confirm generated modules still match `PoseCollection[]` in `poseCollectionTypes.ts`.

## If you change this

- **Hits:** `scripts/convert-pose-assets-to-webp.mjs`, `scripts/generate-pose-catalog.mjs`, `assets/pose-collection/collections/`, `src/features/pose-collection/generated/poseAssetMap.ts`, `src/features/pose-collection/generated/poseCollectionsData.ts`, `src/features/pose-collection/poseCollectionTypes.ts`
- **Does not hit:** Runtime API services, `PhotoRecipe`, or `AnalysisResult`

## Surfaces

| Surface | Role |
|---|---|
| `../pose/collections` (external) | source pose photos, outlines, and metadata |
| `scripts/convert-pose-assets-to-webp.mjs`, `scripts/generate-pose-catalog.mjs` | CLI asset conversion & TS codegen |
| `poseCollectionCatalog.ts` | consumes generated `poseAssetMap` & `POSE_COLLECTIONS` at runtime |

## See

- Objects: [pose-asset-pipeline](../objects/pose-library/pose-asset-pipeline.md), [pose-and-collection](../objects/pose-library/pose-and-collection.md)
- Sources: [scripts/generate-pose-catalog.mjs](../../scripts/generate-pose-catalog.mjs), [scripts/convert-pose-assets-to-webp.mjs](../../scripts/convert-pose-assets-to-webp.mjs)
