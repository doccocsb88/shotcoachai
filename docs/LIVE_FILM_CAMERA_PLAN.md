# Live Film Camera — Technical & UX Architecture Handoff

> **Status:** Planned (ready to implement in a fresh session)  
> **Baseline Commit:** `efa6585` (`feat(recipes): redesign local film flow with interactive FilmStudio darkroom`)  
> **Target Feature:** Real-time 30–60fps GPU Film Simulation Viewfinder for all 40 recipes on iOS (Metal) & Android (OpenGL ES 3.0)

---

## 1. Goal & Current State Snapshot

### 1.1 Runtime & Build Constraints
- **Framework:** Expo 54 / React Native `0.81.5`, Hermes enabled, **Old Architecture (`newArchEnabled=false`)** — native UI views use classic `RCTViewManager` / `SimpleViewManager` (do NOT require Fabric/TurboModule specs).
- **Bundle ID / Package:** `co.q7labs.shotcoachai`
- **iOS Deployment Target:** `16.4` (`ios/AIPhotoCoach.xcodeproj`)
- **Android SDK:** `minSdkVersion 24`, `compileSdk 36`, `targetSdkVersion 36`, JDK 17 (`/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home`)
- **Compliance Rule:** Strictly **zero third-party camera or film brand trademarks** in UI labels, IDs, filenames, or prompts under `src/`. Inspiration mappings live only in [docs/FILM_RECIPES_REFERENCE.md](./FILM_RECIPES_REFERENCE.md).

### 1.2 Already Built & Verified Components (Reuse Directly)
| Layer | File(s) | Verified Status |
|---|---|---|
| 40 Film Profiles & Normalization | `src/services/photo-recipes/photoRecipeLibrary.ts`, `src/services/photo-recipes/localFilmRecipeParams.ts` | 40 trademark-clean recipes, 16 `FilmStockLutId`s, 11 `LocalWbMode`s, WebP thumbnails (`assets/photo-recipes/`) |
| Shared Binary GPU Assets (`2.5 MB`) | `ios/AIPhotoCoach/FilmAssets/*.lut3d`, `android/app/src/main/assets/film/*.lut3d`, `film_grain_512.raw` | 16 × `33³` RGBA8 `.lut3d` (`143,748 B` each) + tileable `512×512` grain (`262,144 B`) |
| iOS Still GPU Engine | `ios/AIPhotoCoach/FilmRecipeModule.swift`, `FilmRecipeKernels.ci.metal`, `FilmRecipeModuleBridge.m` | Core Image + Metal verified (~16–23ms warm @ `864×1152`) |
| Android Still GPU Engine | `android/app/src/main/java/co/q7labs/shotcoachai/FilmRecipeGlRenderer.kt`, `FilmRecipeModule.kt`, `FilmRecipePackage.kt` | Verified on Emulator (`Medium_Phone`, API 37, GLES 3.0 `-gpu host`): 120/120 previews (`960×1280`, warm `avg=41.6ms, p95=44ms, max=52ms`) + 5× 12MP exports (`2880×3840`, `217–574ms`), **0 crashes, 0 memory/FD leaks** |
| Interactive Film Darkroom | `src/features/photo-recipes/FilmStudioScreen.tsx`, `FilmPhotoSourceSheet.tsx`, `FilmStudioStrip.tsx`, `FilmIntensitySlider.tsx` | Single-screen interactive lab: 1280px preview + 16-entry LRU cache + 3840px export + Intensity (`0–100%`) + Hold-to-Compare / Split `BeforeAfterSlider` + Try-Before-You-Buy PRO gating |

### 1.3 Why `expo-camera` Cannot Do Live Shaders & Selected Architecture
- `src/features/camera/CameraScreen.tsx` renders via `expo-camera`'s `<CameraView>`, which delegates directly to `AVCaptureVideoPreviewLayer` (iOS) / CameraX `PreviewView` (Android) without exposing raw `CVPixelBuffer` or `SurfaceTexture` GPU frames.
- **Chosen Architecture (Option A — Dedicated Custom Native `LiveFilmCameraView`):**
  - Build an isolated native view component (`LiveFilmCameraView`) backed directly by **Metal `MTKView` + `AVCaptureSession`** on iOS and **GLES 3.0 `GLSurfaceView` + CameraX `SurfaceTexture`** on Android.
  - **Why not `react-native-vision-camera` + Skia?** Would add `reanimated`/worklets + Skia (~10–15 MB bloat), worse 3D LUT performance than direct Metal/GLES shaders, and force migrating the existing AI Coach & Pose Guide camera.
  - **Zero regression guarantee:** `CameraScreen.tsx` stays completely untouched for AI Coach & Pose Guide.

---

## 2. Product & UX Specification (Non-Destructive Live Camera)

### 2.1 User Flow
1. From **Home** or **Films** tab, user taps a recipe card → `FilmPhotoSourceSheet` → **Shoot with Camera**.
2. Instead of ungraded `CameraScreen`, app opens `LiveFilmCameraScreen` showing real-time film grading at **30fps** (switching any of the 40 recipes or adjusting Strength updates uniforms on the very next frame — **0ms disk I/O latency**).
3. **Non-destructive Shutter:** Tapping Shutter captures the **ungraded original full-res photo** (`AVCapturePhotoOutput` / CameraX `ImageCapture`) and navigates directly to `FilmStudioScreen`:
   - `source: 'camera'`
   - `initialRecipeId: activeRecipe.id`
   - `initialIntensity: activeIntensity`
4. Inside `FilmStudioScreen`, user gets full-resolution 3-pass polish (Clarity + Sharpness + NR), can still switch across all 40 recipes, tweak Strength, Hold/Split compare Before-After, or tap **Retake** (which returns cleanly to `LiveFilmCameraScreen` with the current `activeRecipeId`).

### 2.2 Screen Layout (`LiveFilmCameraScreen.tsx`)
- **Dark viewfinder chrome (`#06080C`) matching `CameraScreen` visual language:**
  - **Top HUD:** Back `<` button · Center clickable Recipe pill (`{title} · {stock}`) opening `RecipeDetailScreen asSheet` · Flash cycle (`off / auto / on`) · `3×3` Grid toggle · Camera flip (`front / back`).
  - **Viewfinder Canvas (`flex: 1`):** `<LiveFilmCameraView />` with tap-to-focus animated reticle + pinch/pill zoom (`0.5x` if ultrawide available, `1x`, `2x`), optional `3×3` rule-of-thirds overlay, and subtle top-right `PRO PREVIEW` badge when active recipe is PRO.
  - **Bottom Control Deck:**
    - Collapsible `FilmIntensitySlider` (`0–100%`) toggled by tapping active recipe in strip or `SlidersHorizontal` button.
    - Compact `FilmStudioStrip` (category pills + 40 recipes horizontal strip).
    - Bottom row: **Quick Gallery button** (switches straight to `FilmStudioScreen` with picked gallery image) · **Primary Shutter Ring** · **Strength / Flip shortcut**.
- **Monetization & Quotas (Try-Before-You-Buy):**
  - Free users can preview all 40 recipes live on the camera viewfinder and capture without capture-limit blocking under local engine; `PRO` lock is enforced on **Save / Share** inside `FilmStudioScreen`.

---

## 3. Real-Time Shader Strategy (1-Pass Live vs 3-Pass Still)

Running wide-radius Gaussian Clarity blurs + small detail blurs on every 1080p frame at 30–60fps wastes mobile GPU bandwidth and battery. Split the pipeline into two complementary passes:

| Stage | Live Viewfinder (1-Pass Fused Shader @ 720p–1080p) | Still Preview & Export (Existing 3-Pass Engine) |
|---|---|---|
| Target Latency | **2–5ms GPU only (zero `glReadPixels`, zero JPEG encode)** | `17ms` iOS / `41ms` Android (1280px preview) · `217–574ms` (12MP export) |
| Color Science | Full parity: **WB gains (11 modes + R/B shifts)** → **33³ Tetrahedral 3D LUT** → **Filmic Tone Curve (H/S)** → **Oklab Color / Color Chrome / Chrome Blue** → **`mix(orig, graded, intensity)`** | Same color math + full local contrast |
| Dynamic Range | Fast per-pixel highlight knee compression & shadow toe lift (no blur pass) | Halo-free blurred-luminance DR |
| Clarity / Sharpness / NR | Omitted in live pass for thermal stability & FPS | Full 2-iteration quarter-res Gaussian Clarity + Detail/NR pass |
| Film Grain | Tileable `film_grain_512.raw` sampled using view pixel coords + `grainSize`/`grainStrength` (static seed `0.37` per recipe, or optional slow frame jitter toggle if desired — static seed avoids harsh shimmer on video compression) | Identical |

### 3.1 Shared Parameter Serialization
Add a helper in `src/services/photo-recipes/localFilmRecipeParams.ts` if needed (or pass `normalizeRecipeForLocalEngine(recipe, { intensity })` directly as the native `recipeParams` NSDictionary / ReadableMap prop) so TypeScript, iOS Swift, and Android Kotlin share **one exact schema** (`lutId`, `wbMode`, `redShift`, `blueShift`, `dynamicRange`, `highlight`, `shadow`, `color`, `colorChrome`, `colorChromeBlue`, `clarity`, `sharpness`, `noiseReduction`, `grainEnabled`, `grainSize`, `grainStrength`, `intensity`, `seed`).

Both native views reuse the exact `computeWhiteBalanceGains` logic from `FilmRecipeModule.swift` and `FilmRecipeGlRenderer.kt`. Consider extracting shared WB & LUT loader utilities so there is **zero duplicate LUT/WB code**:
- **iOS:** Extract `FilmAssetsLoader` / `FilmWhiteBalance` helper shared between `FilmRecipeModule.swift` and `LiveFilmCameraView.swift`.
- **Android:** Extract `FilmAssetStore` + `FilmWhiteBalance` helper in Kotlin shared between `FilmRecipeGlRenderer.kt` and `LiveFilmGlSurfaceView.kt`.

---

## 4. iOS Native Implementation Blueprint (Metal + `AVCaptureSession` + `MTKView`)

### 4.1 Files to Create
1. **`ios/AIPhotoCoach/LiveFilmShader.metal`**
   - Vertex shader (`liveFilmVertex`): fullscreen triangle/quad with aspect-fill crop + orientation + front-camera mirror transform matrix `float4x4` so `.resizeAspectFill` works cleanly without stretching.
   - Fragment shader (`liveFilmFragment`):
     - Samples BGRA `texture2d<float>` camera texture via `CVMetalTexture`.
     - Converts sRGB ↔ Linear, applies `wbGains` uniform, fast DR highlight roll-off + shadow lift, tetrahedral `texture3d<float>` `33³` LUT lookup, `applyFilmicToneCurve(H, S)`, Oklab Color/Chrome/ChromeBlue (same constants as `FilmRecipeKernels.ci.metal`), tileable `film_grain_512` overlay, and `mix(orig, graded, intensity)`.
   - Must compile both to CPU/GPU Metal library cleanly in Xcode's default Metal build phase (note `.metal` without `.ci.metal` compiles into `default.metallib`, loaded via `device.makeDefaultLibrary()`).

2. **`ios/AIPhotoCoach/LiveFilmCameraView.swift`**
   - Hosts an `MTKView` (`framebufferOnly = false` or default drawable, `enableSetNeedsDisplay = false`, `isPaused = false`, `preferredFramesPerSecond = 30`, `colorPixelFormat = .bgra8Unorm`).
   - Camera pipeline on serial `sessionQueue`:
     - `AVCaptureSession` (`sessionPreset = .photo` or `.hd1280x720` when fast; `.photo` gives matching aspect ratio to `AVCapturePhotoOutput`!).
     - `AVCaptureVideoDataOutput` with `kCVPixelFormatType_32BGRA`, `alwaysDiscardsLateVideoFrames = true`.
     - Zero-copy texture bridge: `CVMetalTextureCacheCreateTextureFromImage(...)` → hold latest `CVPixelBuffer` in thread-safe slot (e.g., `OSAllocatedUnfairLock` or `NSLock`) and flush cache periodically (`CVMetalTextureCacheFlush(cache, 0)`).
     - `AVCapturePhotoOutput` (`isHighResolutionCaptureEnabled = true` / `maxPhotoDimensions`) captures ungraded original JPEG into `Documents/shotcoach-images/shotcoach-live-\(UUID).jpg` (or temp file) and resolves JS promise with `{ uri, width, height }`.
   - Handle lifecycle & hardware edge cases:
     - `active` prop pauses/resumes `AVCaptureSession` (`startRunning` / `stopRunning` on `sessionQueue`) & `MTKView.isPaused`.
     - Tear down session + clear `MTKView` delegate cleanly in `removeFromSuperview()` / `deinit`.
     - Mirror front camera horizontally in the shader UV matrix so front preview behaves like standard iOS camera (and honor `AVCaptureConnection.isVideoMirrored` on photo output if needed).
     - **iOS Simulator fallback:** When `AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: ...)` returns `nil`, don't crash — display a clean dark surface and emit `onCameraError` or `onCameraReady` gracefully.
   - Interactive controls: `setFocusPoint(x, y)` (normalized 0–1 view coords → `captureDevicePointConverted(fromLayerPoint:)`), `zoom` factor clamping `[minAvailableVideoZoomFactor, min(6.0, maxAvailableVideoZoomFactor)]`, `flash` mode (`off / on / auto`).

3. **`ios/AIPhotoCoach/LiveFilmCameraViewManager.swift` + `LiveFilmCameraViewManagerBridge.m`**
   - Subclass `RCTViewManager`, override `requiresMainQueueSetup() -> false`, return `LiveFilmCameraView()`.
   - Exported RN Props:
     - `recipeParams: NSDictionary`
     - `facing: NSString` (`'back' | 'front'`)
     - `flash: NSString` (`'off' | 'on' | 'auto'`)
     - `zoom: NSNumber`
     - `active: Bool`
     - `onCameraReady: RCTDirectEventBlock`
     - `onCameraError: RCTDirectEventBlock`
   - Capture command: expose `@objc(capturePhoto:flash:resolver:rejecter:)` (either via `UIManager` view tag lookup with `addUIBlock` on a companion `LiveFilmCameraModule`, or via `capturePhoto` command + `onPhotoCaptured` event). Promise resolution via `bridge.uiManager.addUIBlock` on `LiveFilmCameraModule` is cleaner with async/await in React Native!

4. **Xcode Project Registration (Critical!):**
   - Adding new `.swift`, `.m`, and `.metal` files requires updating `ios/AIPhotoCoach.xcodeproj/project.pbxproj` (follow the `xcode-project-setup` skill or verify `xcodebuild -scheme AIPhotoCoach -sdk iphonesimulator build`). Note `FilmAssets/` is already a folder reference, so LUT loading needs zero `.pbxproj` changes.

---

## 5. Android Native Implementation Blueprint (CameraX + GLES 3.0 `samplerExternalOES`)

### 5.1 Gradle / CameraX Dependencies Check
- `expo-camera` (`~17.0.10`) already pulls CameraX dependencies transitively, OR declare matching `androidx.camera:camera-core`, `camera-camera2`, `camera-lifecycle` explicitly in `android/app/build.gradle`.
- Before editing `android/app/build.gradle`, inspect what CameraX version `expo-camera` already resolves (`./gradlew :app:dependencies --configuration debugRuntimeClasspath | grep androidx.camera`) so versions match cleanly without conflicts.

### 5.2 Files to Create / Update
1. **`android/app/src/main/java/co/q7labs/shotcoachai/LiveFilmGlSurfaceView.kt`**
   - Extend `GLSurfaceView(context)`, call `setEGLContextClientVersion(3)`, `setEGLConfigChooser(8, 8, 8, 8, 0, 0)`, and `setPreserveEGLContextOnPause(false)` (recreates clean EGL resources on resume, or handle `onSurfaceCreated` safely by reloading LUT 3D textures on each new EGL context!).
   - Render mode: `RENDERMODE_WHEN_DIRTY`, triggered by `SurfaceTexture.setOnFrameAvailableListener { requestRender() }`.
   - Fragment shader (`#version 300 es` + `#extension GL_OES_EGL_image_external_essl3 : require`):
     - Samples `uniform samplerExternalOES uCameraTex` using `vTexCoord = (uTexMatrix * vec4(aUv, 0.0, 1.0)).xy` AND optional center-crop aspect ratio matrix `uCropMatrix` so `Surface` matches view aspect ratio (`PreviewView` FILL_CENTER equivalent).
     - Samples cached `uniform sampler3D uLut3D` (`33³`, `GL_RGBA8`, **MUST use `GLES30.glTexImage3D(..., GL_NEAREST)` + tetrahedral interpolation matching `FilmRecipeGlRenderer.kt`**, reloading/caching into a fresh `Map<String, Int>` cleared whenever `onSurfaceCreated` runs!).
     - Samples cached `uniform sampler2D uGrainTex` (`film_grain_512.raw`).
     - Zero `glReadPixels`, zero `Bitmap` allocations per frame! Direct draw to `GLSurfaceView` window surface at 30–60fps.
   - Thread safety: protect latest `SurfaceTexture` matrix + volatile/atomic `LiveRenderParams` snapshot so UI thread recipe/intensity updates apply cleanly at start of `onDrawFrame` with zero mutex stalls.
   - Clean teardown: release `SurfaceTexture`, delete GL textures (`lutCache`, `grainTex`, `oesTex`) & program inside GL queue event when detaching.

2. **`android/app/src/main/java/co/q7labs/shotcoachai/LiveFilmCameraView.kt`**
   - `FrameLayout` wrapping `LiveFilmGlSurfaceView`.
   - Binds CameraX `ProcessCameraProvider`:
     - Finds nearest `LifecycleOwner` cleanly (from `themedReactContext.currentActivity as? LifecycleOwner` or `ViewTreeLifecycleOwner.get(this)`), plus observes React `LifecycleEventListener` (`onHostResume` / `onHostPause` / `onHostDestroy`) and `active` prop.
     - `Preview` use case backed by `SurfaceTexture.setDefaultBufferSize(targetW, targetH)` → `Surface(surfaceTexture)` provided on `ContextCompat.getMainExecutor(context)`.
     - Sets preview aspect ratio (`AspectRatio.RATIO_4_3` or `16_9` matching `ImageCapture`) and listens to `transformationInfo` / `sensorRotationDegrees` so rotation & front-cam mirror (`isFrontFacing`) stay aligned on all Android OEM devices.
     - `ImageCapture` use case (`CAPTURE_MODE_MINIMIZE_LATENCY` or `CAPTURE_MODE_MAXIMIZE_QUALITY`) writes ungraded original JPEG to `File(context.filesDir, "shotcoach-images/shotcoach-live-${nanoTime}.jpg")`.
     - Tap-to-focus: `SurfaceOrientedMeteringPointFactory` → `camera.cameraControl.startFocusAndMetering(...)`.
     - Zoom: `camera.cameraControl.setZoomRatio(zoom)`.
     - Flash: updates `imageCapture.flashMode`.

3. **`android/app/src/main/java/co/q7labs/shotcoachai/LiveFilmCameraViewManager.kt` + `FilmRecipePackage.kt`**
   - Register `LiveFilmCameraViewManager(reactContext)` inside `FilmRecipePackage.createViewManagers(reactContext)` (currently returns `emptyList()` in [FilmRecipePackage.kt](file:///Users/haivu/Documents/hai/shotcoachai/android/app/src/main/java/co/q7labs/shotcoachai/FilmRecipePackage.kt)).
   - Keep `LiveFilmCameraModule` (companion `ReactContextBaseJavaModule`) or view command to handle `capturePhoto(viewTag, flash, promise)` cleanly via `UIManagerModule.addUIBlock`.

### 5.3 Minor Still-Renderer Cleanups Found During Android Audit
While touching native still/live shared helpers, also polish these two tiny items noticed during the Android stress test:
1. **Unique output filenames (zero 1ms collision risk):**
   - `FilmRecipeGlRenderer.kt:1135` (`saveBitmapAsJpeg`) and `FilmRecipeModule.swift:441` (`makeOutputFileURL`) currently name files using millisecond timestamps (`shotcoach-recipe-local-${millis}.jpg`). Switch to an atomic counter + `nanoTime` / short UUID suffix so rapid parallel/sequential calls can never overwrite each other.
2. **Optional DirectByteBuffer reuse in `FilmRecipeGlRenderer.kt`:**
   - Currently allocates a fresh `ByteBuffer.allocateDirect(width * height * 4)` per still render (GC collects cleanly, verified zero leak over 125 renders, ~44 MB transient peak on 12MP export). Optional: keep a single reusable preview-sized buffer (e.g. `<= 1280×1280×4`) on the GL thread if low-RAM Android (`2–3 GB`) optimization is desired.

---

## 6. React Native Wrapper, Screen & Navigation Wiring

1. **`src/features/photo-recipes/components/LiveFilmCameraView.tsx`**
   - Check native availability via `UIManager.getViewManagerConfig('LiveFilmCameraView') != null`.
   - Wrap `requireNativeComponent<NativeLiveFilmCameraProps>('LiveFilmCameraView')` + export `captureLiveFilmPhoto(viewRef, flash)`.
2. **`src/features/photo-recipes/LiveFilmCameraScreen.tsx`**
   - Dedicated viewfinder screen re-using `FilmStudioStrip`, `FilmIntensitySlider`, and `RecipeDetailScreen` (`asSheet`).
   - Request camera permission cleanly via `Camera.useCameraPermissions()` from `expo-camera` (or `PermissionsAndroid` + iOS `AVCaptureDevice.authorizationStatus`) before mounting `LiveFilmCameraView` with `active={isFocused && appState === 'active'}`.
   - On photo captured: set `PickedPhoto` in `useAnalysisStore.getState().setCurrentPhoto(picked)` and call `onCaptured(activeRecipe.id, activeIntensity)`.
   - On quick gallery button: allow importing from Photo Library straight into `FilmStudioScreen` with current `activeRecipe.id` + `activeIntensity`.
3. **Navigation Wiring:**
   - `src/services/tracking/trackingTypes.ts`: add `'live_film_camera'` to `TrackingScreenName`.
   - `src/core/navigation/navigationTypes.ts`: add `LiveFilmCamera: { initialRecipeId: string }` to `RootStackParamList`, and optional `initialIntensity?: number` to `FilmStudio` params.
   - `src/core/navigation/RootStackNavigator.tsx`: add `<Stack.Screen name="LiveFilmCamera" ... options={cameraScreenStackOptions} />`.
   - `src/core/navigation/AppNavigationProvider.tsx`:
     - In `openFilmStudioWithCamera`: if `shouldUseLocalFilmEngine() && isLiveFilmCameraAvailable()`, navigate to `LiveFilmCamera` (`{ initialRecipeId: recipe.id }`); otherwise fall back cleanly to existing `CameraScreen`.
     - In `retakeCameraFromFilmStudio`: if `'LiveFilmCamera'` is in stack or live camera is enabled, pop/replace to `LiveFilmCamera` (`{ initialRecipeId: activeRecipeId }`).
     - Ensure returning from `LiveFilmCamera` after capture (`navigate('FilmStudio', ...)` or `replace`) preserves back navigation cleanly (pressing Back in `FilmStudioScreen` returns to `LiveFilmCamera` or `Films` tab cleanly).
   - `src/features/photo-recipes/FilmStudioScreen.tsx`: seed `intensityMap[initialRecipeId]` from optional `initialIntensity` prop.

---

## 7. Phased Rollout & Verification Checklist

### Phase 1 — iOS Live Film Camera
- [ ] Extract shared LUT/WB helpers cleanly in Swift (`FilmAssetsLoader`, `FilmWhiteBalance`).
- [ ] Implement `LiveFilmShader.metal`, `LiveFilmCameraView.swift`, `LiveFilmCameraViewManager.swift`, `LiveFilmCameraViewManagerBridge.m`.
- [ ] Register new Swift/Metal/ObjC files in `ios/AIPhotoCoach.xcodeproj/project.pbxproj`.
- [ ] Implement `LiveFilmCameraView.tsx` + `LiveFilmCameraScreen.tsx` + navigation wiring (with Simulator nil-camera fallback).
- [ ] Build & verify on iOS Simulator (`xcodebuild` + Metro) AND test live viewfinder + 40-recipe hot-switch + Strength slider + Shutter capture → `FilmStudioScreen` on a **physical iPhone** (check FPS, exposure/focus tap, front-cam mirror, portrait/landscape EXIF orientation).

### Phase 2 — Android Live Film Camera
- [ ] Check resolved CameraX version from `expo-camera` and configure dependencies if needed.
- [ ] Extract shared `FilmAssetStore` + `FilmWhiteBalance` Kotlin helpers; add unique output filename suffix to `FilmRecipeGlRenderer.kt`.
- [ ] Implement `LiveFilmGlSurfaceView.kt`, `LiveFilmCameraView.kt`, `LiveFilmCameraViewManager.kt` and register in `FilmRecipePackage.kt`.
- [ ] Build `:app:assembleDebug` + test on Android Emulator (virtual camera scene) & physical Android device (orientation lock/sensor rotation, front mirror, 40-recipe rapid switch, pause/resume lifecycle, `dumpsys meminfo` + `fdCount` leak check).

### Phase 3 — Verification & Polish
- [ ] Run `npm run typecheck` (0 errors across all modified/new files).
- [ ] Run `python3 -I map/_tools/links.py . --skip node_modules --skip graphify-out --skip ios --skip android --skip demos --skip screenshots` (`0 broken`).
- [ ] Trademark grep across all new `src/` files (`0` brand hits).
- [ ] Verify AI Coach (`CameraScreen`), Pose Guide, AI Darkroom tools, and History have 0 regressions.
- [ ] Update `map/objects/studio-flows/photo-recipe.md`.

---

## 8. Starter Prompt for New Chat

Copy and paste this into a new conversation:

> Đọc kỹ tài liệu `docs/LIVE_FILM_CAMERA_PLAN.md`, `map/objects/studio-flows/photo-recipe.md` và `AGENTS.md`. Bắt đầu triển khai tính năng **Live Film Camera** (áp dụng 40 công thức màu film trực tiếp trên viewfinder camera 30–60fps). Làm theo từng Phase: kiểm tra & implement Phase 1 (iOS Metal + RN UI & navigation) trước hoặc làm song song Phase 1 + Phase 2 nếu phù hợp, giữ nguyên `CameraScreen.tsx` cho AI Coach & Pose Guide, đảm bảo zero-trademark trong `src/` và verify build thực tế trên Simulator/Emulator.
