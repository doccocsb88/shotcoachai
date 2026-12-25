# ShotCoach AI — Pose Collection Generation & Integration Playbook

End-to-end guide for creating, converting, hosting, and integrating new Pose Collections (such as `coffee_*`, `travel_*`, `street_*`, or seasonal packs) into **ShotCoach AI**. Designed so both human engineers and coding agents can ship new collections consistently without bloating the app binary.

---

## 1. Architecture Overview: Bundled vs. Cloudflare R2

ShotCoach AI supports two ways to serve pose photos (`beauty__*.webp`) and transparent silhouette outlines (`outline__*.webp`):

| Collection Type | Examples | Storage & Delivery | Catalog Scripts |
|---|---|---|---|
| **Legacy Bundled** | `girl_01`–`girl_20`, `couple_01`–`couple_03` | Static `require(...)` entries in [poseAssetMap.ts](../src/features/pose-collection/generated/poseAssetMap.ts) | [generate-pose-catalog.mjs](../scripts/generate-pose-catalog.mjs) |
| **Remote Cloudflare R2 (Standard for all new packs)** | `travel_paris`, `coffee_minimal`, `dinner_date`, `men_street`, `seasonal_christmas`, etc. | HTTPS URLs + OTA `pose-collection/catalog.json` (`https://pub-5faada1994af4a61a353a0bb759ae470.r2.dev/pose-collection/catalog.json`) | [publish-pose-catalog.mjs](../scripts/publish-pose-catalog.mjs) & [merge-travel-poses.mjs](../scripts/merge-travel-poses.mjs) |

### Why R2 works seamlessly at runtime
In [poseCollectionCatalog.ts](../src/features/pose-collection/poseCollectionCatalog.ts), `resolveAsset(assetKey)` checks `poseAssetMap[assetKey] ?? { uri: assetKey }`:
- Bundled keys (`assets/pose-collection/collections/girl_01/...`) hit `poseAssetMap`.
- Remote keys (`https://pub-5faada1994af4a61a353a0bb759ae470.r2.dev/...`) fall back cleanly to `{ uri: assetKey }`, which works in `<Image>`, `CollectionCard`, `PoseCard`, `OverlayGuide`, and `CameraScreen` (`PoseOverlay`) without changing UI code.

> **Mandatory Rule:** **All new collections MUST be served from Cloudflare R2.** Do **NOT** add `require(...)` entries to `poseAssetMap.ts` or copy `travel_*` / `coffee_*` WebPs into `assets/pose-collection/collections/` or `ios/AIPhotoCoach/assets/`. Stage new R2 assets **outside the git repo** under `../shotcoachai-r2-assets/pose-collection/collections/<collection_id>/` (override via `POSE_R2_ASSETS_DIR`). After `npm run publish:poses` uploads and verifies HTTP 200 on R2, the script **automatically deletes the local staging folder and temporary `catalog.json`** (merging incrementally with the live R2 `catalog.json` so existing collections stay intact). Only legacy bundled packs (`girl_*`, `couple_*`) remain in `assets/pose-collection/collections/`.

### End-to-End Flow

```text
1. Plan collection & poses (6+ varied poses per pack)
2. Generate 1024x1024 Reference Photos + pixel-aligned Black-on-White Line-Art
3. Convert via scripts/convert_lineart_to_outline.py -> WebP photos + RGBA outlines in ../shotcoachai-r2-assets/pose-collection/collections/<id>/
4. Author _collection.json & collection_metadata.json
5. Upload ../shotcoachai-r2-assets/pose-collection/collections/<id> to Cloudflare R2
6. Publish OTA manifest via `npm run publish:poses` (updates `pose-collection/catalog.json` on R2 so existing app installs update automatically without a rebuild)
7. (Optional for next store build) Refresh build-time fallback snapshot in `src/features/pose-collection/generated/poseCollectionsData.ts` via `node scripts/merge-travel-poses.mjs`
8. Verify URLs, TypeScript & AI Pose Match
```

---

## 2. Prerequisites & Environment Check

Before starting, verify these tools exist on the machine:

1. **`cwebp`** (`brew install webp`) — used by [convert_lineart_to_outline.py](../scripts/convert_lineart_to_outline.py) and [generate-pose-catalog.mjs](../scripts/generate-pose-catalog.mjs).
2. **Python 3** with `opencv-python` (`cv2`), `numpy`, and `Pillow` (`PIL`).
3. **Node.js** (for running `merge-travel-poses.mjs`, `upload-r2-assets.mjs`, and `npm run typecheck`).
4. **Cloudflare R2 credentials** configured in local gitignored `.env` (`R2_ACCOUNT_ID`, `R2_BUCKET`, `R2_ENDPOINT`, `R2_PUBLIC_URL`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`). See [Cloudflare R2 Guide](CLOUDFLARE_R2.md) for bucket details.

Run a quick smoke check without exposing secrets:

```bash
cwebp -version | head -n 1
python3 -c "import cv2, numpy, PIL; print('python deps ok')"
npm run upload:r2 -- --test
```

> **Security:** Never print, log, or commit `R2_ACCESS_KEY_ID` or `R2_SECRET_ACCESS_KEY`, and never prefix R2 credentials with `EXPO_PUBLIC_`.

---

## 3. Directory Layout & Naming Conventions

Every new R2 collection lives outside the repo in `../shotcoachai-r2-assets/pose-collection/collections/<collection_id>/` (override via `POSE_R2_ASSETS_DIR`):

```text
../shotcoachai-r2-assets/pose-collection/
├── catalog.json
└── collections/
    └── coffee_minimal/
        ├── _collection.json
        ├── collection_metadata.json
        ├── cleaned_photos/
        │   ├── beauty__coffee_minimal_01.webp
        │   ├── beauty__coffee_minimal_02.webp
        │   └── ...
        └── outlines/
            ├── outline__coffee_minimal_01.webp
            ├── outline__coffee_minimal_02.webp
            └── ...
```

### Naming Rules
- **`<collection_id>`**: lowercase `snake_case` grouped by domain prefix:
  - Travel packs: `travel_paris`, `travel_kyoto`, `travel_seoul`, ...
  - Café packs (example): `coffee_minimal`, `coffee_parisian`, `coffee_rooftop`, `coffee_artisan`
- **`<poseId>`**: short unique lowercase slug used consistently across `collection_metadata.json`, `beauty__<poseId>.webp`, and `outline__<poseId>.webp`:
  - Good: `coffee_minimal_01` (or `paris_01` inside `travel_paris`).
  - Inside `poseCollectionsData.ts`, the runtime ID becomes `<collection_id>__<poseId>` (e.g., `coffee_minimal__coffee_minimal_01`).
- **Assets**:
  - Browsing photo: `cleaned_photos/beauty__<poseId>.webp`
  - Transparent silhouette guide: `outlines/outline__<poseId>.webp`
  - Exact `beauty__` + `outline__` prefixes are required by both [merge-travel-poses.mjs](../scripts/merge-travel-poses.mjs) and [generate-pose-catalog.mjs](../scripts/generate-pose-catalog.mjs).

---

## 4. Step 1 — Generating Reference Photos & Aligned Line-Art

Target **6–10 poses per collection** (`1024×1024` / `1:1` square) covering a practical mix of framings (`full_body`, `three_quarter`, `half_body`, `close_up`), postures (`sitting`, `standing`, `leaning`), and subjects (solo + 1–2 couple poses where natural for the setting).

### A. Reference Photo Generation Prompt Template
Generate with `flow_generate`, `image-generator`, or GPT Image (`1:1` square):

```text
Candid editorial lifestyle photograph in [LOCATION / SETTING, e.g., a sunlit minimalist specialty coffee shop with warm wood counter and concrete walls], 1:1 square framing.
Subject: [1 stylish young adult / a couple in coordinated casual chic outfits], [POSTURE & ACTION, e.g., seated sideways on a wooden café chair, one elbow resting lightly on the round table near a ceramic latte cup, turning head three-quarters toward camera with relaxed expression].
Composition: [full body / three-quarter / medium shot] framed clearly with headroom and legible posture silhouette, [eye-level / slightly low-angle] perspective, [natural window daylight / warm golden afternoon light], crisp focus, natural skin texture, no text, no watermarks, photorealistic editorial photography.
```

### B. Pixel-Aligned Person-Only Line-Art Extraction Prompt Template
Use an **image-to-image edit** (`flow_edit` / GPT Image edit) taking the generated **Reference Photo** as input so the outline aligns pixel-for-pixel with the photo in `CollectionCard` and live `PoseOverlay`:

```text
Trace ONLY the human subject(s) from the reference photo into a clean minimal vector-style outline drawing on a solid pure white (#FFFFFF) background.
Requirements:
- Exact spatial alignment, proportions, pose, limb positions, and 1:1 crop as the input photo.
- Draw ONLY crisp continuous medium-weight pure black (#000000) contour ink lines outlining the person's silhouette, head, shoulders, arms, hands, torso, legs, and key clothing folds/contours. Keep facial features minimal or blank so users can align their own face cleanly.
- Completely REMOVE all background architecture, café tables, chairs, cups, bags, shadows, gray shading, halftone dots, stippling, and text. Pure #000000 ink lines on flat #FFFFFF background only.
```

> **Alignment Check:** Before proceeding, confirm the subject's shoulders, hands, and feet in the line-art sit at the exact same pixel coordinates as the reference photo. Misaligned outlines make the `CollectionCard` overlay and live camera `PoseOverlay` look broken.

---

## 5. Step 2 — Converting Photos & Line-Art to WebP Assets

Use [scripts/convert_lineart_to_outline.py](../scripts/convert_lineart_to_outline.py) to convert raw photos and black-on-white line-art into ShotCoach's exact WebP specification:
- **Photo (`beauty__*.webp`)**: Resized with `LANCZOS` to `1024×1024` RGB, encoded with `cwebp -q 85 -m 6`.
- **Outline (`outline__*.webp`)**: Resized to `1024×1024` grayscale, thresholded at `< 210`, tiny noise specks (`area < 12` px) stripped via OpenCV `connectedComponentsWithStats`, wrapped with a `1px` dark rim `(45, 45, 45, 220)` (keeps white guides readable over bright skies/walls in Camera), filled with anti-aliased white interior stroke, and encoded losslessly via `cwebp -lossless -exact -m 6`.

### Option A: Convert a Single Pose (Works for any collection prefix)

```bash
python3 scripts/convert_lineart_to_outline.py \
  --photo /path/to/raw_photo_01.png \
  --lineart /path/to/raw_lineart_01.png \
  --out-photo ../shotcoachai-r2-assets/pose-collection/collections/coffee_minimal/cleaned_photos/beauty__coffee_minimal_01.webp \
  --out-outline ../shotcoachai-r2-assets/pose-collection/collections/coffee_minimal/outlines/outline__coffee_minimal_01.webp
```

### Option B: Batch-Convert an Entire Folder

A generic shell loop works immediately for any `<collection_id>` (`coffee_minimal`, `street_neon`, etc.):

```bash
COL_ID="coffee_minimal"
i=1
for photo in /path/to/${COL_ID}_photos/*; do
  lineart="/path/to/${COL_ID}_linearts/$(basename "$photo")"
  pose_id=$(printf "%s_%02d" "$COL_ID" "$i")
  python3 scripts/convert_lineart_to_outline.py \
    --photo "$photo" \
    --lineart "$lineart" \
    --out-photo "../shotcoachai-r2-assets/pose-collection/collections/${COL_ID}/cleaned_photos/beauty__${pose_id}.webp" \
    --out-outline "../shotcoachai-r2-assets/pose-collection/collections/${COL_ID}/outlines/outline__${pose_id}.webp"
  i=$((i + 1))
done
```

> **Note on [scripts/batch_convert_city.py](../scripts/batch_convert_city.py):** Writes directly to `../shotcoachai-r2-assets/pose-collection/collections/` (or `$POSE_R2_ASSETS_DIR/collections`, override with `--out-root`) and supports `--prefix` (default `"travel"`) and `--count` (default `6`).

### Outline Quality Check (`opaque_px`)
Inspect the `opaque_px=...` output printed by `convert_lineart_to_outline.py`:
- **Healthy range:** `12,000` – `80,000` pixels on `1024×1024`.
- **`< 5,000` px:** Line-art strokes are too faint (`>= 210` gray) or fragmented — re-generate line-art with bolder `#000000` ink lines.
- **`> 150,000` px:** Solid fills or background objects (tables, walls, shadows) leaked into the mask — clean up the line-art so only pure white background + person contours remain.

---

## 6. Step 3 — Authoring `_collection.json` & `collection_metadata.json`

### A. `_collection.json`
Placed at `assets/pose-collection/collections/<collection_id>/_collection.json`. Controls how the collection appears in [PoseCollectionScreen.tsx](../src/features/pose-collection/PoseCollectionScreen.tsx):

```json
{
  "id": "coffee_minimal",
  "title": "Minimalist Café",
  "kind": "coffee",
  "sceneLabel": "Café",
  "sortOrder": -160
}
```

| Field | Type | Notes |
|---|---|---|
| `id` | `string` | Must match folder name `<collection_id>` (`coffee_minimal`). |
| `title` | `string` | Card title (`"Minimalist Café"`, `"Paris · Eiffel"`). |
| `kind` | `PoseCollectionKind` | Currently `'travel' \| 'girl' \| 'couple' \| 'other'`. Reuse `'other'` or `'travel'` if no new top-level filter pill is wanted; otherwise see [Step 6](#9-step-6--wiring-app-ui-types--ai-pose-match) to add `'coffee'`. |
| `sceneLabel` | `string` | Used to build card subtitle (`"6 poses · Café"`) AND the secondary **Scene Filter** pills (`getCollectionSceneLabel`). Keep short (`"Café"`, `"Paris"`, `"Beach"`). |
| `sortOrder` | `number` | Lower sorts first. Existing ranges: `travel_*` uses `-80..-10`; legacy `couple_01..03` / `girl_01..20` use `0..220`. Use `-160..-90` to show new packs near the top, or `230+` to place after legacy packs. |

### B. `collection_metadata.json`
Placed at `assets/pose-collection/collections/<collection_id>/collection_metadata.json`. Keys MUST exactly match `<poseId>` in `beauty__<poseId>.webp` and `outline__<poseId>.webp`.

Example (`coffee_minimal` with 1 indoor solo pose + 1 outdoor café couple pose):

```json
{
  "coffee_minimal_01": {
    "people": {
      "count": 1,
      "presentation": ["feminine"]
    },
    "scene": {
      "category": "cafe",
      "landmark": "Minimalist Specialty Coffee Bar",
      "environment": "indoor",
      "timeOfDay": "daylight"
    },
    "pose": {
      "primary": "sitting",
      "secondary": ["resting_chin", "table_lean"],
      "bodyDirection": "three_quarter",
      "headDirection": "camera",
      "gazeDirection": "camera"
    },
    "framing": {
      "shotType": "half_body",
      "cameraAngle": "eye_level"
    },
    "mood": ["minimal", "candid"],
    "difficulty": "easy",
    "searchTags": [
      "coffee",
      "cafe",
      "coffee_shop",
      "indoor",
      "table",
      "latte",
      "minimal",
      "sitting"
    ],
    "semanticText": "Sit slightly angled beside the sunlit café window with one elbow resting lightly near your coffee cup and chin propped gently on your fingers."
  },
  "coffee_minimal_02": {
    "people": {
      "count": 2,
      "presentation": ["masculine", "feminine"]
    },
    "scene": {
      "category": "cafe",
      "landmark": "Sidewalk Espresso Table",
      "environment": "outdoor",
      "timeOfDay": "golden_hour"
    },
    "pose": {
      "primary": "sitting",
      "secondary": ["leaning_in", "coffee_toast"],
      "bodyDirection": "side",
      "headDirection": "partner",
      "gazeDirection": "partner"
    },
    "framing": {
      "shotType": "three_quarter",
      "cameraAngle": "eye_level"
    },
    "mood": ["romantic", "warm", "casual"],
    "difficulty": "easy",
    "searchTags": [
      "coffee",
      "cafe",
      "couple",
      "outdoor",
      "table",
      "patio",
      "drink",
      "conversation"
    ],
    "semanticText": "Sit across the small café table leaning slightly forward as you lift your cups for a quiet toast, sharing relaxed eye contact and natural smiles."
  }
}
```

### C. Canonical Enum Mapping Reference
Values in `collection_metadata.json` are normalized into `Pose` fields (`src/models/pose.ts`) by `merge-travel-poses.mjs` / `generate-pose-catalog.mjs`, and consumed by AI Pose Match (`poseReferenceMatcher.ts`):

| Raw Metadata Field | Recommended Raw Values | Mapped `Pose` Field / Value | Notes for AI Pose Match |
|---|---|---|---|
| `people.count` | `1`, `2`, `3` or more | `subjectCount`: `1` \| `2` \| `3` \| `'group'` (4+) | Directly matched against Solo (`1`) / Couple (`2`) detection & filter. Scenes with 3+ people give groups a score bonus and keep couples as alternatives. |
| `people.presentation` | `["feminine"]`, `["masculine"]`, `["masculine", "feminine"]` | `subjectTypes`: `['feminine']`, `['masculine']`, `['any']` | Both masculine & feminine maps to `['any']`. |
| `scene.category` | `cafe`, `coffee`, `street`, `beach`, `park`, `nature`, `store`, `shop`, `bookstore`, `urban`, `bridge` | `primaryLocation`: `'cafe' \| 'street' \| 'beach' \| 'nature' \| 'stores'` (also preserved in `sceneCategory`) | **Important:** Use `"cafe"` (or `"coffee_shop"`) for café packs! `poseReferenceMatcher.ts` scores `primaryLocation === 'cafe'` and `sceneCategory` strongly for indoor coffee photos. |
| `scene.environment` | `"indoor"` \| `"outdoor"` | Stored in `rawMetadata.scene.environment` | **Critical:** `poseReferenceMatcher.ts` enforces strict indoor vs outdoor alignment. Always tag interior shots `"indoor"` and patio/street shots `"outdoor"`. |
| `scene.timeOfDay` | `"daylight"`, `"golden_hour"`, `"night"`, `"overcast"` | Stored in `rawMetadata.scene.timeOfDay` | Used in tag & lighting matching. |
| `pose.primary` | `standing`, `sitting`, `walking`, `leaning`, `lying`, `crouching`, `squatting` | `bodyPosition`: `'standing' \| 'sitting' \| 'walking' \| 'leaning' \| 'lying' \| 'action'` | Also drives quick-filter pills (`sitting`, `standing`). |
| `framing.shotType` | `close_up`, `medium_shot`, `half_body`, `three_quarter`, `full_body` | `framing`: `'close_up' \| 'half_body' \| 'three_quarter' \| 'full_body'` | `medium_shot` maps to `half_body`. |
| `framing.cameraAngle` | `eye_level`, `low_angle`, `slightly_low_angle`, `high_angle`, `side_angle`, `over_shoulder` | `cameraAngle`: `'eye_level' \| 'low_angle' \| 'high_angle' \| 'side_angle' \| 'over_shoulder'` | Drives on-device Camera Angle Coach target pitch! |
| `mood` | `casual`, `candid`, `elegant`, `playful`, `romantic`, `editorial`, `minimal`, `warm`, `cheerful`, `relaxed` | `styles` (`PoseStyle[]`) + raw `mood` array | Filtered by UI styles and AI Pose Match style scoring. |
| `difficulty` | `"easy"`, `"medium"`, `"hard"` | `difficulty` | `"easy"` feeds the Easy quick-filter pill. |
| `searchTags` | Lowercase `snake_case` nouns & actions | `searchTerms` | Include `"indoor"`/`"outdoor"`, setting props (`"table"`, `"drink"`, `"cup"`, `"window"`, `"chair"`), and location tags for AI Pose Match overlap. |
| `semanticText` | 1–2 concise actionable sentences | `subtitle` & `howToPose` | Shown in Pose Detail & Camera HUD instructions. |

---

## 7. Step 4 — Uploading Assets to Cloudflare R2

Upload **only** the new collection folder to keep uploads fast and avoid re-walking unchanged collections:

```bash
# 1. Dry-run preview (verify destination keys & public URLs)
npm run upload:r2 -- ../shotcoachai-r2-assets/pose-collection/collections/coffee_minimal \
  --prefix pose-collection/collections/coffee_minimal \
  --dry-run

# 2. Upload to Cloudflare R2 (unchanged files with matching MD5 ETag are skipped automatically)
npm run upload:r2 -- ../shotcoachai-r2-assets/pose-collection/collections/coffee_minimal \
  --prefix pose-collection/collections/coffee_minimal
```

Verify public CDN read access via `curl`:

```bash
curl -sI "https://pub-5faada1994af4a61a353a0bb759ae470.r2.dev/pose-collection/collections/coffee_minimal/cleaned_photos/beauty__coffee_minimal_01.webp" | head -n 5
curl -sI "https://pub-5faada1994af4a61a353a0bb759ae470.r2.dev/pose-collection/collections/coffee_minimal/outlines/outline__coffee_minimal_01.webp" | head -n 5
```

Both responses must return `HTTP/2 200` and `content-type: image/webp`.

---

## 8. Step 5 — Publishing OTA Catalog (`pose-collection/catalog.json`) & Optional Build Snapshot

### A. Publish OTA Update to Live App Installs (No Rebuild Required)

Installed apps automatically hydrate cached remote poses from `AsyncStorage` and refresh `https://pub-5faada1994af4a61a353a0bb759ae470.r2.dev/pose-collection/catalog.json` (handled by [remotePoseCatalog.ts](../src/features/pose-collection/remotePoseCatalog.ts) + [poseCollectionCatalog.ts](../src/features/pose-collection/poseCollectionCatalog.ts)) with `Cache-Control: public, max-age=60, must-revalidate` and ETag conditional requests. Pull-to-refresh on `PoseCollectionScreen` forces an immediate cache-busted refresh.

Run [scripts/publish-pose-catalog.mjs](../scripts/publish-pose-catalog.mjs) to upload new collection assets, merge with the live R2 `catalog.json`, verify HTTP 200 on R2, and automatically delete the local staging assets:

```bash
# Upload new collection assets, merge & publish catalog.json, verify R2, then delete local staging assets
npm run publish:poses -- --collection <collection_id>

# Or publish all staged collections in ../shotcoachai-r2-assets/pose-collection/collections/ and clean up local copies
npm run publish:poses -- --all-assets

# Keep local staging files after publish, preview with --dry-run, or unpublish an old pack:
npm run publish:poses -- --collection <collection_id> --keep-local
npm run publish:poses -- --dry-run
npm run publish:poses -- --remove <old_collection_id>
```

> **Dynamic Categories (`kind` & `kindLabel`):** `PoseCollectionScreen` and `PoseCatalogFiltersSheet` derive category filter pills and badge labels dynamically from active collections + `catalog.json`'s `kindLabels`. You can even ship a brand-new `kind` in `_collection.json` (plus optional `"kindLabel": "..."`) and already-installed builds will display it automatically.

### B. Refresh Bundled Fallback Snapshot (Optional, for Next App Release)

Check how [scripts/merge-travel-poses.mjs](../scripts/merge-travel-poses.mjs) works (powered by shared [scripts/lib/pose-catalog-builder.mjs](../scripts/lib/pose-catalog-builder.mjs)):

- It fetches the live R2 `pose-collection/catalog.json` (so it works even when local staging folders have already been deleted after publish!) and merges any local staging folders under `../shotcoachai-r2-assets/pose-collection/collections/`, preserves legacy bundled `girl_*` / `couple_*` entries in `poseAssetMap.ts`, and updates `poseCollectionsData.ts` so new app builds ship with an up-to-date offline fallback snapshot:

```bash
node scripts/merge-travel-poses.mjs
```

Confirm the summary prints all R2 collections and that [poseAssetMap.ts](../src/features/pose-collection/generated/poseAssetMap.ts) did **NOT** gain local `require(...)` lines for any R2 collection.

> **Important Ordering Rule:** If anyone ever runs `npm run generate:poses` (`scripts/generate-pose-catalog.mjs`), it regenerates `poseCollectionsData.ts` purely from `../pose/collections` and wipes R2 collections from the TS file. Always re-run `node scripts/merge-travel-poses.mjs` immediately after `npm run generate:poses`.

---

## 9. Step 6 — Wiring App UI, Types & AI Pose Match

### Case 1: Adding a New R2 Collection (Any Existing or New `kind`)
Once `npm run publish:poses -- --collection <id>` uploads the collection and updates `pose-collection/catalog.json` on R2, **zero React Native UI code changes are needed** for `PoseCollectionScreen`, `PoseCatalogFiltersSheet`, `PoseCollectionDetailScreen`, or `PoseMatchReviewScreen` — they read live from `usePoseCatalog()` and derive filter pills + labels dynamically from `catalog.json`.

### Case 2: Updating Static Fallback Defaults (Optional)
If you also want a new built-in `kind` pre-listed in static TypeScript defaults (`KIND_FILTERS`, `humanizeCollectionId`) for offline-first builds:

| # | File | What to Update |
|---|---|---|
| 1 | [poseCollectionTypes.ts](../src/features/pose-collection/poseCollectionTypes.ts) | Add the new literal to `PoseCollectionKind` (e.g., `'girl' \| 'couple' \| 'travel' \| 'coffee' \| 'other'`). |
| 2 | [PoseCollectionScreen.tsx](../src/features/pose-collection/PoseCollectionScreen.tsx) | Add to `CollectionKindFilter`, add `{ id: 'coffee', label: 'Coffee' }` to `KIND_FILTERS`, and map it in `kindLabel(kind)` (badge text on `CollectionCard`). |
| 3 | [poseLibrary.ts](../src/features/pose-collection/poseLibrary.ts) | Add the new kind to `searchGlobalPoses(..., kind)` parameter type and add a filter branch (same pattern as `kind === 'travel'` matching `collection.kind === 'coffee'`). |
| 4 | [generate-pose-catalog.mjs](../scripts/generate-pose-catalog.mjs) | Add prefix handling in `humanizeCollectionId(collectionId)` so full catalog regeneration preserves the collection `kind` & title cleanly. |

### Optional: AI Pose Match (`PoseReference`) Alignment
Check whether [poseReferenceMatcher.ts](../src/features/pose-reference/poseReferenceMatcher.ts) and backend [pose-scene-analysis.ts](../../shotcoach-speak-backend/lib/pose-scene-analysis.ts) recognize your new scene:
- **For `coffee_*` / `cafe`:** Backend `CATALOG_SCENE_SLUGS` already includes `"cafe"`, `"coffee_shop"`, `"indoor"`, `"table"`, `"drink"`, and matcher `LOCATION_FALLBACKS` already has entries for `cafe`, `coffee_shop`, `restaurant`, `bar`, `bakery`. Because no real `primaryLocation === 'cafe'` poses existed previously, adding `coffee_*` poses with `scene.category: "cafe"` and `scene.environment: "indoor"` will immediately promote real indoor café poses ahead of generic studio fallbacks!
- **For other new scene domains (e.g., `nightlife_*`, `museum_*`):** Add matching keywords/slugs to `LOCATION_FALLBACKS` in `poseReferenceMatcher.ts` and `CATALOG_SCENE_SLUGS` in backend `lib/pose-scene-analysis.ts` if not already covered.

> **Ghost / Legacy Files — Do NOT Touch:**
> Ignore `src/features/pose-collection/poseCatalog.ts`, `poseCatalogYoungWomen.ts`, `PoseDetailScreen.tsx`, `poseImageSource.ts`, and `pose_collection_seed.json`. They are disconnected legacy/ghost modules (see [pose-and-collection.md](../map/objects/pose-library/pose-and-collection.md)).

---

## 10. Step 7 — Verification & Agent Quick-Checklist

Run these checks after integrating a new collection:

1. **Confirm no accidental local `require()` entries in `poseAssetMap.ts`:**
   ```bash
   grep -E "coffee_|travel_" src/features/pose-collection/generated/poseAssetMap.ts || echo "CLEAN_R2_ONLY"
   ```
2. **Confirm all generated R2 URLs in `poseCollectionsData.ts` match expected count and paths:**
   ```bash
   grep -c "https://pub-5faada1994af4a61a353a0bb759ae470.r2.dev/" src/features/pose-collection/generated/poseCollectionsData.ts
   ```
3. **Run TypeScript check** (Note: untouched unrelated files `resizeImage.ts`, `photoRecipeLibrary.ts`, `photoRecipePromptBuilder.ts` may report pre-existing errors when running bare `npm run typecheck`; always check `src/features/pose-collection` and `src/features/pose-reference` cleanly):
   ```bash
   npx tsc --noEmit 2>&1 | grep -E "src/(models/pose|features/pose-collection|features/pose-reference)" || echo "POSE_TS_CLEAN"
   ```
4. **Keep iOS bundle assets clean in git:** If `npm run bundle:ios` (`expo export:embed`) copies unrelated assets or test files into `ios/AIPhotoCoach/assets/`, make sure you don't commit unintended `ios/AIPhotoCoach/assets/` artifacts unless explicitly intended.
5. **Rebuild iOS bundle for Xcode device testing** when UI/catalog changes should run offline/standalone from Xcode:
   ```bash
   npm run bundle:ios
   ```
6. **Test visually on simulator/device:**
   - Open **Poses** tab → verify collection card thumbnail + outline overlay render crisply, category filter pill & scene filter pill work, search finds new tags, tapping opens `PoseCollectionDetailScreen`, and tapping a pose opens `CameraScreen` Pose Guide overlay smoothly.
   - Open **AI Scene Match** (debug gallery picker on simulator or camera on device) with a matching photo (e.g., an indoor café table photo) → confirm new poses score high (`>= 60%`) and load their R2 outline in Camera.

### Compact Agent Quick-Checklist

- [ ] `npm run upload:r2 -- --test` passes & `cwebp` + Python `cv2/numpy/PIL` available.
- [ ] Generated 6+ square `1024×1024` photo + aligned pure black-on-white person line-art pairs.
- [ ] Converted all pairs via `scripts/convert_lineart_to_outline.py` (`opaque_px` checked, no background leaks).
- [ ] Added the eye midpoint of every solo `half_body`, `three_quarter` and `close_up` pose to `src/features/pose-collection/poseEyes.ts` (without it, the camera guide snaps by the outline's center).
- [ ] Authored `_collection.json` (`id`, `title`, `kind`, `sceneLabel`, `sortOrder`) & `collection_metadata.json` (`environment`, `scene.category`, `people`, `pose`, `framing`, `mood`, `searchTags`, `semanticText`).
- [ ] Uploaded `../shotcoachai-r2-assets/pose-collection/collections/<id>` to R2 (`--prefix pose-collection/collections/<id>`) and verified `HTTP/2 200`.
- [ ] Generalized & ran `node scripts/merge-travel-poses.mjs` so `poseCollectionsData.ts` contains the new collection with `r2.dev` URLs and `poseAssetMap.ts` remains unchanged.
- [ ] Wired `PoseCollectionKind` / `PoseCollectionScreen` / `poseLibrary` (only if introducing a new top-level `kind` tab).
- [ ] Ran scoped `npx tsc --noEmit` + AI Pose Match check + `npm run bundle:ios` (if testing via Xcode).
