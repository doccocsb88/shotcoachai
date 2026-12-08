---
type: object
cluster: pose-library
universe: live
status: verified
verified_at: 2026-12-08
commit: fd18c2f
description: Offline scripts that convert sibling pose assets to WebP and generate poseAssetMap.ts & poseCollectionsData.ts.
entity: scripts/generate-pose-catalog.mjs
---

# Pose Asset Pipeline

Build-time asset generator converting external pose photos/outlines into bundled WebP files and static `require(...)` TypeScript maps.

## Why this shape

React Native Metro requires static `require()` paths at bundle time, so `generate-pose-catalog.mjs` emits `poseAssetMap.ts` and `poseCollectionsData.ts` directly from an external sibling folder rather than loading dynamic paths at runtime.

## Shape

- External input directory (outside this repo): `../pose/collections` relative to repo root (configurable on `convert-pose-assets-to-webp.mjs` via `--collections-dir`).
- Requires `cwebp` (`brew install webp`) on PATH or `/opt/homebrew/bin/cwebp`.
- Copies/encodes photos at quality `85` and outlines lossless WebP into `assets/pose-collection/collections/`, then overwrites `src/features/pose-collection/generated/poseAssetMap.ts` and `poseCollectionsData.ts` (never hand-edit generated files).

Citations: `scripts/generate-pose-catalog.mjs:13-32`, `scripts/convert-pose-assets-to-webp.mjs:22-55`, `src/features/pose-collection/generated/poseAssetMap.ts:1-6`, `src/features/pose-collection/generated/poseCollectionsData.ts:1-12`

## Connected to

- **owns:** `src/features/pose-collection/generated/poseAssetMap.ts`, `src/features/pose-collection/generated/poseCollectionsData.ts`, `assets/pose-collection/collections/`
- **owned-by:** `package.json` scripts (`generate:poses`, `convert:poses:webp`)
- **joins:** `poseCollectionCatalog.ts`
- **looks-like-but-is-not:** `src/features/pose-collection/pose_collection_seed.json` & `poseImageSource.ts` (older blurred-JPG seed set)

## If you change this

- **Hits:** `src/features/pose-collection/poseCollectionTypes.ts` (generated output conforms to `PoseCollection[]`), `src/features/pose-collection/poseCollectionCatalog.ts`, Metro bundle size
- **Does not hit:** Runtime APIs, `PhotoRecipe`, or `AnalysisResult`

## Surfaces

| Surface | Role |
|---|---|
| `npm run convert:poses:webp` | converts JPG/PNG sources in `../pose/collections` to WebP |
| `npm run generate:poses` | syncs `assets/pose-collection/collections/` and regenerates TS files |
| `../pose/collections` (external) | source photos & outlines consumed by both scripts |

## See

- Generator script: [scripts/generate-pose-catalog.mjs](../../../scripts/generate-pose-catalog.mjs)
- WebP converter: [scripts/convert-pose-assets-to-webp.mjs](../../../scripts/convert-pose-assets-to-webp.mjs)
- Generated asset map: [src/features/pose-collection/generated/poseAssetMap.ts](../../../src/features/pose-collection/generated/poseAssetMap.ts)
