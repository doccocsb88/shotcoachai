---
type: object
cluster: pose-library
universe: live
status: verified
verified_at: 2026-12-08
commit: fd18c2f
description: Live Pose & PoseCollection domain/query layer plus explicit leftover and ghost pose modules.
entity: src/models/pose.ts
---

# Pose and PoseCollection

Pose guide catalog (`Pose`, `PoseCollection`, `PoseQuery`) used for browsing curated poses and projecting outline overlays inside `CameraScreen` (`viewMode: 'pose'`).

## Why this shape

`poseCollectionCatalog.ts` hydrates static asset keys from generated JSON/TS data into `ImageSourcePropType` objects once at startup, while `poseLibrary.ts` provides pure filtering/search over published poses.

## Shape

- Live model & hydration: `Pose` / `PoseQuery` (`src/models/pose.ts`), `PoseCollection` / `PoseCollectionEntry` (`poseCollectionTypes.ts`), `poseCollectionCatalog.ts` (hydrates `POSE_COLLECTIONS` with `poseAssetMap`), and `poseLibrary.ts` (`queryPoses`, `getFeaturedPoses`, `searchGlobalPoses`).
- **Leftover**: `PoseAssistScreen.tsx` + `poseImageSource.ts` (hardcoded `001..077` blurred JPG map) + `pose_collection_seed.json` (1124-line seed array).
- **Ghost (0 references in `src/`)**: `poseCatalog.ts`, `poseCatalogYoungWomen.ts`, and standalone `PoseDetailScreen.tsx` (only referenced by its own `PoseDetailScreenHeader.tsx`; live browsing goes through `PoseCollectionDetailScreen` -> `CameraScreen`).

Citations: `src/models/pose.ts:20-57`, `src/features/pose-collection/poseCollectionTypes.ts:5-25`, `src/features/pose-collection/poseCollectionCatalog.ts:24-95`, `src/features/pose-collection/poseLibrary.ts:4-95`

## Connected to

- **owns:** `POSE_LOCATION_TABS`, `PoseQuery`, `HydratedPoseCollection`
- **owned-by:** `AppNavigationProvider` (`selectedPose`, `cameraViewMode`)
- **joins:** `src/features/pose-collection/generated/poseCollectionsData.ts`, `src/features/pose-collection/generated/poseAssetMap.ts`
- **looks-like-but-is-not:** `poseCatalog.ts` / `poseCatalogYoungWomen.ts` / `PoseDetailScreen.tsx` (**ghost** files — do not wire new UI against them)

## If you change this

- **Hits:** `src/features/pose-collection/PoseCollectionScreen.tsx`, `src/features/pose-collection/PoseCollectionDetailScreen.tsx`, `src/features/home/HomeScreen.tsx`, `src/features/camera/CameraScreen.tsx`, `src/core/navigation/AppNavigationProvider.tsx`
- **Does not hit:** `AnalysisResult`, `PhotoAiTool`, or `shotCoachBackendService` (pose guide overlay runs locally without backend AI)

## Surfaces

| Surface | Role |
|---|---|
| `HomeScreen`, `PoseCollectionScreen`, `PoseCollectionDetailScreen` | browses collections, filters, and selects a `Pose` |
| `CameraScreen`, `PoseOverlay` | renders `pose.overlayImage` on live camera |
| `PoseCapturePreviewScreen` | previews/saves captured photo with selected `Pose` |

## See

- Source: [src/models/pose.ts](../../../src/models/pose.ts)
- Collection types: [src/features/pose-collection/poseCollectionTypes.ts](../../../src/features/pose-collection/poseCollectionTypes.ts)
- Catalog hydrator: [src/features/pose-collection/poseCollectionCatalog.ts](../../../src/features/pose-collection/poseCollectionCatalog.ts)
- Query library: [src/features/pose-collection/poseLibrary.ts](../../../src/features/pose-collection/poseLibrary.ts)
