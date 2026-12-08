# Change-Impact Index

Open only the cards listed for your change. Do not copy waterfalls here; if a card disagrees with source, fix the card.

## If you are changing X, open these cards

| Change target | Open these cards first |
|---|---|
| Add or modify an AI editing tool (`PhotoAiToolId`) | [photo-ai-tool](../objects/studio-flows/photo-ai-tool.md), [direct-edit-and-recipe](../processes/direct-edit-and-recipe.md), [api-client](../objects/backend-platform/api-client.md) |
| Add or modify a Film recipe (`PhotoRecipe` / V1 vs V2) | [photo-recipe](../objects/studio-flows/photo-recipe.md), [direct-edit-and-recipe](../processes/direct-edit-and-recipe.md), [user-access-state](../objects/monetization-growth/user-access-state.md) |
| Change `CoachPreferences`, `CoachMode`, or AI Coach prompts | [coach-preferences](../objects/studio-flows/coach-preferences.md), [shotcoach-backend-service](../objects/backend-platform/shotcoach-backend-service.md), [analyze-and-coach](../processes/analyze-and-coach.md) |
| Change `AnalysisResult` or Saved history persistence | [analysis-result](../objects/studio-flows/analysis-result.md), [analysis-store](../objects/studio-flows/analysis-store.md) |
| Change backend `/api/v1/*` DTOs, timeouts, or auth retry | [api-client](../objects/backend-platform/api-client.md), [shotcoach-backend-service](../objects/backend-platform/shotcoach-backend-service.md), [firebase-session](../objects/backend-platform/firebase-session.md) |
| Change subscription SKUs, free limits, or paywall gates | [user-access-state](../objects/monetization-growth/user-access-state.md), [purchase-service](../objects/monetization-growth/purchase-service.md), [paywall-and-entitlement](../processes/paywall-and-entitlement.md) |
| Add or update poses / collections / WebP assets | [pose-and-collection](../objects/pose-library/pose-and-collection.md), [pose-asset-pipeline](../objects/pose-library/pose-asset-pipeline.md), [pose-catalog-generation](../processes/pose-catalog-generation.md) |
| Add/rename routes, camera modes, or launch gates | [root-navigation](../objects/navigation-shell/root-navigation.md), [app-gate-shell](../objects/navigation-shell/app-gate-shell.md), [bootstrap-and-gate](../processes/bootstrap-and-gate.md) |
| Change V3 palettes, native icons, or Expo/native plugins | [studio-theme](../objects/navigation-shell/studio-theme.md), [native-build-config](../objects/backend-platform/native-build-config.md) |
| Change GA4 events, interstitial ads, or rating prompt rules | [tracking-manager](../objects/monetization-growth/tracking-manager.md), [ads-manager](../objects/monetization-growth/ads-manager.md), [rating-manager](../objects/monetization-growth/rating-manager.md) |

## Outside consumers (pointing into or coupled with this repo)

| External consumer | Touchpoint in `shotcoachai` | Notes |
|---|---|---|
| Vercel Backend (`shotcoachai-backend.vercel.app`) | `src/services/api/ApiClient.ts`, `shotCoachBackendService.ts`, `FirebaseSession` | Expects 5 `/api/v1/*` JSON schemas + Firebase ID token + `X-Firebase-AppCheck` header |
| Sibling asset folder (`../pose/collections`) | `scripts/convert-pose-assets-to-webp.mjs`, `scripts/generate-pose-catalog.mjs` | Local sibling source directory read when regenerating pose WebPs & TS catalog |
| App Store Connect / Google Play Console | `PurchaseService.ts` SKUs (`co.q7labs.shotcoachai.{weekly1,monthlytrial1,lifetime1}`), `app.json` bundle/package | Must stay aligned with native `PurchaseModule` and store listings |
| Firebase / GA4 Admin | `src/services/tracking/README.md`, `TrackingManager.ts`, `GoogleService-Info.plist`, `google-services.json` | Custom dimensions (`app_theme`, `subscription_status`, etc.), App Check, Crashlytics |
| Google AdMob | `app.json` App IDs, `src/services/ads/AdsManager.ts` interstitial unit IDs | Production unit IDs and `skAdNetworkItems` |

*(No external CI scripts or separate repos with hardcoded paths into this tree were reported at map creation.)*
