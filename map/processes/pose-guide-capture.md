---
type: process
status: verified
verified_at: 2026-12-08
commit: fd18c2f
description: Pose collection browse -> CameraScreen pose overlay capture -> direct Photo Library save.
consumes: [../objects/pose-library/pose-and-collection.md, ../objects/navigation-shell/root-navigation.md, ../objects/monetization-growth/ads-manager.md, ../objects/monetization-growth/rating-manager.md]
produces: [../objects/monetization-growth/tracking-manager.md]
---

# pose-guide-capture

Guide the user from browsing a curated `Pose` to taking a silhouette-aligned photo in `CameraScreen` (`viewMode: 'pose'`) and saving it directly to the device Photo Library.

## Input → Movement → Output

User selects a `Pose` from Home or `PoseCollectionDetailScreen` (or toggles to Pose mode inside `CameraScreen`). `AppNavigationProvider` sets `cameraViewMode = 'pose'`, displays the pose's lossless WebP outline over the live camera (`PoseSilhouetteOverlay`), captures a full-resolution photo locally without backend AI calls, saves it directly to the device Photo Library via `saveImageToLibrary`, shows a confirmation toast, and runs delight-gated rating/ad checks in place.

## Why this shape

Pose-guided capture runs 100% on-device (no API cost and no `UserManager` free-capture decrement), using `pose_entry` interstitial checks (skipping the first entry via `first_pose_grace`) and delight-gated rating/ad prompts on save/share.

## Steps

1. User taps a featured pose (`openFeaturedPose`) or collection pose (`openPoseFromBrowse`); if `pose.overlayImage` exists, `AdsManager.showInterstitialIfAppropriate('pose_entry', ...)` runs, then `AppNavigationProvider` sets `cameraViewMode = 'pose'` and navigates to `Camera` (`src/core/navigation/AppNavigationProvider.tsx:710-737`).
2. Users in Coach camera can also switch via `switchCameraToPose()`, which picks `selectedPose`, a featured pose, or the first published pose with an overlay (`src/core/navigation/AppNavigationProvider.tsx:739-753`).
3. Inside `CameraScreen`, `isPoseMode` (`isCoachIntent && viewMode === 'pose' && Boolean(pose)`) renders `PoseSilhouetteOverlay` + `PoseGuideBottomDeck` (mirroring automatically when `cameraFacing === 'front'`) and switches sibling poses via `collectionPoses` (`src/features/camera/CameraScreen.tsx`). The user can drag and pinch the outline; it snaps to the composition guide's targets: close framings by the eyes (`src/features/pose-collection/poseEyes.ts`), full bodies by the body's horizontal position, and couples or groups only to the center (`src/features/camera/poseGuideTransform.ts`). Smart Composition is suspended while the outline is visible.
4. Shutter tap triggers `takePosePhoto()` (`cameraRef.current.takePictureAsync`), checking write-only Photo Library permission first, flashing the shutter overlay, saving `photo.uri` directly via `saveImageToLibrary`, persisting a copy into app storage (`persistImageFile`) and auto-saving it to Saved Studio (`addRecentResult` with `flowType: 'poseGuide'`), consuming the non-AI pose credit, emitting `photoAcquired` and `resultAction('save', 'pose_guide', ...)`, and showing a confirmation toast (`Saved photo to Library ✓`) (`src/features/camera/CameraScreen.tsx`).
5. After releasing the capture lock and `isCapturing`, `CameraScreen` triggers `RatingManager.tryPromptAfterDelight({ trigger: 'pose_save', ... })` and falls back to `AdsManager.showInterstitialIfAppropriate('pose_save', { pose_id })` if no rating sheet showed (`src/features/camera/CameraScreen.tsx`). On failure before saving succeeds, the temporary file is cleaned up via `deleteFileQuietly`.

## If you change this

- **Hits:** `src/core/navigation/AppNavigationProvider.tsx`, `src/features/camera/CameraScreen.tsx`, `src/features/camera/PoseGuideControls.tsx`, `src/features/pose-collection/PoseCapturePreviewScreen.tsx`
- **Does not hit:** `src/services/api/` or `UserManager.trackCaptureCompleted`

## Surfaces

| Surface | Role |
|---|---|
| `PoseCollectionScreen`, `PoseCollectionDetailScreen` | selects `Pose` |
| `CameraScreen` (`viewMode: 'pose'`) | projects outline overlay, captures photo, saves directly to Photo Library, shows toast, and triggers rating/ads |

## See

- Objects: [pose-and-collection](../objects/pose-library/pose-and-collection.md), [root-navigation](../objects/navigation-shell/root-navigation.md)
- Sources: [AppNavigationProvider.tsx](../../src/core/navigation/AppNavigationProvider.tsx), [CameraScreen.tsx](../../src/features/camera/CameraScreen.tsx), [PoseCapturePreviewScreen.tsx](../../src/features/pose-collection/PoseCapturePreviewScreen.tsx)
