# ShotCoach AI

Expo 54 / React Native 0.81 mobile app (`co.q7labs.shotcoachai`) for AI photo coaching, film recipes, direct AI editing tools, and live pose-overlay capture.

## Where to go

| Need | Go to | Notes |
|---|---|---|
| Architecture, nouns, flows, impact | [System Map](map/AGENTS.md) | Read before editing across `src/`, `ios/`, or `android/` |
| Pre-edit blast radius | [Change-Impact Index](map/effects/CONTEXT.md) | Which cards to open before changing a model or service |
| GA4 analytics & ad/rating specs | [GA4 Tracking Reference](src/services/tracking/README.md) | Event parameters, funnels, and interstitial grace rules |
| Cloudflare R2 asset hosting & upload | [Cloudflare R2 Guide](docs/CLOUDFLARE_R2.md) | Bucket config, public URL, and upload CLI |
| Creating & integrating new pose collections | [Pose Collection Pipeline](docs/POSE_COLLECTION_PIPELINE.md) | Asset generation, outline conversion, R2 upload, metadata & UI integration |
| Landing page & Firebase Hosting | [Landing Hosting Config](landing/firebase.json) | Live at `https://shotcoachai.web.app` (landing, legal HTML, `app-ads.txt`) |

## Commands

| Task | Command |
|---|---|
| TypeScript check | `npm run typecheck` |
| Regenerate pose TS catalog | `npm run generate:poses` |
| Publish OTA pose catalog to R2 | `npm run publish:poses` |
| Convert pose images to WebP | `npm run convert:poses:webp` |
| Upload assets to Cloudflare R2 | `npm run upload:r2 -- <path> --prefix <prefix>` |
| Smoke-test R2 upload/public read | `npm run upload:r2 -- --test` |
| Verify all ICM links | `python3 -I map/_tools/links.py . --skip node_modules --skip graphify-out --skip ios --skip android --skip demos --skip screenshots` |
| Rebuild a map `_index.md` | `python3 -I map/_tools/index.py <folder-under-map>` |
| Deploy landing page to Firebase Hosting | `cd landing && npm run build && npx -y firebase-tools@latest deploy --only hosting` |

## Creative & Video Projects (HyperFrames / Flow)

- Always create new HyperFrames, Flow, and video/creative projects inside `creative-assets/` (e.g., `creative-assets/<project-name>/`), never at the repository root.

## Photo Review & Retouch Skill Rule (Codex + Antigravity)

Whenever the user asks to **review, critique, evaluate, rate, compare, improve, retouch, edit, or judge a photo/image**, automatically activate all three project skills below before responding or generating an `after` image:

- `$photographers-eye` — photographic diagnosis, crop/recomposition, lighting, color, masks, and edit direction.
- `$photo-critique-panel` — evidence-based multi-perspective photo critique and comparison.
- `$iterative-photo-retouch-critic` — Original/V1/V2/Final version tracking, self-review, rollback, and natural-retouch guardrails.

Required order:

1. Inspect the actual image or local file; do not infer image content from its filename alone.
2. Use `photographers-eye` for the visual diagnosis and proposed edit direction.
3. Use `photo-critique-panel` to critique the before/after or compare candidate images when an image is available.
4. Use `iterative-photo-retouch-critic` to record versions and decide `continue`, `rollback`, or `final`.
5. Only generate or edit an `after` image when the user asks to apply the proposed direction; otherwise return diagnosis and options first.

Do not skip any of the three because the request uses a synonym such as “xem ảnh”, “ảnh này ổn không”, “review frame”, “đánh giá before/after”, “chọn bản đẹp hơn”, “làm ảnh after”, “chỉnh ảnh”, or “ảnh này có bị AI quá không”. For a video frame or social-media cover, treat the extracted frame as a photo and apply the same rule.

These skills are installed in both user skill locations: `~/.codex/skills/` for Codex and `~/.agents/skills/` for Antigravity. New Codex/Antigravity turns should discover them by name; explicitly mention the three skill names in the working note when they are activated.

## Release Reminders (Next App Store & Google Play Version)

Whenever preparing, building, or submitting an iOS or Android release for `co.q7labs.shotcoachai` (App Store ID `6773058480`), proactively remind the user of these pending store & migration items (previously locked on `doccocsb88.github.io` while v1.5 was in review / distribution):

1. **Migrate Store, Legal & AdMob `app-ads.txt` URLs to `https://shotcoachai.web.app`:**
   - **App Store Connect:** Set **Marketing URL** and **Support URL** to `https://shotcoachai.web.app`, **Privacy Policy URL** to `https://shotcoachai.web.app/privacy-policy.html`, and **Terms of Use** to `https://shotcoachai.web.app/terms-of-use.html` so Google AdMob crawls `https://shotcoachai.web.app/app-ads.txt` and verifies iOS ad serving (`ca-app-pub-9552312736312538~6795108639`).
   - **Google Play Console:** Update **Store Listing Website** to `https://shotcoachai.web.app` and **Privacy Policy** to `https://shotcoachai.web.app/privacy-policy-android.html` (AdMob `ca-app-pub-9552312736312538~6015617694`).
   - **In-app legal links:** `LEGAL_URLS` in [src/constants/legal.ts](src/constants/legal.ts) already points to `https://shotcoachai.web.app` (with offline fallback to bundled `assets/legal/*.html` in [AppWebView.tsx](src/components/common/AppWebView.tsx)); re-sync `assets/legal/*.html` to `landing/public/` whenever legal docs change.
2. **App Privacy disclosures:** Review App Store Connect **App Privacy** so it matches [ios/AIPhotoCoach/PrivacyInfo.xcprivacy](ios/AIPhotoCoach/PrivacyInfo.xcprivacy) (AdMob + ATT `IDFA`, Firebase Analytics & Crashlytics, StoreKit) and [assets/legal/privacy-policy.html](assets/legal/privacy-policy.html).
3. **Version & build sync:** Keep `app.json` (`expo.version`, `expo.ios.buildNumber`) in sync with `ios/AIPhotoCoach/Info.plist` (`CFBundleShortVersionString`, `CFBundleVersion`).
