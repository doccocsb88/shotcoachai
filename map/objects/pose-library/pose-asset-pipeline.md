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

- External bundled source (outside this repo): `../pose/collections` relative to repo root for legacy bundled packs (`girl_*`, `couple_*`).
- External R2 staging (outside this repo): `../shotcoachai-r2-assets/pose-collection/` (configurable via `POSE_R2_ASSETS_DIR`) temporarily holds `collections/<id>/` before publishing. `publish-pose-catalog.mjs` fetches the live R2 `catalog.json`, merges new/updated packs (or `--remove`s old ones), uploads assets + `catalog.json`, verifies HTTP 200 on R2, and automatically deletes the local staging folder and temporary `catalog.json` unless `--keep-local` or `--no-verify` is passed.
- Requires `cwebp` (`brew install webp`) on PATH or `/opt/homebrew/bin/cwebp`.
- Bundled generator copies/encodes photos at quality `85` and outlines lossless WebP into `assets/pose-collection/collections/`, then overwrites `src/features/pose-collection/generated/poseAssetMap.ts` and `poseCollectionsData.ts` (never hand-edit generated files). R2 publisher (`publish-pose-catalog.mjs`) and merger (`merge-travel-poses.mjs`) read from live R2 `catalog.json` + `../shotcoachai-r2-assets/pose-collection/` via `scripts/lib/pose-catalog-builder.mjs`.

Citations: `scripts/generate-pose-catalog.mjs:13-32`, `scripts/lib/pose-catalog-builder.mjs:5-38`, `scripts/publish-pose-catalog.mjs:1-40`, `scripts/merge-travel-poses.mjs:1-30`, `scripts/convert-pose-assets-to-webp.mjs:22-55`, `src/features/pose-collection/generated/poseAssetMap.ts:1-6`, `src/features/pose-collection/generated/poseCollectionsData.ts:1-12`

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
| `npm run publish:poses` | merges with live R2 `catalog.json`, uploads assets, verifies HTTP 200, and deletes local staging assets |
| `node scripts/merge-travel-poses.mjs` | fetches live R2 `catalog.json` + any local staging packs into `poseCollectionsData.ts` fallback |
| `../shotcoachai-r2-assets/pose-collection` (external) | temporary R2 pose staging area (auto-cleaned after verified publish) |

## See

- Generator script: [scripts/generate-pose-catalog.mjs](../../../scripts/generate-pose-catalog.mjs)
- R2 catalog builder & publisher: [scripts/lib/pose-catalog-builder.mjs](../../../scripts/lib/pose-catalog-builder.mjs), [scripts/publish-pose-catalog.mjs](../../../scripts/publish-pose-catalog.mjs)
- WebP converter: [scripts/convert-pose-assets-to-webp.mjs](../../../scripts/convert-pose-assets-to-webp.mjs)
- Generated asset map: [src/features/pose-collection/generated/poseAssetMap.ts](../../../src/features/pose-collection/generated/poseAssetMap.ts)
