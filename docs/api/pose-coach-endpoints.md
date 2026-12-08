# Pose Coach Backend API Specification

API contract for ShotCoach AI Pose Coach endpoints on `shotcoachai-backend.vercel.app` (`../shotcoach-speak-backend`).

## Authentication & Common Conventions

All endpoints follow the existing `/api/v1/*` backend conventions used by `src/services/api/ApiClient.ts`:

- **Base URL:** `https://shotcoachai-backend.vercel.app` (overridable via `EXPO_PUBLIC_SHOTCOACH_API_URL`)
- **Required Headers:**
  - `Content-Type: application/json`
  - `Authorization: Bearer <Firebase ID Token>`
  - `X-Firebase-AppCheck: <Firebase App Check Token>`
- **Auth Retry:** Client retries once on HTTP `401` / `403` after refreshing Firebase Auth / App Check tokens.
- **Error Envelope:**
  ```json
  {
    "error": {
      "message": "Human-readable error description",
      "details": {
        "code": "OPTIONAL_ERROR_CODE"
      }
    }
  }
  ```

---

## 1. Phase 1 — `POST /api/v1/pose/recommend`

Analyze the user's photo (along with optional `sceneSummary` from prior AI Coach analysis) and pick the top `limit` (default `3`) poses from the supplied `candidates` array, returning tailored reasons and camera angle tips.

### Why `candidates[]` is sent in the request
The mobile app owns the curated, offline WebP pose catalog (`src/features/pose-collection/generated/poseCollectionsData.ts`). Sending a compact pre-filtered candidate list (~28 items, ~5–8 KB) keeps the backend stateless, avoids catalog drift between app releases and backend deployments, and guarantees the LLM only returns valid `poseId`s present on the user's device.

### Request Schema

- **Method:** `POST`
- **Path:** `/api/v1/pose/recommend`
- **Client Timeout:** `30_000` ms

```json
{
  "imageBase64": "<base64-encoded JPEG resized to maxLongEdge 768, jpegCompression 0.72>",
  "mimeType": "image/jpeg",
  "limit": 3,
  "coachMode": "comprehensive",
  "sceneSummary": {
    "environment": "outdoor urban street",
    "backgroundDescription": "Brick storefront and sunlit sidewalk",
    "sceneMood": "casual",
    "subjectCount": 1,
    "poseDescription": "Standing facing camera stiffly with arms at sides"
  },
  "candidates": [
    {
      "id": "girl_01__abc123",
      "title": "Casual Side Glance",
      "primaryLocation": "street",
      "subjectCount": 1,
      "framing": "full_body",
      "bodyPosition": "standing",
      "cameraAngle": "low_angle",
      "styles": ["casual", "candid"],
      "mood": ["relaxed"],
      "howToPose": "Turn shoulders 30 degrees away and glance softly over the front shoulder.",
      "cameraGuidance": "Shoot from waist height and tilt slightly up to elongate legs."
    }
  ]
}
```

| Field | Type | Required | Notes |
|---|---|---|---|
| `imageBase64` | `string` | Yes | Base64 payload without `data:` prefix |
| `mimeType` | `string` | No | Default `"image/jpeg"` |
| `limit` | `number` | No | Default `3` (clamped `1..5`) |
| `coachMode` | `string` | No | `'comprehensive' \| 'pose' \| 'angle' \| 'frame' \| 'composition'` |
| `sceneSummary` | `object` | No | Present when triggered from `coachAnalysisV2`; omitted in `USE_DIRECT_COACH_FLOW` |
| `candidates` | `PoseRecommendationCandidate[]` | Yes | Pre-ranked catalog subset (`id` is the mobile `Pose.id`) |

### Response Schema (`200 OK`)

```json
{
  "recommendations": [
    {
      "poseId": "girl_01__abc123",
      "matchScore": 94,
      "reason": "Relaxed side-glance stance fits the sunlit sidewalk and loosens posture.",
      "cameraAngleTip": "Lower phone to waist height and tilt gently up."
    }
  ],
  "detectedScene": {
    "location": "street",
    "subjectCount": 1,
    "framing": "full_body"
  },
  "model": "gpt-4.1-mini",
  "timings": {
    "totalMs": 1420
  }
}
```

| Field | Type | Required | Notes |
|---|---|---|---|
| `recommendations` | `array` | Yes | Ordered best-first, length up to `limit` |
| `recommendations[].poseId` | `string` | Yes | Must match an `id` from `request.candidates` |
| `recommendations[].matchScore` | `number` | No | Integer `0..100` |
| `recommendations[].reason` | `string` | Yes | Concise user-facing reason (`<= 90` chars recommended for card UI) |
| `recommendations[].cameraAngleTip` | `string` | No | Short 1-line tip for the person holding the camera |
| `detectedScene` | `object` | No | Normalized scene metadata detected by vision model |
| `model` | `string` | No | Model identifier (for `recordShotCoachTiming`) |
| `timings` | `object` | No | Server latency breakdown |

### Recommended Backend Implementation (`gpt-4.1-mini`)

- Use **Structured Outputs** (`response_format: { type: "json_schema", strict: true }`) with `gpt-4.1-mini` and `detail: "low"` (or `auto` on 768px image) to target **p95 latency < 3s** and minimal token cost.
- **System prompt rules:**
  1. Only choose `poseId` values that appear verbatim in `candidates`. Never invent IDs.
  2. Strictly match `subjectCount` visible in the photo (`1` for solo, `2` for couple) unless `candidates` has no exact match.
  3. Prefer poses whose `bodyPosition`, `framing`, and `primaryLocation` fit the actual environment (e.g., if seated at a café table, prefer `sitting` + `half_body`).
  4. Diversify selections across different body positions or angles when possible.
  5. Keep `reason` under 90 characters, practical, and specific to the photo's scene/lighting/background.
- **Client Graceful Fallback:** The mobile app (`src/services/api/shotCoachBackendService.ts`) treats HTTP `404`, `5xx`, network failures, or `30s` timeouts as non-fatal and seamlessly falls back to `recommendPosesLocally()` (`src/services/coach/poseRecommendationEngine.ts`).

---

## 2. Phase 4 — `POST /api/v1/pose/repose`

Apply a selected pose reference onto a user's existing photo using multi-image GPT Image editing while locking face identity, outfit, background, and lighting.

### Request Schema

- **Method:** `POST`
- **Path:** `/api/v1/pose/repose`
- **Client Timeout:** `300_000` ms

```json
{
  "imageBase64": "<base64 user photo>",
  "mimeType": "image/jpeg",
  "poseReferenceImageBase64": "<base64 pose reference browsingImage>",
  "poseReferenceMimeType": "image/webp",
  "poseId": "girl_03__xyz789",
  "poseMetadata": {
    "title": "Over-the-Shoulder Street Walk",
    "howToPose": "Walk forward gently and look back over your right shoulder.",
    "cameraGuidance": "Shoot from waist height and tilt gently up.",
    "framing": "full_body",
    "bodyPosition": "walking",
    "cameraAngle": "low_angle",
    "subjectCount": 1
  },
  "evaluateQuality": true,
  "originalImageBase64": "<optional original image for quality evaluator>"
}
```

### Response Schema (`200 OK`)

Matches `PromptImageEditResponse` in `src/services/api/ApiClient.ts`:

```json
{
  "generatedImageBase64": "<base64 output image>",
  "promptUsed": "...",
  "model": "gpt-image-1",
  "size": "1024x1536",
  "imageEditError": null,
  "coachUsed": true,
  "renderPromptType": "pose_repose",
  "qualityEvaluation": {
    "identity_preservation": 9,
    "naturalness": 9,
    "anatomy_score": 9,
    "overall_score": 9,
    "retry_required": false,
    "retry_reason": "",
    "recommended_action": "accept"
  }
}
```

### Backend Prompt & Guardrails
- Pass both `imageBase64` (Image 1: source subject, identity, clothes, lighting, environment) and `poseReferenceImageBase64` (Image 2: target body posture & limb geometry only) to the OpenAI image edit model.
- Explicitly instruct the model: *"Keep the exact person(s), facial features, hairstyle, clothing, background location, and lighting from Image 1. Only adjust body posture, limb placement, and head tilt to match the pose shown in Image 2. Do not copy clothing, face, or background from Image 2."*
- Enforce `evaluateQuality` threshold check so severely distorted anatomy or identity drift flags `retry_required: true`.
