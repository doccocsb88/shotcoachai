# RFC: On-Device Real-Time Smart Composition

**Status:** Reviewed 2026-12-25; blockers open (see Part II, Section 7)  
**App:** ShotCoach AI (Expo 54 / React Native 0.81 — iOS + Android)  
**Goal:** Make the camera composition guide system *proactively intelligent* (auto-selecting the best composition guide + flip/rotate variant + live subject-to-power-point alignment feedback) entirely **on-device in real time**, with zero API cost and no viewfinder frame drops.

> **Read this first:** Sections 1-6 are the original proposal, kept unchanged. [Part II](#part-ii-review--addendum-2026-12-25) (Sections 7-14) corrects and extends it, and wins wherever the two disagree.

---

## 1. Current State in Codebase

### Composition System
- **`src/features/camera/compositionGuides.ts`**: 19 active SVG composition guides (`thirds`, `phi_grid`, `golden_spiral`, `thirds_h`, `thirds_v`, `center_cross`, `center_v`, `center_h`, `frame`, `negative_space`, `leading_lines`, `diagonal`, `diagonal_cross`, `radial`, `s_curve`, `triangle`, `golden_triangle`, `l_frame`, `circle`) + `off`, with flip/rotate `variant` (`0..3` via `flipAxes: 'x' | 'y' | 'xy'`) and `geometry.points` (power-point dots).
- **`src/features/camera/CompositionGuideOverlay.tsx`**: Full-viewfinder SVG renderer (shadow stroke + white stroke + accent power-point dots). Currently 100% static.
- **`src/features/camera/CompositionGuidePicker.tsx`**: Frosted-glass 3-column photo picker. Users must manually pick among 19 guides and manually tap Flip/Rotate — causing **choice paralysis** for casual users.

### Two Camera Engines (Key Architectural Constraint)
1. **Live Film Camera (`src/features/photo-recipes/LiveFilmCameraScreen.tsx`)** — custom native camera:
   - **iOS (`ios/AIPhotoCoach/LiveFilmCameraView.swift`)**: `AVCaptureSession` + `AVCaptureVideoDataOutput` already delivering `32BGRA` `CVPixelBuffer` (already portrait-oriented and front-mirrored) into `captureOutput(_:didOutput:from:)`, rendered via Metal `MTKView`. Already computes `cropScaleForFocus` for exact sensor-to-viewport coordinate mapping.
   - **Android (`android/app/src/main/java/co/q7labs/shotcoachai/LiveFilmCameraView.kt`)**: CameraX `ProcessCameraProvider` (`Preview` + `ImageCapture`) + GLES 3.0 `LiveFilmGlSurfaceView`. Adding a CameraX `ImageAnalysis` use-case (`YUV_420_888`, `STRATEGY_KEEP_ONLY_LATEST`) is straightforward.
2. **Main Coach / Pose Camera (`src/features/camera/CameraScreen.tsx`, ~2,100 lines)**:
   - Currently uses **`expo-camera` (`CameraView`)**, which does **not** expose raw preview frames (`CVPixelBuffer` / `ImageProxy`) to native or JS.
   - Also renders `CameraAngleCoachHud` / `CameraAngleCoachOverlay` (driven by `DeviceMotion` in `src/features/camera/useCameraOrientationCoach.ts` at ~15 Hz with 350ms lock hysteresis + 2500ms haptic cooldown) and `PoseSilhouetteOverlay` (with `Pose` metadata: `primaryLocation`, `framing`, `subjectCount`, `bodyPosition`, `cameraAngle` in `src/models/pose.ts`).

---

## 2. Proposed Architecture (Native Raw Signals -> Shared TS Scoring Engine)

```
Camera Preview (30-60 fps)
  ├──► Metal / GLES Viewfinder (60 fps — untouched)
  └──► Throttle ~3 Hz (every ~330ms, drop frame if busy)
         [Background serial queue, QoS: .utility]
         ▼
  LiveCompositionAnalyzer (Native: Swift / Kotlin)
    ├── Layer A (Semantic / Subject):
    │     iOS: Apple Vision (0 MB added binary size)
    │       - VNDetectFaceRectanglesRequest (bbox + yaw gaze direction)
    │       - VNDetectHumanRectanglesRequest (full-body / back-turned people)
    │       - VNGenerateAttentionBasedSaliencyImageRequest (non-human subjects)
    │       - VNDetectHorizonRequest (horizon tilt)
    │       - VNClassifyImageRequest (scene taxonomy: sky, food, corridor, water, street, architecture...)
    │     Android: ML Kit Face Detection + lightweight Center-Surround Saliency on Y-plane
    └── Layer B (Lightweight 64x64 Luma Geometry, <1ms):
          - L-R symmetry & T-B reflection symmetry (1 - MAE against flipped half)
          - 4x4 block gradient energy map -> negative space top/bottom score
         ▼ [Emit small ~200-byte JSON event only when meaningful]
  useSmartComposition + smartCompositionEngine.ts (Shared TypeScript)
    ├── Fuse native signals + DeviceMotion pitch/roll + zoom + facing + Pose metadata
    ├── Score curated subset of ~8-9 high-confidence auto guides + auto flip/rotate variant
    ├── Motion gate (pause during fast panning) + EMA smoothing + 1.2s hysteresis
    └── Power-Point Lock state machine (subjectAnchor vs geometry.points)
         ▼
  CompositionGuideOverlay (glow/pulse on locked power point) + Picker (Auto + Top-3 strip)
```

### Why Native Emits Raw Signals Only (Scoring Lives in TS)
- iOS and Android share **100% identical** scoring rules, hysteresis, IMU fusion, and UX thresholds.
- Fast iteration & threshold tuning via Fast Refresh without rebuilding native binaries.
- Zero pixel buffers cross the React Native bridge.
- `smartCompositionEnabled` prop completely stops frame analysis when guide is `off` or screen is inactive.

### Proposed Native Event Payload (`onCompositionAnalysis`)
```ts
export interface NativeCompositionSignal {
  timestampMs: number;
  faces: Array<{
    x: number; y: number; w: number; h: number; // normalized 0..1 in viewport coords
    yawDeg?: number; // negative = looking left, positive = looking right
  }>;
  humanCount: number;
  subjectAnchor?: {
    x: number; y: number; // normalized 0..1 in viewport coords (crop-compensated)
    coverage: number;     // 0..1 frame area ratio
    source: 'face' | 'human' | 'saliency';
  };
  sceneTags: Array<{ id: string; confidence: number }>; // top 5 from VNClassifyImageRequest
  horizonAngleDeg?: number;
  symmetryLR: number;          // 0..1
  symmetryTB: number;          // 0..1
  negativeSpaceTop: number;    // 0..1
  negativeSpaceBottom: number; // 0..1
}
```

---

## 3. Core Auto-Selection & Auto-Variant Scope (v1 Conservative Set)

Instead of trying to guess all 19 guides (which risks noisy false positives on abstract guides like `s_curve`, `l_frame`, or fragile hand-rolled vanishing-point/Hough heuristics), v1 Auto targets **high-confidence, visually verifiable guides**:

| Detected Signal Combination | Auto Guide | Auto `variant` (Flip / Rotate) |
|---|---|---|
| 1 face/person, close/half-body, clear `yaw` or off-center | `phi_grid` / `thirds` | Lead-room placement opposite gaze direction |
| 1 subject (face or saliency) + >45% low-detail top/bottom | `negative_space` (or `golden_spiral`) | Flip `variant` so open space matches clean region / spiral eye sits on subject quadrant |
| 2-3 faces/humans with staggered heights | `triangle` | Default |
| Flat-lay (`pitch < -70°`) + centered compact object / `food` tag | `circle` / `center_cross` | Default |
| High L-R symmetry (`symmetryLR > 0.82`) + centered subject/architecture | `center_v` | Default |
| High T-B reflection (`symmetryTB > 0.80`) + water/horizon near center | `center_h` | Default |
| Outdoor / sky / horizon without strong reflection | `thirds_h` | Default |
| Strong corridor / bridge / road scene tag + converging cues (optional) | `leading_lines` | Flip based on horizon / vanishing region |

Abstract guides (`s_curve`, `l_frame`, `diagonal_cross`, `frame`, `radial`, `golden_triangle`) remain available in the manual 19-card picker (and can appear in Top-3 suggestions when strong scene tags match).

---

## 4. UX Design & Anti-Annoyance Guardrails

1. **No flickering lines:**
   - **Motion Gate:** Freeze auto-switching while gyroscope angular velocity indicates active panning; resume ~250ms after handheld motion settles.
   - **EMA + Hysteresis:** Smooth scores over time (`0.7 * prev + 0.3 * raw`) and require `newScore > currentScore + 0.15` continuously for **1.2s** before switching.
   - **One-tap Lock:** In `Auto` mode, a compact pill (`Auto · Phi Grid`) lets the user tap to lock the current guide so it stops changing while composing.
2. **Power-Point Lock (Active Alignment Feedback):**
   - Works in **both** `Auto` and manual guide modes!
   - When `subjectAnchor` enters within `0.06` normalized distance of a `geometry.points` power point for >= 300ms:
     - Highlight + subtly pulse that exact SVG power-point dot (`tokens.accent`).
     - Avoid duplicating HUD text or clashing with `CameraAngleCoachHud` haptics (only fire composition haptic if Angle Coach is off or already level-locked).
3. **Picker Upgrade (`CompositionGuidePicker.tsx`):**
   - Add an `Auto` pill next to `Off` in the header.
   - Add a 3-item **"Suggested for this scene"** strip above the 19-card grid.

---

## 5. Phased Rollout Plan

- **Phase 1 (iOS Native on `LiveFilmCameraView` + Context-Aware on `CameraScreen`):**
  - Implement `LiveCompositionAnalyzer.swift` hooked into `LiveFilmCameraView.swift`.
  - Build shared `smartCompositionEngine.ts` + `useSmartComposition.ts`.
  - `LiveFilmCameraScreen` gets full on-device Vision + Power-Point Lock.
  - `CameraScreen` gets immediate **Context-Aware Auto** (IMU pitch/roll + zoom + facing + Pose metadata) without risking a risky `expo-camera` migration in v1.
- **Phase 2 (Android Parity + Camera Engine Decision):**
  - Add CameraX `ImageAnalysis` + `LiveCompositionAnalyzer.kt` to `LiveFilmCameraView.kt`.
  - Evaluate whether migrating `CameraScreen` from `expo-camera` to `LiveFilmCameraView` (passthrough mode) is worth the QA cost vs keeping them separate.

---

## 6. Questions for Review / Critique (Please Be Brutally Honest)

1. **Signal Quality & ML Choice:**
   - Is combining Apple Vision (`VNDetectFaceRectangles` + `VNDetectHumanRectangles` + `VNGenerateAttentionBasedSaliency` + `VNClassifyImageRequest`) with simple `64x64` symmetry/negative-space math the right sweet spot, or would a tiny custom CoreML/TFLite model (or omitting `VNClassifyImageRequest` due to thermal/latency cost) be better?
   - Any known performance/thermal pitfalls running 4-5 `VNRequest`s in a single `VNImageRequestHandler` at 3 Hz alongside a 60fps Metal shader (`LiveFilmShader.metal`) on older iPhones (iPhone 12/13)?
2. **Android Parity Gap:**
   - iOS has `VNGenerateAttentionBasedSaliencyImageRequest` and `VNClassifyImageRequest` built-in for free. Android does not. What is the cleanest lightweight on-device Android equivalent that avoids bloating the APK by 15-30 MB?
3. **UX Sweet Spot (Auto-Switch vs Suggest-Only vs Lock):**
   - In real handheld photography, does **auto-switching the grid** actually feel magical, or does it feel confusing compared to **Suggest Chip + Power-Point Lock**?
   - For **Power-Point Lock**, is tracking `subjectAnchor` (face/saliency centroid) accurate enough to feel trustworthy, or will saliency jitter cause annoying false locks/unlocks?
4. **Coordinate Mapping & Edge Cases:**
   - What subtle bugs should we watch out for when mapping Vision normalized coordinates (bottom-left origin, aspect-filled via `cropScaleForFocus`, front-camera mirroring, physical landscape rotation) onto `CompositionGuideOverlay`?
5. **Two Camera Engines (`LiveFilmCameraView` vs `CameraScreen`'s `expo-camera`):**
   - Is deferring `CameraScreen` migration to Phase 2 the right call, or is having full Vision only on the Film camera (and not the main AI Coach camera) a product mistake?
6. **What would you cut, simplify, or redesign before writing a single line of code?**

---

# Part II: Review & Addendum (2026-12-25)

Reviewed against the working tree at `8be88b8`. Labels: **[code]** = read in this repo, **[calc]** = computed from this repo's geometry, **[verify]** = needs a device or vendor-doc check before relying on it. Nothing here has been run on a physical device.

## 7. Verdict

**The architecture is right; the v1 scope and the thresholds are not ready.** Keep: native emits raw signals, TypeScript scores, no pixels cross the bridge, conservative guide set. Change before writing code:

1. Lead with **Power-Point Lock + a Suggest chip**. Make Auto-switch an opt-in experiment later.
2. Resolve the **viewfinder-vs-saved-photo mismatch** (B1) first. Until then, a "locked" subject is not on the power point in the photo the user keeps.
3. Cut the auto set from about nine guides to **five**, and cut `VNClassifyImageRequest` and `VNDetectHorizonRequest` from v1.

### 7.1 Blockers

| # | Finding | Evidence | Fix |
|---|---|---|---|
| **B1** | **On the Film camera, the saved photo is not what the viewfinder shows.** The preview is full-screen aspect-fill; capture and film export have no crop to the viewport. On a 390x844 screen with a 4:3 sensor only 61.6% of the photo's width is visible, so a subject on the viewfinder's left third (x=0.333) lands at **x=0.397** in the photo. | [code] `previewLayer` is `absoluteFillObject`; `capturePhoto` and `FilmRecipeModule.swift` do not crop. [calc] §8 | Decide in §8. Log `captured.width/height` on a device first. |
| **B2** | **The flat-lay rule can never fire.** It needs `pitch < -70°`, but `extractPortraitAngles` clamps pitch to **±60°**. | [code] `cameraOrientationMath.ts` | Export an unclamped `rawPitchDeg`; keep the clamp for the HUD only. Enter flat-lay below -70°, exit above -62°. |
| **B3** | **"Hold for >= 300 ms" is one sample at 3 Hz** (one every ~330 ms), so there is no real debounce. | [calc] | Sample the anchor at 8-10 Hz and require both time and count (§10). |
| **B4** | **The 0.06 radius cannot separate `thirds` from `phi_grid`.** Their matching points are 0.069 apart, so the two lock zones overlap heavily. In normalized units the zone is also an ellipse: 23 pt wide by 51 pt tall on 390x844. | [calc] | Measure distance in points relative to the short edge. Auto offers `thirds` only; `phi_grid` stays manual. |
| **B5** | **Lead room cannot be expressed as a `variant`.** `thirds` and `phi_grid` have `variantCount: 1`. | [code] | The engine must return a `targetPointIndex` as well as `variant` (§9). |
| **B6** | **`thirds_h` and `thirds_v` have no `points`**, so Power-Point Lock does nothing on them, and `thirds_h` is one of the proposed auto guides. | [code] | Add line targets (§10.1). |

### 7.2 Corrections to Part I

| Part I says | Actual | Consequence |
|---|---|---|
| Metal viewfinder at 60 fps | `preferredFramesPerSecond = 30` | Frame budget is 33 ms, not 16 ms. |
| Analysis runs on a background queue | Frames arrive on `sessionQueue`, which **also runs zoom, exposure, focus and `capturePhoto`** | Never run Vision inside `captureOutput`. Hand off to a separate serial queue, or shutter response will suffer. |
| `cropScaleForFocus` is ready to reuse | Written in `draw(in:)`, read on `sessionQueue`, **with no lock** | Data race. Compute the crop from `bounds` and buffer size, or guard it. |
| Pulse the SVG dot | **`react-native-reanimated` is not installed** | Use a separate `Animated.View` dot with `useNativeDriver`. Do not re-render the whole SVG. |
| `useSmartComposition` fuses DeviceMotion | `LiveFilmCameraScreen` has no DeviceMotion subscription, and `setUpdateInterval` is **global per sensor module** | Share one subscription. Two hooks with different intervals overwrite each other. |
| `expo-camera` exposes no frames | True of its JS API, but its Android view **already binds an `ImageAnalysis` use case**, and its iOS barcode scanner already adds an `AVCaptureVideoDataOutput` | A third option exists besides "migrate" and "leave it" (§13, Q5). |
| `VNDetectHumanRectangles` finds full bodies | `upperBodyOnly` defaults to `true` [verify] | Set it to `false`, or anchors and coverage will be wrong for full-body shots. |

### 7.3 State bugs waiting to happen

- **Do not call `setCompositionGuide` from Auto.** It writes AsyncStorage on every call and overwrites `lastActiveCompositionGuide`, destroying the user's manual choice. Auto's result must be transient.
- **A new persisted field will be silently erased.** Every writer in `studioThemeStore.ts` rebuilds the whole prefs object by hand, so changing palette would drop a new `smartCompositionMode`. Refactor to one `toPersisted(state)` helper first.
- **Do not add `'auto'` to `CompositionGuideId`.** It has no geometry, demo image or spec. Model it as a separate mode.

---

## 8. Decision Required: Which Frame Are We Composing For?

Horizontal position in the saved 4:3 portrait photo, for guides drawn on the viewfinder [calc]:

| Screen | Photo width visible | `thirds` x=0.333 becomes | `phi_grid` x=0.382 becomes |
|---|---|---|---|
| 390x844 | 61.6% | 0.397 | 0.427 |
| 412x915 | 60.0% | 0.400 | 0.429 |
| 375x667 | 75.0% | 0.375 | 0.412 |
| 820x1180 (iPad) | 92.7% | 0.346 | 0.391 |

The vertical axis is unaffected on these screens. The mismatch already exists today; Smart Composition makes it worse by asserting that the subject is "locked".

**The cameras already disagree with each other [code]:**

| Camera | Saved photo |
|---|---|
| Film, iOS and Android | Full sensor frame, **not** cropped: affected |
| Coach, iOS | `expo-camera` crops to the preview aspect ratio (`CameraPhotoCapture.swift:157-160`): **not affected** |
| Coach, Android | No crop found in the `expo-camera` source: probably affected [verify] |

| Option | Result | Cost |
|---|---|---|
| A. 3:4 viewfinder | Guide, preview and photo agree; the whole frame is visible | Layout change on both cameras; loses the full-screen look |
| **B. Crop the photo to the viewport (recommended for v1)** | Keeps the full-screen look, matches the preview, and matches what the iOS Coach camera already does | Discards ~38% of the pixels on tall phones; changes Film output aspect ratio |
| C. Draw guides in photo space | No layout or export change | Vertical thirds appear at x=0.229 / 0.771 on screen, which looks wrong; the user still cannot see the edges |

**Whichever is chosen, define one `compositionRect` and use it for guides, analysis and scoring.** Saliency must also be restricted to it, otherwise the anchor can sit on something the user cannot see. A is the better long-term answer if full resolution matters more than the full-screen look. If neither is done, ship the lock with neutral copy ("On the guide") rather than a claim about the photo.

---

## 9. Revised Contracts

```ts
/** Native -> JS. Upright, display-mirrored, top-left origin, normalized to compositionRect. */
export interface NativeCompositionSignalV2 {
  schemaVersion: 2;
  sessionEpoch: number;      // ++ on facing, lens, zoom or orientation change; JS drops stale epochs
  frameTimestampMs: number;  // capture time, not emit time
  analysisMs: number;        // for the performance budget
  orientation: PhysicalDeviceOrientation;
  faces: Array<{ id?: number; x: number; y: number; w: number; h: number; yawDeg?: number; confidence: number }>;
  humans: Array<{ x: number; y: number; w: number; h: number; confidence: number }>;
  saliency?: { x: number; y: number; w: number; h: number; confidence: number };
  luma?: {                   // omitted when not computed; never send 0 for "unknown"
    symmetryLR: number; symmetryTB: number;
    detailTop: number; detailBottom: number; detailLeft: number; detailRight: number;
    meanLuma: number;
  };
  verticalFovDeg?: number;   // after zoom; used for horizon position
}

/** Pure function output. No React, no storage. */
export interface CompositionDecision {
  guide: ActiveCompositionGuideId;
  variant: number;
  targetPointIndex?: number;       // carries lead room
  confidence: number;              // 0..1
  reason: 'lead_room' | 'open_space' | 'symmetry' | 'reflection' | 'horizon' | 'flat_lay';
  alternatives: Array<{ guide: ActiveCompositionGuideId; variant: number; confidence: number }>;
}

export type SmartCompositionMode = 'off' | 'suggest' | 'auto'; // independent of compositionGuide
```

Changes from the Part I payload: `humanCount` becomes boxes, because staggered heights cannot be computed from a count. `subjectAnchor` moves to TypeScript so that iOS and Android choose subjects identically. `sceneTags` and `horizonAngleDeg` are removed.

**Module layout:** `smartCompositionEngine.ts` (pure scoring), `powerPointLock.ts` (pure state machine), `useSmartComposition.ts` (subscriptions and lifecycle only).

### 9.1 Horizon position without machine learning

`thirds_h` and `center_h` need to know **where** the horizon is. Nothing in Part I provides that: `VNDetectHorizonRequest` gives tilt, which `rollDeg` already covers. For a distant horizon it follows from pitch and field of view:

```
yHorizon = 0.5 + 0.5 * tan(pitch) / tan(verticalFov / 2)     // pitch > 0 = aimed up
```

At a 67° vertical FOV, the horizon reaches the upper third at about -12.4° pitch and the lower third at about +12.4° [calc]. Use this only outdoors or when no near subject dominates. iOS source: `activeFormat.videoFieldOfView` adjusted for zoom; Android: focal length and sensor size from `CameraCharacteristics` [verify both].

### 9.2 Revised auto set

Evaluate top to bottom. If no rule reaches minimum confidence, **show no suggestion**.

| Priority | Condition | Guide | Variant / target |
|---|---|---|---|
| 1 | Flat-lay (B2), compact centered subject | `circle` | none |
| 2 | High L-R symmetry, subject centered, roll level | `center_v` | none |
| 3 | High T-B symmetry **and** `yHorizon` near 0.5 | `center_h` | horizon line |
| 4 | One subject, coverage < 15%, one clean side | `negative_space` | open space on top: variant 0 (subject y=0.8); below: variant 1 (subject y=0.2) |
| 5 | One face or person | `thirds` | point on the side **opposite** the gaze; nearest point if yaw is under ~15° or unknown |
| 6 | No subject, `yHorizon` in frame | `thirds_h` | nearest line |

Moved to manual or later:

- `phi_grid`: indistinguishable from `thirds` in practice (B4).
- `triangle`: its only point is at y=0.16, behind the top HUD on most phones, and "staggered" is hard to score.
- `leading_lines`: only flips vertically and needs a vanishing-point detector we do not have.
- `golden_spiral`: suggestion only. Eye positions by variant [calc]: 0 = (0.719, 0.719), 1 = (0.281, 0.719), 2 = (0.281, 0.281), 3 = (0.719, 0.281).

**Symmetry trap:** a blank wall, clear sky or dark room scores near-perfect symmetry because `1 - MAE` is high on flat images. Require a minimum gradient energy, or use normalized cross-correlation. The 0.82 and 0.80 thresholds are guesses until measured on the §12 dataset.

---

## 10. Power-Point Lock Specification

### 10.1 Targets

| Guide | What must align |
|---|---|
| `thirds`, `phi_grid`, `golden_spiral`, `golden_triangle`, `negative_space`, `center_cross`, `circle` | Subject anchor to point |
| `thirds_v`, `center_v` | Subject anchor **x** to line |
| `thirds_h`, `center_h` | `yHorizon` to line, with roll level |
| `s_curve`, `diagonal`, `diagonal_cross`, `radial`, `frame`, `l_frame`, `leading_lines`, `triangle` | **No lock.** Their dots are decorative; locking to them would reward nothing |

Add `lockTargets` to the geometry instead of reusing `points`, so decorative dots are never treated as goals.

**Anchor choice:** face, then person, then saliency. For a face use the eye line (about 40% down the box), not the box center. For several faces use the area-weighted center. Keep the current subject unless another is clearly larger for ~600 ms. A tap-to-focus point overrides everything for ~5 s: it is the most reliable statement of intent available, and it already exists.

### 10.2 State machine

`d` = distance in points divided by the short edge of `compositionRect`.

| Transition | Condition (starting values, to be tuned) |
|---|---|
| idle to near | `d < 0.10`: dot brightens, no motion |
| near to locked | `d < 0.05` for >= 300 ms **and** >= 3 consecutive samples, device steady |
| locked to near | `d > 0.08` for >= 250 ms |
| any to idle | subject missing > 600 ms, or `sessionEpoch` changes |

- Separate enter and exit radii are what prevent flicker; smoothing alone does not.
- Prefer a One Euro filter to a fixed EMA: steady at rest, responsive when moving. Make it time-based, so results do not depend on sample rate.
- **Saliency anchors get visual feedback only, no haptic.** Their center moves between objects; enable a haptic only if §12 shows it is stable.
- One shared haptic arbiter for Angle Coach and Power-Point Lock: shared 2,500 ms cooldown, Angle Coach wins ties.
- Never delay or block the shutter.

### 10.3 Auto-switch latency

Part I's EMA at 3 Hz plus the 1.2 s hold gives **1.5 to 2.5 s** from scene change to switch, plus 250 ms settle time [calc]. That suits a suggestion but feels late for an automatic change. If Auto ships, also freeze it while the picker is open, during capture, while the subject is near or locked, and for ~10 s after any manual change.

---

## 11. Native Implementation Notes

### 11.1 Work schedule

| Signal | Rate | When |
|---|---|---|
| Face | 8-10 Hz | always, while the feature is active |
| Person | 2 Hz | only if no face |
| Saliency | 2 Hz | only if no face and no person |
| Luma grid | 2 Hz | suggest or auto mode only |
| Scene classification | none | not in v1 |

Do not run every request on every tick. In lock-only mode with a non-lockable guide selected, run nothing.

**Degrade by `ProcessInfo.thermalState`:** `.fair` halves rates; `.serious` keeps face at 3 Hz; `.critical` stops analysis. On Android use `PowerManager` thermal status (API 29+). Also stop in Low Power Mode, during capture and when `active` is false.

### 11.2 iOS

- In `captureOutput`: check the throttle and an atomic busy flag, then dispatch. **Copy a downscaled buffer (~640 px long edge) and release the original.** `latestPixelBuffer` already holds one pool buffer; holding another during Vision can starve capture.
- Reuse request objects; wrap each pass in `autoreleasepool`.
- Pin request `revision`s so an iOS update cannot silently change behaviour.
- Register the event in `LiveFilmCameraViewManagerBridge.m` and the prop types in `LiveFilmCameraView.tsx`. The project uses the old architecture (`newArchEnabled: false`).
- Vision availability on the Simulator varies by request; `configureSession` reports `simulated: true` there, so provide a JS fixture replay.

### 11.3 Android

- Google documents ML Kit face detection as **about 6.9 MB bundled or about 800 KB unbundled**. Start unbundled: treat "model not downloaded yet" as normal and hide the feature until ready.
- Google recommends input of at least 480x360 and faces of at least 100x100 px. Request ~640x480 at 4:3, matching Preview.
- `Preview + ImageCapture + ImageAnalysis` should bind on common devices [verify on LIMITED/LEGACY hardware]. If binding fails, rebind without analysis; the camera must never fail because of this feature.
- Always close `ImageProxy` in a `finally` path, or analysis stalls permanently.
- Center-surround saliency will fire on highlights and signs. **Ship Android v1 with faces only**, adding saliency only if it passes §12.
- Add the event to `getExportedCustomDirectEventTypeConstants()` in the view manager.

### 11.4 Coordinate checklist (Q4)

1. **Origin:** Vision uses bottom-left, so flip y once, in native code only.
2. **Crop:** `view = (buffer - 0.5) / cropScale + 0.5`, the inverse of `focusAtPoint`. Values outside 0..1 are off screen: keep them, do not clamp.
3. **Mirroring:** iOS front frames are already mirrored; Android `ImageAnalysis` frames are not. Mirror Android x **and yaw**.
4. **Yaw sign:** ML Kit documents positive as rotated to the right. Confirm Vision's sign with a fixture instead of trusting the Part I comment. A wrong sign puts lead room on the wrong side, which looks worse than no feature.
5. **Physical landscape:** the UI is portrait-locked, so frames arrive sideways and face detection degrades. Pass the orientation from `PhysicalOrientationTracker` to Vision, then rotate results back.
6. **Guides do not rotate either:** in landscape, `thirds_h` lines look vertical to the user. **Restrict v1 suggestions to portrait**; lock on `thirds` still works because it is symmetric.
7. **Lens switches and zoom** change the frame mid-analysis: bump `sessionEpoch`.
8. **iPad** is a supported target and can crop on a different axis; test it.

---

## 12. Validation, Rollout and Privacy

### 12.1 Tests

- **Pure TypeScript tests need no new dependency:** Node 22 already imports `compositionGuides.ts` directly, so `node --test` works. Keep engine files free of React Native imports and use explicit file extensions or `import type`.
- **Coordinate fixtures:** one image with four labelled corners across {front, back} x {portrait, both landscapes} x {iPhone, iPad} aspect ratios, run on both platforms.
- **Replay log (dev builds only):** record signal JSON, no images, and replay it through the engine to tune thresholds.
- **Labelled set:** 150-200 frames covering portraits, groups, food, landscape, architecture, reflections and at least 30 "no suggestion" scenes. Have two people label them and record how often they agree; that is the realistic ceiling.

### 12.2 Go / no-go gates (proposed targets)

| Gate | Target |
|---|---|
| Suggestion precision when shown | >= 80%. Prefer silence to a wrong suggestion |
| False locks, handheld with no intended subject | <= 1 per minute |
| Lock flicker, tripod | 0 unlocks in 30 s |
| Lock marker error | <= 3% of short edge |
| Viewfinder | no measurable drop from the 30 fps baseline |
| Shutter latency | <= 20 ms added at p95 |
| Thermal, 10 min on the oldest supported iPhone | no worse state than with the feature off |

Measure with Instruments and `analysisMs` **with the feature off and on**. No latency or thermal figure in this RFC has been measured yet.

### 12.3 Rollout and metrics

- Add a Remote Config key, e.g. `smart_composition_config` (`mode`, `platforms`, `minConfidence`, `rolloutPercent`), following the existing `film_recipe_engine` pattern. It is also the kill switch.
- Events: `smart_guide_suggested`, `_accepted`, `_dismissed`, `power_point_locked` (once per capture session), and guide, mode and lock state on capture. Never log face boxes, counts or yaw.
- **Primary metric:** share of captures taken while locked. **Guardrails:** capture rate, guide turned `off`, camera crash rate.
- Kill criterion: suggestion acceptance below ~10% after two weeks, or a rise in guide-off rate.

### 12.4 Privacy

- The current `privacy-policy.html` describes the camera only as capturing photos and videos, and does not mention live face detection. Add a sentence: frames are analysed on the device to position guides, are not stored or uploaded, and nobody is identified.
- Developers report App Review asking how apps handle "face data". Prepare a review note stating detection only, on device, no retention.
- This is face **detection**, not recognition. Do not store embeddings or landmarks.
- AGENTS.md says to re-review store privacy answers when SDKs are added; ML Kit on Android triggers that.

### 12.5 UX details

- New strings must go through `t()` with en/ja/ko translations. Existing guide titles and hints are hardcoded English; fix those in the same pass.
- Explain suggestions in plain words: "More room where they're looking", not "Phi Grid".
- Respect Reduce Motion (glow, no pulse) and do not signal lock by colour alone (add a ring). Announce lock politely to screen readers.
- Pose mode: the silhouette already defines placement, so disable suggestions there.
- Keep `thirds` as the default for existing users.

---

## 13. Answers to Section 6

1. **Signals:** Vision face, person and saliency plus a luma grid is right. No custom model until §12 shows a specific failure. Drop classification: its label vocabulary must be checked with `supportedIdentifiers()` before any rule can rely on "corridor" or "architecture", and no v1 rule needs it. The main performance risks are the shared `sessionQueue` and holding pool buffers, not the shader.
2. **Android:** unbundled ML Kit faces, no saliency in v1. Accept the gap; a weaker honest feature beats a noisy equal one.
3. **UX:** Lock + Suggest chip. A grid that changes by itself moves the target while the user is aiming at it. Face anchors should be reliable enough to trust; saliency is not trustworthy enough for haptics until measured.
4. **Coordinates:** see §11.4. Most likely to slip through: B1, yaw sign, and Android mirroring.
5. **Two cameras:** deferring migration is right, but Film-only is a product risk because the feature belongs to the *Coach*. IMU and pose metadata cannot locate a subject, so do not label that "Auto" on `CameraScreen`. Before Phase 2, spend a day on a **patched `expo-camera`**, which already owns the capture session and an Android `ImageAnalysis` (the repo already uses `patch-package`). Check first that the build compiles it from source: on Android the package publishes a prebuilt AAR from `local-maven-repo`, and `EXPO_USE_PRECOMPILED_MODULES` is on for iOS, so a source patch could be ignored.
6. **Cut:** auto-switch, classification, Vision horizon, `phi_grid`/`triangle`/`leading_lines` automation, Android saliency, and landscape suggestions.

---

## 14. Revised Plan

| Phase | Scope | Exit condition |
|---|---|---|
| **0. Foundations** | §8 decision; unclamped pitch; `toPersisted` refactor; `lockTargets`; pure engine and tests; Remote Config key | Tests green; saved photo matches guide |
| **1. iOS lock (Film camera)** | Face-only analyzer, Power-Point Lock on manual guides, privacy text | Lock, shutter and thermal gates pass |
| **1b. Spike** | Patched `expo-camera` on both platforms | Written go / no-go for the Coach camera |
| **2. iOS suggest** | Person, saliency, luma; Suggest chip; Top-3 in picker | Precision gate passes on the labelled set |
| **3. Reach** | Android faces; Coach camera via the 1b result | Same gates per platform |
| **4. Auto experiment** | Opt-in Auto, A/B against Suggest | Ships only if locked-capture share rises with no guardrail loss |

Phase 1 is useful on its own even if everything after it is cancelled.

### Open decisions

1. **§8:** cropped photo (recommended for v1), 3:4 viewfinder, or photo-space guides?
2. Is Film-only acceptable for the first release, or must the Coach camera ship at the same time?
3. Is the feature free or PRO? Recommendation: free lock, since it drives captures; revisit for Suggest.

### References

- ML Kit face detection (size, input, yaw): https://developers.google.com/ml-kit/vision/face-detection/android
- Developer report of App Review face-data questions: https://developer.apple.com/forums/thread/841786

---

# Part III: What was built (2026-12-25)

Discussed between Claude and Antigravity, then implemented by Claude. Wins over Parts I and II where they disagree. Tried by the user on an iPhone 12 Pro on 2026-12-25 (Debug build) and reported working well; no per-screen results were recorded. Not yet run on a physical Android device.

- **One camera engine.** `CameraScreen` (Coach, Pose Guide) and `PoseReferenceCameraScreen` now use `LiveFilmCameraView` in passthrough mode. The patched `expo-camera` spike (1b) is dropped.
- **Subject detection uses the camera's own metadata**, not Vision or ML Kit: `AVCaptureMetadataOutput` (`.face`, `.humanBody`) on iOS and Camera2 `STATISTICS_FACES` on Android. No pixel copies, no extra stream, no new dependency. Android has faces only, and only where the device supports it.
- **Scope:** Power-Point Lock plus a suggestion chip, behind one button in the right rail. No auto-switch, luma, horizon, saliency or gaze-based lead room.
- **Pose Guide:** suspended while the silhouette is visible, because the two gave opposite placement advice. The silhouette itself can be dragged and pinched, and snaps to the guide's targets.
- **Pose Reference:** Antigravity advised leaving Smart Composition out of this screen; it was included because the owner asked for all three cameras.
- **B1:** All camera screens, Film included, save what the viewfinder shows (`cropToPreview`). Film photos therefore lose the 4:3 edges outside the viewfinder.
- **Android zoom:** face boxes are already in post-zoom coordinates when `CONTROL_ZOOM_RATIO` is used (Android SDK docs), so no extra zoom scaling is applied.
