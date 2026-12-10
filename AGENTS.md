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

## iOS Release Reminders (Next App Store Version)

Whenever preparing, building, or submitting an iOS release for `co.q7labs.shotcoachai` (App Store ID `6773058480`), proactively remind the user of these pending App Store Connect items (previously locked while v1.5 was in review / distribution):

1. **Marketing URL for AdMob `app-ads.txt`:** Set **Marketing URL** to `https://doccocsb88.github.io` in App Store Connect (`co.q7labs.shotcoachai`) so Google AdMob can crawl `https://doccocsb88.github.io/app-ads.txt` and verify/approve iOS ad serving (`ca-app-pub-9552312736312538~6795108639`).
2. **App Privacy disclosures:** Review App Store Connect **App Privacy** so it matches [ios/AIPhotoCoach/PrivacyInfo.xcprivacy](ios/AIPhotoCoach/PrivacyInfo.xcprivacy) (AdMob + ATT `IDFA`, Firebase Analytics & Crashlytics, StoreKit) and [assets/legal/privacy-policy.html](assets/legal/privacy-policy.html).
3. **Version & build sync:** Keep `app.json` (`expo.version`, `expo.ios.buildNumber`) in sync with `ios/AIPhotoCoach/Info.plist` (`CFBundleShortVersionString`, `CFBundleVersion`).
