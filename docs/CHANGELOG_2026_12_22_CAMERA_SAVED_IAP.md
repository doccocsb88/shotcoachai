# Changelog & Review Notes — 2026-12-22

Tài liệu tổng hợp toàn bộ thay đổi trong phiên làm việc ngày **2026-12-22** trên branch `feat/film-ev-vignette` (chưa push lên remote).

## Tổng quan Commit

| Commit | Nội dung | Quy mô |
| --- | --- | --- |
| `6762bdb` | `feat(camera): save pose guide photos directly to gallery` | 3 files (`+167 / -64`) |
| `95a81b9` | `feat(camera): add AI Coach direct save, ghost overlay, and Saved Studio auto-save` | 14 files (`+422 / -36`) |
| `bec4798` | `fix(iap): harden StoreKit 2 entitlement unlock, already_owned, and ad disposal` | 10 files (`+324 / -65`) |

---

## Phần 1 — Camera Pose Guide: Lưu thẳng vào Gallery (`6762bdb`)

- Bỏ điều hướng sang `PoseCapturePreviewScreen` sau khi chụp trong chế độ Pose Guide.
- Luồng `takePosePhoto` mới trong [CameraScreen.tsx](../src/features/camera/CameraScreen.tsx):
  1. Khóa chống bấm đúp bằng `poseCaptureLockRef` và kiểm tra `isMountedRef`.
  2. Xin quyền write-only `MediaLibrary.requestPermissionsAsync(true)` trước khi chụp.
  3. Chụp ảnh, chạy hiệu ứng flash màn trập (`shutterFlashAnim`).
  4. Lưu thẳng vào Photo Library qua `saveImageToLibrary`.
  5. Trừ Non-AI pose credit, bắn tracking (`photoAcquired`, `resultAction('save', 'pose_guide', ...)`), hiện toast `Saved photo to Library ✓`.
  6. Chỉ xóa file tạm khi lưu thất bại (`!savedOk`) để giữ thumbnail cho `RatingPromptSheet` sau độ trễ `900ms`.
  7. Gọi `RatingManager.tryPromptAfterDelight` (`trigger: 'pose_save'`) và `AdsManager.showInterstitialIfAppropriate('pose_save')` bên ngoài khối `try/finally`.
- Gỡ prop `onPoseCaptured={navigation.openPoseCapturePreview}` khỏi `CameraRouteScreen` trong [RootStackNavigator.tsx](../src/core/navigation/RootStackNavigator.tsx).
- **Lưu ý:** Giữ nguyên `PoseCapturePreviewScreen.tsx`, route `PoseCapturePreview`, và `openPoseCapturePreview` trong [AppNavigationProvider.tsx](../src/core/navigation/AppNavigationProvider.tsx).

---

## Phần 2 — Camera AI Coach: Direct Save + Delete Ref + Ghost Overlay (`95a81b9`)

- **Khi chưa có Coach Ref:** Bấm shutter gọi AI Coach API (`/api/v1/coach/direct-edit`) và hiện thẻ `COACH REF` ở góc trên phải.
- **Khi đã có Coach Ref** (`isCoachIntent && !isPoseMode && hasCoachReference`): Mỗi lần bấm shutter chạy `takeCoachReshootPhoto()` để lưu thẳng vào Photo Library + hiện toast + `RatingManager`/`AdsManager` (`result_save`) mà không chuyển sang `GeneratedResult`.
- **Nút Delete Ref (`Trash`):** Luôn hiển thị trên thẻ góc trên phải (khắc phục lỗi nút đóng biến mất sau khi đồng bộ `referenceImageUri`), xóa cả state local lẫn navigation state qua `clearCoachReference`, và bắn `cameraAction('coach_ref_delete')` trong [TrackingManager.ts](../src/services/tracking/TrackingManager.ts).
- **Nút Expand → Ghost Overlay (`GHOST` / `CornersOut`):**
  - Chuyển thẻ `COACH REF` thành lớp phủ mờ toàn khung ngắm (`coachGhostOverlayLayer`, `pointerEvents="none"`, opacity mặc định `0.4`).
  - Thêm thanh điều khiển phía trên `dialRow` gồm `OverlayOpacitySlider`, nút thu gọn (`CornersIn`), và nút xóa (`Trash`).
  - Điều chỉnh `gridBottomInset = 220` khi Ghost Overlay đang bật.
  - Tự tắt Ghost Overlay khi tạo ref mới hoặc khi xóa ref.
  - Bắn `cameraAction('coach_ref_ghost_toggle')`.

---

## Phần 3 — Saved Studio: Auto-Save cho Pose Guide & AI Coach (`95a81b9`)

- Auto-save non-fatal vào `recentResults` (`addRecentResult`) kèm `persistImageFile` để ảnh không bị mất sau khi khởi động lại app:
  - **Pose Guide capture:** `flowType: 'poseGuide'`, `analysisId: pose:<poseId>:<ts>`, `sourceAnalysisId: pose:<poseId>`, prefix `'pose-capture'`, để trống `generatedImageUri` (hiển thị single-image).
  - **AI Coach reshoot (`COACH SHOT`):** `flowType: 'aiCoach'`, `analysisId: direct_coach:shot:<ts>`, `sourceAnalysisId: 'direct_coach:shot'`, prefix `'coach-shot'`, để trống `generatedImageUri`.
  - **AI Coach ref (`COACH REF`):** Persist cả ảnh gốc (`'original-photo'`) và ảnh ref (`'coach-ref'`) qua `createGeneratedHistoryResult` để so sánh Before/After trong Saved Studio.
- Mở rộng `FlowType` trong [analysis.ts](../src/models/analysis.ts) thêm `'poseGuide'` và phát hiện prefix `pose:`.
- Nâng `HISTORY_LIMIT` từ `20` lên `60` trong [historyStorage.ts](../src/services/storage/historyStorage.ts) và đồng bộ với [analysisStore.ts](../src/core/store/analysisStore.ts).
- Thêm tab **Poses** (`UserFocus`, empty state + CTA `Browse Pose Guides →`) trong [HistoryScreen.tsx](../src/features/history/HistoryScreen.tsx), truyền `onOpenPoses` từ [MainTabsNavigator.tsx](../src/core/navigation/MainTabsNavigator.tsx).
- Cập nhật tag card trên Saved Studio (`COACH SHOT`, `COACH REF`, tên pose viết hoa / `POSE GUIDE`).
- Tinh chỉnh [SegmentedSwitch.tsx](../src/components/common/SegmentedSwitch.tsx) (`paddingHorizontal: 6`, `adjustsFontSizeToFit`, `minimumFontScale={0.85}`) để 4 tab vừa màn hình hẹp.
- Cập nhật subtitle single-image trong [ImageResultView.tsx](../src/features/result/ImageResultView.tsx) (`<POSE TITLE> · POSE GUIDE` / `POSE GUIDE CAPTURE`, `AI COACH CAPTURE`, hoặc `STUDIO CAPTURE`).

---

## Phần 4 — Fix Logic Unlock IAP / StoreKit 2 & Ads Disposal (`bec4798`)

### Nguyên nhân gốc trên máy test
- Giao dịch trong ảnh lỗi mang `[Environment: Xcode]` (subscription local từ phiên chạy Debug bằng Xcode còn lưu trong `storekitd`).
- [project.pbxproj](../ios/AIPhotoCoach.xcodeproj/project.pbxproj) bị thêm nhầm `Shot Coach AI.storekit` vào `Copy Bundle Resources` (`04B0576B3021E9BA00F5F03E`).
- Khi cài đè bản `Release` qua `devicectl` (chạy ngoài phiên StoreKit Testing của Xcode), `Transaction.currentEntitlements` trả rỗng hoặc `.unverified` nên `isPremium` giữ `false` — kéo theo mọi tính năng bị khóa và `AdsManager` vẫn hiển thị ads.

### Các sửa đổi production đã áp dụng
- **[PurchaseModule.swift](../ios/AIPhotoCoach/PurchaseModule.swift) & [PurchaseModuleBridge.m](../ios/AIPhotoCoach/PurchaseModuleBridge.m):**
  - Chuyển sang `RCTEventEmitter` và phát sự kiện `ShotCoachPurchaseUpdated` (`purchased` / `renewed` / `revoked`).
  - Lắng nghe `Transaction.updates` và drain `Transaction.unfinished` cả lúc khởi tạo và trong `currentEntitlementPayloads()`.
  - Trong `purchase()`, khi StoreKit trả `.userCancelled` (ví dụ bấm `OK` trên dialog *"You're currently subscribed to this."*), kiểm tra lại `currentEntitlementPayloads()` và trả `status: "already_owned"` kèm `activeEntitlements` nếu có verified entitlement.
  - Ở nhánh `.success`, bổ sung transaction vừa verify vào `activeEntitlements` nếu `Transaction.currentEntitlements` bị trễ propagation ngay sau `transaction.finish()`.
  - Bỏ qua transaction `.isUpgraded` và `.unverified`, đồng thời ghi `NSLog` cho `.unverified` để chẩn đoán (không tự unlock transaction chưa verify).
- **[project.pbxproj](../ios/AIPhotoCoach.xcodeproj/project.pbxproj):**
  - Gỡ `Shot Coach AI.storekit` khỏi `Copy Bundle Resources` (giữ nguyên file reference và `AIPhotoCoach.xcscheme` để Debug từ Xcode vẫn dùng được file `.storekit`).
- **[PurchaseService.ts](../src/services/purchase/PurchaseService.ts):**
  - Mở rộng `PurchaseResult['status']` thêm `'renewed' | 'revoked'`.
  - Bật `NativeEventEmitter` cho cả iOS lẫn Android.
- **[UserManager.ts](../src/services/user/UserManager.ts):**
  - Xử lý `purchased`, `renewed`, `revoked` từ `subscribeToPurchaseUpdates` và thêm refresh có cooldown `30s` khi app quay lại foreground.
  - Thêm `applyEntitlements(entitlements, options)` để unlock ngay từ danh sách entitlement đã verify.
  - Giữ nguyên `isPremium` khi `PurchaseService.verify()` lỗi tạm thời (`ok: false`).
  - Thêm grace `15s` sau khi mua/apply (`PURCHASE_VERIFY_GRACE_MS`) để tránh `closePaywall()` → `refresh()` ghi đè ngược về `false` khi store propagation trễ.
- **[PaywallScreen.tsx](../src/features/paywall/PaywallScreen.tsx):**
  - Subscribe `UserManager` cho `accessState.isPremium`.
  - Gọi `UserManager.applyEntitlements(result.activeEntitlements)` trực tiếp ở các nhánh `purchased`, `already_owned`, và `restore`.
  - Ở nhánh `already_owned`, chỉ hiện `"ShotCoach PRO Unlocked ✓"` và đóng paywall khi `UserManager.getState().isPremium === true`; nếu chưa verify được thì hiện alert hướng dẫn Restore / kiểm tra tài khoản Store.
  - Ở chế độ `Store`, tự đóng paywall sau khi user bấm `Continue` trên alert thành công.
- **[AdsManager.ts](../src/services/ads/AdsManager.ts):**
  - Subscribe `UserManager`: ngay khi `isPremium === true`, hủy retry timer và giải phóng interstitial đã preload (nếu chưa đang hiển thị).

---

## Phần 5 — Fix sau review

- **`already_owned` chỉ khi đúng product:** Trong [PurchaseModule.swift](../ios/AIPhotoCoach/PurchaseModule.swift), nhánh `.userCancelled` chỉ trả `already_owned` khi entitlement có cùng `productId` với gói đang mua. User đang có weekly bấm yearly rồi hủy → trả `cancelled` như cũ (không còn đóng paywall / log sai funnel).
- **Giới hạn history theo từng flow:** `HISTORY_LIMIT = 60` áp dụng **mỗi flow type** qua `capHistory` trong [historyStorage.ts](../src/services/storage/historyStorage.ts), để ảnh Pose/Coach shot miễn phí không đẩy kết quả AI trả phí ra khỏi Saved Studio.
- **Dọn file ảnh:** Khi entry bị đẩy ra khỏi history hoặc bị user xóa, file trong `shotcoach-images/` được xóa (`deletePersistedImages` trong [persistentImage.ts](../src/services/image/persistentImage.ts)) trừ khi entry còn lại hoặc `currentResult` vẫn tham chiếu cùng tên file. File đã leak từ trước **không** được dọn.

---

## Danh sách file thay đổi

### Camera & Saved Studio
- [CameraScreen.tsx](../src/features/camera/CameraScreen.tsx)
- [RootStackNavigator.tsx](../src/core/navigation/RootStackNavigator.tsx)
- [AppNavigationProvider.tsx](../src/core/navigation/AppNavigationProvider.tsx)
- [MainTabsNavigator.tsx](../src/core/navigation/MainTabsNavigator.tsx)
- [HistoryScreen.tsx](../src/features/history/HistoryScreen.tsx)
- [ImageResultView.tsx](../src/features/result/ImageResultView.tsx)
- [SegmentedSwitch.tsx](../src/components/common/SegmentedSwitch.tsx)
- [analysis.ts](../src/models/analysis.ts)
- [analysisStore.ts](../src/core/store/analysisStore.ts)
- [historyStorage.ts](../src/services/storage/historyStorage.ts)
- [TrackingManager.ts](../src/services/tracking/TrackingManager.ts)

### IAP / StoreKit 2 / Ads
- [PurchaseModule.swift](../ios/AIPhotoCoach/PurchaseModule.swift)
- [PurchaseModuleBridge.m](../ios/AIPhotoCoach/PurchaseModuleBridge.m)
- [project.pbxproj](../ios/AIPhotoCoach.xcodeproj/project.pbxproj)
- [PurchaseService.ts](../src/services/purchase/PurchaseService.ts)
- [UserManager.ts](../src/services/user/UserManager.ts)
- [PaywallScreen.tsx](../src/features/paywall/PaywallScreen.tsx)
- [AdsManager.ts](../src/services/ads/AdsManager.ts)

### System Map
- [analysis-result.md](../map/objects/studio-flows/analysis-result.md)
- [analyze-and-coach.md](../map/processes/analyze-and-coach.md)
- [pose-guide-capture.md](../map/processes/pose-guide-capture.md)
- [purchase-service.md](../map/objects/monetization-growth/purchase-service.md)
- [user-access-state.md](../map/objects/monetization-growth/user-access-state.md)
- [paywall-and-entitlement.md](../map/processes/paywall-and-entitlement.md)

---

## Checklist QA trên máy thật (Hai phone)

### Pose Guide
- [ ] Lần đầu chụp: hiện prompt quyền Photo Library write-only; từ chối không crash / không kẹt lock shutter.
- [ ] Chụp thành công: có shutter flash, toast `Saved photo to Library ✓`, ảnh nằm trong Photos, không mở `PoseCapturePreviewScreen`.
- [ ] Mở **Saved → Poses**: thấy ảnh vừa chụp với tag đúng tên pose / `POSE GUIDE`, mở xem single-image bình thường, tắt/mở lại app ảnh vẫn còn.
- [ ] Empty state tab **Poses** bấm `Browse Pose Guides →` điều hướng đúng.
- [ ] `RatingPromptSheet` vẫn hiện thumbnail đúng sau delay `900ms`.

### AI Coach
- [ ] Khi chưa có Coach Ref: bấm chụp gọi API và hiện thẻ `COACH REF` góc trên phải; đồng thời lưu bản Before/After vào **Saved → AI Coach**.
- [ ] Khi đã có Coach Ref: bấm chụp lưu thẳng ảnh vào Photos (`Saved photo to Library ✓`), không mở `GeneratedResult`; đồng thời lưu `COACH SHOT` (single-image) vào **Saved → AI Coach**.
- [ ] Nút **Delete Ref (`Trash`)**: xóa cả thẻ góc trên phải lẫn Ghost Overlay; lần chụp kế tiếp quay lại gọi API tạo ref mới.
- [ ] Nút **Ghost Overlay (`GHOST`)**: phủ mờ toàn khung ngắm, thanh opacity kéo mượt, thu gọn (`CornersIn`) và xóa (`Trash`) hoạt động ổn, không che chạm nút chụp/controls.
- [ ] Layout 4 tab trên **Saved** (`AI Coach` / `Poses` / `Darkroom` / `Films`) hiển thị gọn trên màn hình hẹp.

### IAP / Unlock / Ads
- [ ] Trên bản Release (sau khi đã xóa app cũ để sạch cache `[Environment: Xcode]`): mua bằng Sandbox Apple ID mở khóa ngay (`PRO OPTICS`, hết popup `Unlock unlimited AI studio`).
- [ ] Bấm mua lại gói đang active (`"You're currently subscribed to this."`): sau khi bấm `OK`, app nhận `already_owned` và vẫn mở khóa đúng (hoặc cảnh báo chưa verify nếu entitlement không hợp lệ).
- [ ] Restore Purchases hoạt động đúng và cập nhật ngay `isPremium`.
- [ ] Background → Foreground (sau `30s`) tự sync lại entitlement.
- [ ] Khi `isPremium === true`, không còn interstitial ads xuất hiện ở mọi placement.

---

## Trạng thái kiểm tra & Lưu ý còn tồn đọng

- `npm run typecheck`: **0 lỗi** ở toàn bộ các file đã sửa (11 lỗi sẵn có không liên quan trong [photoRecipePromptBuilder.ts](../src/services/photo-recipes/photoRecipePromptBuilder.ts)).
- Build iOS **Release** (`npm run bundle:ios` + `xcodebuild ... SKIP_BUNDLING=1`): `** BUILD SUCCEEDED **`, đã xác nhận **không còn** `Shot Coach AI.storekit` trong `AIPhotoCoach.app`, đã cài và launch trên **Hai phone**.
- `map/_tools/links.py`: **0 broken links**.
- **Chưa push** branch `feat/film-ev-vignette` lên remote.
- **Unstaged có chủ đích (không thuộc phiên này):** `src/features/pose-collection/generated/poseCollectionsData.ts` và 9 file `.webp` generated trong `ios/AIPhotoCoach/assets/assets/photo-recipes/`.
