---
type: process
status: verified
verified_at: 2026-12-08
commit: fd18c2f
description: Pose collection browse -> CameraScreen pose overlay capture -> PoseCapturePreview save/share.
consumes: [../objects/pose-library/pose-and-collection.md, ../objects/navigation-shell/root-navigation.md, ../objects/monetization-growth/ads-manager.md, ../objects/monetization-growth/rating-manager.md]
produces: [../objects/monetization-growth/tracking-manager.md]
---

# pose-guide-capture

Guide the user from browsing a curated `Pose` to taking a silhouette-aligned photo in `CameraScreen` (`viewMode: 'pose'`) and saving/sharing it in `PoseCapturePreviewScreen`.

## Input → Movement → Output

User selects a `Pose` from Home or `PoseCollectionDetailScreen` (or toggles to Pose mode inside `CameraScreen`). `AppNavigationProvider` sets `cameraViewMode = 'pose'`, displays the pose's lossless WebP outline over the live camera (`PoseSilhouetteOverlay`), captures a full-resolution photo locally without backend AI calls, and opens `PoseCapturePreviewScreen` for library save or share.

## Why this shape

Pose-guided capture runs 100% on-device (no API cost and no `UserManager` free-capture decrement), using `pose_entry` interstitial checks (skipping the first entry via `first_pose_grace`) and delight-gated rating/ad prompts on save/share.

## Steps

1. User taps a featured pose (`openFeaturedPose`) or collection pose (`openPoseFromBrowse`); if `pose.overlayImage` exists, `AdsManager.showInterstitialIfAppropriate('pose_entry', ...)` runs, then `AppNavigationProvider` sets `cameraViewMode = 'pose'` and navigates to `Camera` (`src/core/navigation/AppNavigationProvider.tsx:710-737`).
2. Users in Coach camera can also switch via `switchCameraToPose()`, which picks `selectedPose`, a featured pose, or the first published pose with an overlay (`src/core/navigation/AppNavigationProvider.tsx:739-753`).
3. Inside `CameraScreen`, `isPoseMode` (`isCoachIntent && viewMode === 'pose' && Boolean(pose)`) renders `PoseSilhouetteOverlay` + `PoseGuideBottomDeck` (mirroring automatically when `cameraFacing === 'front'`) and switches sibling poses via `collectionPoses` (`src/features/camera/CameraScreen.tsx:260-273`).
4. Shutter tap triggers `takePosePhoto()` (`cameraRef.current.takePictureAsync`), forwarding `photo.uri` to `openPoseCapturePreview` -> `PoseCapturePreview` (`src/features/camera/CameraScreen.tsx:467-493`, `src/core/navigation/AppNavigationProvider.tsx:770-779`).
5. `PoseCapturePreviewScreen` saves or shares the photo locally (`saveImageToLibrary` / `shareImage`), then triggers `RatingManager.tryPromptAfterDelight({ trigger: 'pose_save' | 'pose_share' })` and falls back to `AdsManager.showInterstitialIfAppropriate` if no rating sheet showed (`src/features/pose-collection/PoseCapturePreviewScreen.tsx:46-105`).

## If you change this

- **Hits:** `src/core/navigation/AppNavigationProvider.tsx`, `src/features/camera/CameraScreen.tsx`, `src/features/camera/PoseGuideControls.tsx`, `src/features/pose-collection/PoseCapturePreviewScreen.tsx`
- **Does not hit:** `src/services/api/`, `src/core/store/analysisStore.ts` (`recentResults`), or `UserManager.trackCaptureCompleted`

## Surfaces

| Surface | Role |
|---|---|
| `PoseCollectionScreen`, `PoseCollectionDetailScreen` | selects `Pose` |
| `CameraScreen` (`viewMode: 'pose'`) | projects outline overlay & takes photo |
| `PoseCapturePreviewScreen` | saves/shares photo and triggers rating/ads |

## See

- Objects: [pose-and-collection](../objects/pose-library/pose-and-collection.md), [root-navigation](../objects/navigation-shell/root-navigation.md)
- Sources: [AppNavigationProvider.tsx](../../src/core/navigation/AppNavigationProvider.tsx), [CameraScreen.tsx](../../src/features/camera/CameraScreen.tsx), [PoseCapturePreviewScreen.tsx](../../src/features/pose-collection/PoseCapturePreviewScreen.tsx)
