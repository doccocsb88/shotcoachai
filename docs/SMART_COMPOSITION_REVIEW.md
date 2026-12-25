# Đánh giá RFC Smart Composition: nhờ Antigravity kiểm tra lại

**Ngày:** 2026-12-25
**Người đánh giá lượt 1:** Claude
**Người kiểm tra lượt 2:** Antigravity
**Tài liệu gốc:** [SMART_COMPOSITION_RFC.md](SMART_COMPOSITION_RFC.md) (mục 1-6 là đề xuất gốc, mục 7-14 là phần review)
**Code đối chiếu:** commit `8be88b8`

## 1. Việc cần Antigravity làm

1. Tự mở code để kiểm chứng từng kết luận ở mục 3 và 4. **Đừng tin sẵn; mục tiêu là tìm chỗ sai.**
2. Trả lời các câu hỏi phản biện ở mục 6.
3. Tìm những rủi ro mà lượt 1 bỏ sót.
4. Ghi kết quả vào mục 8 của file này.

**Phạm vi:** chỉ đánh giá. Không sửa code và không sửa RFC. Đọc [map/AGENTS.md](../map/AGENTS.md) trước nếu cần hiểu kiến trúc.

**Giới hạn của lượt 1:** chỉ đọc code và tính toán. Chưa build, chưa chạy trên máy thật, chưa đo hiệu năng hay nhiệt.

## 2. Kết luận lượt 1

Kiến trúc đúng hướng (native gửi tín hiệu thô, TypeScript chấm điểm, không đưa pixel qua bridge). Phạm vi v1 và các ngưỡng chưa sẵn sàng để code.

Đề xuất: làm **Power-Point Lock và chip gợi ý** trước; tự đổi lưới chỉ là thử nghiệm sau. Rút bộ tự chọn còn `thirds`, `negative_space`, `center_v`, `circle` và nhóm chân trời (`thirds_h`, `center_h`).

## 3. Sáu lỗi chặn

| # | Kết luận | Bằng chứng | Cách kiểm chứng |
|---|---|---|---|
| B1 | Ở **Film camera**, ảnh lưu khác khung ngắm. Trên màn 390x844, điểm x=0,333 trên khung ngắm thành x=0,397 trong ảnh | `LiveFilmCameraScreen.tsx:1141` (preview tràn màn hình), `:523` đến `:540` (chụp rồi lưu, không crop); `FilmRecipeModule.swift:103-106` (chỉ thu nhỏ) | Log `captured.width/height`, chụp một vật nằm đúng đường 1/3 rồi đo trên ảnh |
| B2 | Luật flat-lay `pitch < -70°` không bao giờ đúng, vì pitch bị giới hạn ở ±60° | `cameraOrientationMath.ts:101-104` và `:115-118` | Đọc code |
| B3 | "Giữ >= 300 ms" ở 3 Hz chỉ tương đương một mẫu | RFC mục 2 và 4 | 1000 / 3 = 333 ms mỗi mẫu |
| B4 | Bán kính 0,06 không tách được `thirds` và `phi_grid` | `compositionGuides.ts:407` và `:430` | Khoảng cách = √2 × (0,382 - 0,333) = 0,069, nên hai vùng khóa chồng nhau |
| B5 | Không thể chừa khoảng trống theo hướng nhìn bằng `variant` | `compositionGuides.ts:89` và `:97`: `variantCount: 1` | Đọc code |
| B6 | `thirds_h`, `thirds_v` không có điểm để khóa | `compositionGuides.ts:456` và `:467`: `points: []` | Đọc code |

**Công thức B1:** `x_ảnh = (x_ngắm - 0,5) × (tỉ lệ màn / tỉ lệ ảnh) + 0,5`, với ảnh dọc 3:4 và tỉ lệ màn = 390/844. Giả định cảm biến trả ảnh 4:3; cần xác nhận trên máy.

**Lượt 1 đã tự sửa một lỗi:** bản review đầu ngụ ý B1 đúng với cả hai camera. Thực tế `expo-camera` trên iOS đã crop theo khung ngắm (`node_modules/expo-camera/ios/Current/CameraPhotoCapture.swift:157-160`). Vì vậy B1 chỉ chắc chắn với Film camera; Coach trên Android có vẻ cũng bị, nhưng chưa xác minh. Đề xuất cho v1 cũng đổi từ "khung ngắm 3:4" sang "crop ảnh theo khung ngắm".

## 4. Các kết luận khác cần kiểm chứng

| # | Kết luận | Bằng chứng |
|---|---|---|
| C1 | Khung ngắm Metal chạy 30 fps, không phải 60 | `LiveFilmCameraView.swift:215` |
| C2 | Khung hình về cùng `sessionQueue` với chụp, zoom và lấy nét, nên chạy Vision trong `captureOutput` sẽ làm chậm nút chụp | `LiveFilmCameraView.swift:455`, `:603`, `:664` |
| C3 | `cropScaleForFocus` bị data race: ghi khi vẽ, đọc ở `sessionQueue`, không có lock | `LiveFilmCameraView.swift:801` và `:571` |
| C4 | Nếu Auto gọi `setCompositionGuide`, nó ghi AsyncStorage mỗi lần và ghi đè lựa chọn tay của người dùng | `studioThemeStore.ts:197-218` |
| C5 | Trường lưu mới sẽ bị mất khi đổi palette, vì mỗi hàm ghi tự dựng lại cả object | `studioThemeStore.ts:140`, `:168`, `:194`, `:210`, `:226` |
| C6 | Dự án chưa có `react-native-reanimated`, nên hiệu ứng phải dùng `Animated` | `package.json` |
| C7 | `setUpdateInterval` của DeviceMotion dùng chung toàn module; hai hook khác chu kỳ sẽ ghi đè nhau | `useCameraOrientationCoach.ts:74` |
| C8 | `expo-camera` trên Android đã gắn sẵn `ImageAnalysis`, nên có thể patch thay vì migrate | `ExpoCameraView.kt:453`, `:485` trong `node_modules/expo-camera` |
| C9 | Patch nguồn `expo-camera` có thể không có tác dụng, vì gói dùng AAR dựng sẵn và iOS bật module biên dịch sẵn | `expo-module.config.json` của gói; `ios/Podfile.properties.json:9` |

## 5. Những điểm lượt 1 chưa chắc

Đây là chỗ dễ sai nhất, nên ưu tiên kiểm tra:

- `VNDetectHumanRectanglesRequest.upperBodyOnly` mặc định là `true`.
- Dấu của `yaw` trong Vision, nhất là với camera trước đã lật gương.
- Giữ `CVPixelBuffer` khi Vision đang chạy có thể làm cạn buffer pool của camera.
- `Preview + ImageCapture + ImageAnalysis` bind được trên máy Android LIMITED/LEGACY.
- Công thức vị trí chân trời: `y = 0,5 + 0,5 × tan(pitch) / tan(FOV dọc / 2)`, gồm cả dấu của pitch và cách lấy FOV sau zoom.
- Các ngưỡng khóa (vào 0,05; ra 0,08; 300 ms và ít nhất 3 mẫu), tần suất 8-10 Hz và mục tiêu hiệu năng đều là **giá trị khởi điểm, chưa đo**.

## 6. Câu hỏi phản biện

1. Khóa điểm + chip gợi ý có thật sự tốt hơn tự đổi lưới không? Nêu lập luận mạnh nhất cho phía ngược lại.
2. Với B1, nên crop ảnh theo khung ngắm, đổi sang khung ngắm 3:4, hay vẽ lưới theo tọa độ ảnh? Crop làm mất khoảng 38% điểm ảnh trên màn dài.
3. Nhận diện mặt ở 8-10 Hz cạnh shader Metal có hợp lý trên iPhone 12/13 không, hay nên nhận diện chậm hơn rồi theo dõi bằng `VNTrackObjectRequest`?
4. Bỏ `VNClassifyImageRequest` khỏi v1 có làm mất giá trị đáng kể nào không?
5. Android v1 chỉ dùng khuôn mặt có đủ hữu ích để phát hành không?
6. Phát hành trước ở Film camera có đúng không, khi tính năng này hợp với camera Coach hơn?
7. Nếu chỉ được làm một việc trong hai tuần, đó nên là gì?

## 7. Quyết định thuộc về chủ dự án

Antigravity có thể khuyến nghị, nhưng không tự chốt:

- Cách xử lý B1.
- Film camera ra trước, hay chờ camera Coach.
- Miễn phí hay PRO.

## 8. Kết quả của Antigravity

> Đã đối chiếu trực tiếp toàn bộ file mã nguồn trong workspace (không chỉ tin theo báo cáo lượt 1) và kiểm tra thêm tài liệu chính thức của Apple Vision / AVFoundation / Android CameraX.

### 8.1 Kiểm chứng

| # | Kết quả | Bằng chứng / ghi chú |
|---|---|---|
| B1 | **ĐÚNG** | Xác nhận cả **Film iOS**, **Film Android**, và **Coach Android** đều bị lệch; chỉ **Coach iOS** đã crop. Film iOS: `LiveFilmCameraScreen.tsx:773,1141` tràn màn hình, `:523-540` không crop; `LiveFilmCameraView.swift:790-801` aspect-fill (`uvScaleX = viewAspect / texAspect = 0.6161` trên 390×844 với ảnh 3:4 ⇒ `x = 0.3333` thành `0.3973`); `FilmRecipeModule.swift:103-112` chỉ scale theo `maxOutputEdge`. Film Android: `LiveFilmCameraView.kt:329,357` đặt `RATIO_4_3`, `LiveFilmGlSurfaceView.kt:522-531` aspect-fill, `LiveFilmCameraView.kt:200-238` lưu nguyên khung. Coach iOS: `node_modules/expo-camera/ios/Current/CameraPhotoCapture.swift:145-160` đã crop qua `AVMakeRect`. **Bổ sung kiểm chứng Coach Android:** `node_modules/expo-camera/android/src/main/java/expo/modules/camera/ExpoCameraView.kt:455-466` tạo `UseCaseGroup` không gọi `setViewPort` và `tasks/ResolveTakenPicture.kt:120-169,249-280` chỉ xoay/lật không crop ⇒ **Coach Android chắc chắn cũng bị B1**. |
| B2 | **ĐÚNG** | `src/features/camera/cameraOrientationMath.ts:101-104` và `:115-118` đều `clamp(..., -60, 60)` ⇒ `pitchDeg < -70` không bao giờ thỏa mãn. |
| B3 | **ĐÚNG** | Ở 3 Hz (~333 ms/mẫu), điều kiện `>= 300 ms` chỉ tương đương 1 mẫu duy nhất, chưa có debounce nhiều mẫu. |
| B4 | **ĐÚNG** | `src/features/camera/compositionGuides.ts:407-410` (`thirds`: `1/3`) và `:429-432` (`phi_grid`: `1 - 0.618 = 0.382`). Khoảng cách chuẩn hóa = `√2 × (0.382 - 0.3333) = 0.0688`, hai vùng bán kính `0.06` chồng mạnh. Ngay cả khi đổi sang đơn vị short edge trên 390×844, hai điểm cách nhau `45 pt` (~`0.115 × 390`), vùng vào `0.05` (`19.5 pt`) tách được nhưng vùng giữ khóa `0.08` (`31.2 pt`) vẫn chồng (`62.4 > 45 pt`). |
| B5 | **ĐÚNG** | `src/features/camera/compositionGuides.ts:89` (`thirds`) và `:97` (`phi_grid`) đều có `variantCount: 1`, không có `flipAxes`. Cần `targetPointIndex` riêng. |
| B6 | **ĐÚNG** | `src/features/camera/compositionGuides.ts:456` (`thirds_h`) và `:467` (`thirds_v`) đều trả `points: []`. |
| C1 | **ĐÚNG** | `ios/AIPhotoCoach/LiveFilmCameraView.swift:215` đặt `view.preferredFramesPerSecond = 30`. Lưu ý thêm: Android (`LiveFilmGlSurfaceView.kt:364,462-465`) dùng `RENDERMODE_WHEN_DIRTY` theo tốc độ frame CameraX, không khóa cứng 30 fps. |
| C2 | **ĐÚNG** | `ios/AIPhotoCoach/LiveFilmCameraView.swift:455` gắn `setSampleBufferDelegate(self, queue: sessionQueue)`, trùng hàng đợi với `applyZoom` (`:510`), `applyExposureBias` (`:536`), `focusAtPoint` (`:567`), `capturePhoto` (`:603`). |
| C3 | **ĐÚNG** | `ios/AIPhotoCoach/LiveFilmCameraView.swift:801` ghi `cropScaleForFocus` trong `draw(in:)` (MTKView / main thread), trong khi `:571` đọc trên `sessionQueue` không có lock. |
| C4 | **ĐÚNG** | `src/core/store/studioThemeStore.ts:197-218`: `setCompositionGuide` luôn ghi `AsyncStorage` qua `saveStudioPrefs` và ghi đè `lastActiveCompositionGuide` khi `guide !== 'off'`. |
| C5 | **ĐÚNG** | `src/core/store/studioThemeStore.ts:139-147`, `:167-174`, `:185-192`, `:210-217`, `:226-233` đều dựng lại object `PersistedStudioPrefs` thủ công nên dễ làm mất trường mới khi một hàm khác ghi đè. |
| C6 | **ĐÚNG** | `package.json:19-57` không cài `react-native-reanimated`. |
| C7 | **ĐÚNG** | `node_modules/expo-sensors/build/DeviceMotion.js:48` export một singleton; iOS `node_modules/expo-sensors/ios/DeviceMotionModule.swift:28-30` ghi thẳng vào `motionManager.deviceMotionUpdateInterval`; Android `node_modules/expo-sensors/android/src/main/java/expo/modules/sensors/modules/DeviceMotionModule.kt:67-69` ghi thẳng vào trường `updateInterval` dùng chung toàn module. |
| C8 | **ĐÚNG** | `node_modules/expo-camera/android/src/main/java/expo/modules/camera/ExpoCameraView.kt:453,462-463,485-503` luôn khởi tạo và bind `imageAnalysisUseCase` ở chế độ `PICTURE`. Tuy nhiên có rủi ro ẩn lớn khi patch (xem mục 8.4 #4). |
| C9 | **ĐÚNG** | `node_modules/expo-camera/expo-module.config.json:7-13` cấu hình `publication` trỏ `local-maven-repo` (thư mục `node_modules/expo-camera/local-maven-repo/host` tồn tại sẵn trong repo); `ios/Podfile.properties.json:9` bật `"EXPO_USE_PRECOMPILED_MODULES": "true"`. Patch nguồn `expo-camera` có nguy cơ bị bỏ qua hoàn toàn khi build. |

### 8.2 Điểm chưa chắc ở mục 5

1. **`VNDetectHumanRectanglesRequest.upperBodyOnly`:** **Xác nhận mặc định là `true`** theo tài liệu chính thức của Apple Vision (`VNDetectHumanRectanglesRequest.upperBodyOnly`). Phải đặt `upperBodyOnly = false` (hỗ trợ từ iOS 15+; app hiện đặt `ios.deploymentTarget = 16.4` ở `ios/Podfile.properties.json:5`, dùng tốt).
2. **Dấu `yaw` của `VNFaceObservation` & camera trước:** Đơn vị là **radian** (cần đổi sang độ). Với `LiveFilmCameraView.swift:468-473`, camera trước đã đặt `conn.isVideoMirrored = true` ở tầng `AVCaptureConnection`, nên Vision đọc trực tiếp buffer **đã lật ngang** — dấu `yaw` tương đối với hướng quay thực của người dùng sẽ ngược lại so với camera sau. Không nên suy đoán bằng tay; bắt buộc kiểm chứng bằng ảnh fixture quay mặt trái/phải trên cả 2 camera trước khi bật logic *lead room*.
3. **Cạn `CVPixelBuffer` pool của `AVCaptureVideoDataOutput`:** **Xác nhận có rủi ro thật** theo tài liệu AVFoundation (pool chỉ giữ rất ít buffer, trong khi `LiveFilmCameraView.swift:664-667` đã giữ sẵn 1 buffer trong `latestPixelBuffer`). Phải copy/downscale sang buffer riêng (~640 px, ví dụ ring buffer 2 slot qua `vImage` hoặc Metal blit) và thả `CMSampleBuffer`/`CVPixelBuffer` gốc ngay trước khi chạy Vision.
4. **Android CameraX `Preview + ImageCapture + ImageAnalysis` trên `LIMITED`/`LEGACY`:** Theo bảng guaranteed configurations của Android Camera2/CameraX: máy **`LIMITED` trở lên** hỗ trợ `PRIV (PREVIEW) + YUV (PREVIEW) + JPEG (MAXIMUM)`, nhưng máy **`LEGACY` không đảm bảo** 3 stream đồng thời nếu cấu hình độ phân giải cao. `android/app/build.gradle:199` đang dùng CameraX `1.5.0-rc01`. Cần: (a) bind cả 3 trong một lần gọi `bindToLifecycle`, (b) dùng `ResolutionSelector` mềm (~640×480, 4:3) thay vì `setTargetResolution` cứng, và (c) `try/catch` tự động rebind lại 2 use-case (`Preview + ImageCapture`) nếu bind 3 thất bại.
5. **Công thức vị trí chân trời `yHorizon = 0.5 + 0.5 * tan(pitch) / tan(VFOV / 2)`:**
   - **Về dấu `pitch`: ĐÚNG.** Trong `cameraOrientationMath.ts:16,58`, `pitchDeg > 0` là camera ngước lên ⇒ chân trời hạ xuống dưới ⇒ `yHorizon > 0.5` trong hệ `top-left origin`.
   - **Về cách tính `VFOV` sau zoom: CÓ BẪY LỚN trên iOS (xem mục 8.4 #3).** `activeFormat.videoFieldOfView` là **Horizontal FOV của cảm biến landscape** tại `videoZoomFactor = 1.0`, phải tính theo `tan`: `tan(FOV_zoomed / 2) = tan(FOV_base / 2) / device.videoZoomFactor` (không chia tuyến tính và phải phân biệt trục cảm biến landscape vs khung ngắm portrait).
6. **Các ngưỡng khóa (0.05/0.08, 300 ms + 3 mẫu, 8–10 Hz):** Hợp lý làm mốc khởi điểm (vùng vào `0.05` đủ tách điểm nhưng vùng giữ `0.08` cần test thực tế với tay cầm rung), nhưng tất cả đều phải hiệu chỉnh lại bằng replay log trên thiết bị thật.

### 8.3 Trả lời câu hỏi phản biện

1. **Khóa điểm + chip gợi ý vs Tự đổi lưới:**
   - *Lập luận mạnh nhất cho Tự đổi lưới:* Người dùng phổ thông không biết bố cục là gì muốn "giơ máy lên thấy app tự hiểu và đổi lưới ngay" mà không phải đọc hay bấm thêm 1 nhịp trong 2–3 giây ngắn ngủi trước khi chụp; về mặt demo/ASO cũng tạo hiệu ứng "AI wow" mạnh hơn Suggest chip.
   - *Đánh giá:* Dù vậy, **bắt đầu bằng Power-Point Lock + Suggest chip ở v1 vẫn đúng**. Rủi ro đổi sai lưới lúc user đang căn chụp gây mất niềm tin rất nặng. Dùng Suggest chip để đo precision & tỷ lệ chấp nhận ngoài thực tế trước, rồi mới mở Auto opt-in ở Phase 4 là an toàn hơn nhiều.
2. **Cách xử lý B1 (Crop ảnh vs Khung ngắm 3:4 vs Lưới theo tọa độ ảnh):**
   - Loại bỏ phương án vẽ lưới theo tọa độ ảnh trên preview tràn màn hình (đường 1/3 dọc nhảy ra `0.229 / 0.771`, trông lệch và che mất 2 rìa ảnh).
   - **Phản biện lại khuyến nghị B của lượt 1:** Với Film camera (`EXPORT_MAX_EDGE = 3840`, bán chất lượng ảnh film cổ điển 3:4 / đăng mạng xã hội 4:5), tự ý cắt bỏ ~38% pixel ngang để xuất ảnh dài ~9:19.5 là sự đánh đổi chất lượng ảnh rất nặng và làm thay đổi kỳ vọng của người dùng Film hiện tại.
   - **Khuyến nghị thay thế:** Ưu tiên **Phương án A (khung ngắm 3:4)** — đặt vùng preview 3:4 gọn giữa `topHud` và `bottomDeck` trên nền `#06080C` (thực tế hai thanh HUD trên/dưới hiện đã chiếm gần hết phần dư của màn hình dài, và còn giải quyết luôn rủi ro điểm khóa bị HUD che ở mục 8.4 #6), hoặc hỗ trợ nút chọn tỷ lệ `3:4` (mặc định) / `Full` (crop theo viewport).
3. **Nhận diện mặt 8–10 Hz vs Nhận diện chậm + `VNTrackObjectRequest`:**
   - Trên iPhone 12/13 (A14/A15), `VNDetectFaceRectanglesRequest` chạy Neural Engine trên ảnh ~640 px khá nhẹ và **giữ được cả `yaw` lẫn chống trôi khung tốt hơn `VNTrackObjectRequest`** (vốn dễ trôi khi quay đầu hoặc lia máy nhanh và không có `yaw`).
   - Nên dùng **adaptive rate**: chạy **3 Hz khi idle (chưa thấy mặt)**, chỉ tăng lên **8–10 Hz khi đã có mặt để bám khóa mượt**, và tự hạ tần suất theo `ProcessInfo.thermalState`.
4. **Bỏ `VNClassifyImageRequest` khỏi v1:**
   - **Không mất giá trị đáng kể ở v1.** Tập 5–6 bố cục cốt lõi (`thirds`, `negative_space`, `center_v`, `center_h`, `thirds_h`, `circle`) đều bám vào hình học + khuôn mặt + IMU, không cần nhãn phân loại cảnh. Bỏ đi giảm rủi ro nhiệt, giảm công bảo trì bộ nhãn theo bản iOS; chỉ cân nhắc lại nếu tập test §12 cho thấy thiếu tín hiệu ngữ cảnh.
5. **Android v1 chỉ dùng khuôn mặt:**
   - **Đủ hữu ích để phát hành**, vì phần lớn ảnh trên app photo coaching (chân dung, du lịch, cafe, pose) có người trong khung. Khóa điểm vào mắt/mặt + gợi ý *lead room* theo `yaw` mang lại giá trị thật và đáng tin hơn nhiều so với saliency tự chế dễ bắt nhầm đèn/biển hiệu. Chỉ cần copy UI trung thực, không hứa nhận diện mọi đồ vật trên Android v1.
6. **Phát hành trước ở Film camera vs Coach camera:**
   - **Đúng cho giai đoạn kiểm chứng kỹ thuật (Phase 1 / TestFlight / rollout hẹp)** vì `LiveFilmCameraView` đã tách biệt, có sẵn `CVPixelBuffer`, tránh chạm vào `CameraScreen.tsx` (2.100 dòng).
   - **Sai nếu coi đó là bản phát hành chính thức dài hạn hoặc gắn Paywall**, vì bản sắc "Smart Composition" gắn chặt với **Coach camera** nhất. Cần giữ rõ mốc: chứng minh giá trị trên Film camera trước, rồi đưa sang Coach camera trước khi marketing mạnh.
7. **Nếu chỉ được làm 1 việc trong 2 tuần:**
   - **Giải quyết B1 + làm trọn vẹn "Face Power-Point Lock" trên iOS Film Camera** (kèm unit test pure TS, replay log, đo Instruments/thermal thực tế và cập nhật `privacy-policy.html`). Đây là lát cắt dọc nhỏ nhất vừa sửa một lỗi lệch bố cục có thật, vừa kiểm chứng được trải nghiệm cốt lõi trước khi mở rộng sang Suggest/Auto/Android/Coach.

### 8.4 Rủi ro lượt 1 bỏ sót

1. **Android 12+ bị giới hạn `DeviceMotion` ở tối đa 5 Hz (200 ms):** `app.json:54-66` chưa khai báo `android.permission.HIGH_SAMPLING_RATE_SENSORS`. Theo `node_modules/expo-sensors/build/DeviceSensor.js:42-48`, từ Android 12 (API 31) trở lên hệ thống ép chu kỳ tối thiểu 200 ms. Motion gate và tính chân trời theo IMU trên Android sẽ chậm hơn dự kiến nếu không biết giới hạn này. (Ngoài ra `app.json:59` đang chặn `ACTIVITY_RECOGNITION` trong khi `DeviceMotionModule.kt:71-79` xin đúng quyền này nếu gọi `requestPermissionsAsync`.)
2. **Chạy song song hai `CMMotionManager` trên iOS:** `ios/AIPhotoCoach/LiveFilmCameraViewManager.swift:14` tạo một `CMMotionManager` riêng trong `PhysicalOrientationTracker` (chạy accelerometer khi `LiveFilmCameraView` active tại `:156`), trong khi `node_modules/expo-sensors/ios/DeviceMotionModule.swift:12` tạo một `CMMotionManager` thứ hai. Apple khuyến cáo mỗi app chỉ nên có duy nhất 1 `CMMotionManager`. Nếu thêm `DeviceMotion` vào `LiveFilmCameraScreen` qua `expo-sensors`, hai manager sẽ chạy chồng nhau. Giải pháp sạch: nâng cấp `PhysicalOrientationTracker` dùng `startDeviceMotionUpdates` để cấp cả orientation lẫn pitch/roll/rotationRate từ **một** `CMMotionManager` duy nhất.
3. **Bẫy tính `verticalFovDeg` trên iPhone Multi-Camera & hướng Portrait:** `LiveFilmCameraView.swift:380-391` ưu tiên `.builtInTripleCamera` / `.builtInDualWideCamera`. Ở virtual device này, `activeFormat.videoFieldOfView` là **Horizontal FOV (cạnh dài của cảm biến landscape)** ở `videoZoomFactor = 1.0` (ống siêu rộng `0.5x`), trong khi `1x` rộng ứng với `videoZoomFactor = wideFactor` (`2.0`). Khi cầm máy dọc (portrait) với aspect-fill (`uvScaleY = 1.0`), chiều dọc màn hình chính là cạnh dài cảm biến nên `tan(VFOV_view / 2) = uvScaleY * tan(baseHFOV / 2) / device.videoZoomFactor` (ưu tiên `geometricDistortionCorrectedVideoFieldOfView` nếu > 0, dùng `device.videoZoomFactor` thật thay vì `logicalZoom`). Tính sai trục hoặc chia tuyến tính sẽ làm `yHorizon` lệch rất mạnh.
4. **Cạm bẫy thực thi nếu patch `expo-camera` Android (Spike 1b):** `node_modules/expo-camera/android/src/main/java/expo/modules/camera/ExpoCameraView.kt:487-495` đang cấu hình `ImageAnalysis` với `ResolutionStrategy.HIGHEST_AVAILABLE_STRATEGY` (độ phân giải cao nhất) và gắn analyzer trên **`ContextCompat.getMainExecutor(context)` (main thread)**. Nếu patch `expo-camera`, phải sửa cả độ phân giải lẫn executor, lại đối mặt với C9 (prebuilt AAR / `EXPO_USE_PRECOMPILED_MODULES`) và vỡ patch mỗi lần nâng Expo SDK. Cần cân nhắc nghiêm túc phương án hợp nhất `CameraScreen` sang `LiveFilmCameraView` passthrough thay vì patch `expo-camera`.
5. **Tap-to-focus hiện tại chưa khớp `compositionRect` (ảnh hưởng mục 10.1):** Mục 10.1 đề xuất dùng tap-to-focus để ghi đè chủ thể trong 5 giây. Tuy nhiên trên Android, `LiveFilmCameraView.kt:190-198` dùng `SurfaceOrientedMeteringPointFactory(w, h)` không bù `cropScale` như `LiveFilmGlSurfaceView.kt:522-531`; còn trên iOS, `LiveFilmCameraView.swift:571` đang đọc `cropScaleForFocus` bị data race (C3). Cần sửa đồng bộ trước khi tin vào tọa độ tap-to-focus.
6. **Điểm khóa bị HUD và Bottom Deck che khuất:** Trên cả `LiveFilmCameraScreen.tsx:801` và `CameraScreen.tsx:1506`, `CompositionGuideOverlay` dùng `StyleSheet.absoluteFill` phủ cả dưới `topHud` và `bottomDeck`. Trên màn `390×844`, điểm khóa của `negative_space` (`y = 0.20` hoặc `y = 0.80`) hoặc `golden_spiral` (`y = 0.281 / 0.719`) dễ rơi sát hoặc chìm sau HUD/dải chọn film. Nếu chốt B1 theo **khung ngắm 3:4 (Phương án A)**, rủi ro này được giải quyết triệt để.

### 8.5 Kết luận

**Chọn: `làm nhưng cần sửa`.**

Lý do:
- Toàn bộ 6 lỗi chặn (B1–B6) và 9 điểm kỹ thuật (C1–C9) của lượt 1 đều **ĐÚNG** sau khi tự kiểm chứng từng dòng code, và còn xác nhận thêm Coach Android cũng bị B1.
- Kiến trúc cốt lõi (native gửi tín hiệu thô → TypeScript chấm điểm → tách Phase 0/1/2/3/4) là vững chắc, không cần thiết kế lại từ đầu.
- Tuy nhiên cần bổ sung 4 điều chỉnh trước khi vào code:
  1. **Chốt B1 (khuyến nghị chủ dự án cân nhắc kỹ khung ngắm 3:4 thay vì mặc định crop mất 38% pixel của Film camera)** — giải quyết luôn lỗi điểm khóa bị che bởi HUD/deck.
  2. **Dùng adaptive rate (3 Hz idle → 8–10 Hz khi bám mặt)** và **gộp cảm biến iOS về 1 `CMMotionManager` duy nhất** trong `PhysicalOrientationTracker`.
  3. **Chốt đúng công thức `VFOV` theo `device.videoZoomFactor` + trục cảm biến portrait + `uvScaleY`** (và ghi nhận giới hạn 5 Hz trên Android 12+ nếu chưa thêm `HIGH_SAMPLING_RATE_SENSORS`).
  4. **Đánh giá lại Spike 1b (patch `expo-camera`)** so với việc dùng chung `LiveFilmCameraView` passthrough do rào cản C9 + `ImageAnalysis` main-thread/high-res trong `expo-camera`.
