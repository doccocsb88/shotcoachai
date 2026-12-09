# ShotCoach AI — Pose Scene Analyze API Spec

Backend endpoint contract for the **AI Reference Pose (Scene-to-Pose Match)** flow.

---

## 1. Endpoint Overview

- **Method & Path:** `POST /api/v1/poses/analyze-scene`
- **Auth Headers:** Same Firebase App Check + Auth headers used across all `/api/v1/*` ShotCoach endpoints (`FirebaseSession.getRequestHeaders()`).
- **Recommended Model:** Lightweight multimodal Vision model (`gpt-4o-mini` or `gpt-5-mini`) with strict Structured Outputs (`json_schema`), targeting **1.5–3.0s** P95 latency.
- **Purpose:** Analyze a scene/subject photo captured on `PoseReferenceCameraScreen` and return normalized scene/pose attributes + slugs so the mobile client can score and filter the local 195-pose catalog on-device.

---

## 2. Request Contract

```json
{
  "imageBase64": "<base64 JPEG ~768px long edge>",
  "mimeType": "image/jpeg",
  "subjectCountHint": 1
}
```

| Field | Type | Required | Notes |
|---|---|---|---|
| `imageBase64` | `string` | Yes | Base64-encoded image resized on client (~768px long edge, max ~900KB). |
| `mimeType` | `string` | No | Defaults to `"image/jpeg"`. |
| `subjectCountHint` | `1 \| 2` | No | Present only when the user manually tapped `Solo (1)` or `Couple (2)` before shooting. Omitted when set to `Auto`. |

---

## 3. Response Contract (`PoseSceneAnalysisResponse`)

```json
{
  "analysisId": "pose_scene_abc123",
  "subjectCount": 2,
  "detectedPeopleCount": 2,
  "primaryLocation": "beach",
  "sceneSlugs": ["beach", "sand", "ocean"],
  "environment": "outdoor",
  "timeOfDay": "daylight",
  "bodyPositions": ["standing", "action"],
  "framing": "full_body",
  "cameraAngle": "low_angle",
  "styles": ["playful", "romantic"],
  "moods": ["cheerful", "relaxed"],
  "tags": ["beach", "couple", "summer", "holding_hands"],
  "presentationHints": ["feminine", "masculine"],
  "sceneSummary": "Two people standing on a bright sandy beach with open horizon.",
  "model": "gpt-4o-mini"
}
```

| Field | Type | Required | Description |
|---|---|---|---|
| `analysisId` | `string` | No | Server trace ID for debugging/telemetry. |
| `subjectCount` | `0 \| 1 \| 2 \| 3` | Yes | Recommended subject bucket. `0` = empty scene (no subject yet), `3` = 3 or more people. If `subjectCountHint` is provided and `> 0`, reflect or respect it when reasonable. |
| `detectedPeopleCount` | `number` | No | Raw number of visible people detected in frame (`0..N`). |
| `primaryLocation` | `string` | Yes | Primary location bucket (see vocabulary below). |
| `sceneSlugs` | `string[]` | Yes | 1–4 normalized `snake_case` scene descriptors (aligning with `sceneCategory` in catalog). |
| `environment` | `'outdoor' \| 'indoor'` | Yes | Outdoor vs indoor setting. |
| `timeOfDay` | `string` | No | e.g. `daylight`, `golden_hour`, `sunset`, `night`, `artificial`, `unknown`. |
| `bodyPositions` | `string[]` | Yes | 1–3 compatible pose positions (`standing`, `sitting`, `leaning`, `action`, `walking`, `lying`). |
| `framing` | `string` | No | `full_body \| half_body \| three_quarter \| close_up`. |
| `cameraAngle` | `string` | No | `eye_level \| low_angle \| high_angle \| side_angle \| over_shoulder`. |
| `styles` | `string[]` | Yes | 1–3 style tokens from vocabulary. |
| `moods` | `string[]` | Yes | 1–4 mood tokens (`snake_case`). |
| `tags` | `string[]` | Yes | 3–8 descriptive `snake_case` tags matching photography concepts, props, or outfits. |
| `presentationHints` | `string[]` | No | Soft hints (`feminine`, `masculine`, `neutral`) — client uses only as weak tie-breaker, never hard filter. |
| `sceneSummary` | `string` | Yes | 1 concise English sentence summarizing the scene and lighting for the Review screen. |
| `model` | `string` | No | Model identifier used by backend. |

---

## 4. Controlled Vocabulary (Aligned with Live 195-Pose Catalog)

To maximize local match precision against `src/features/pose-collection/generated/poseCollectionsData.ts`, the Vision prompt should prefer these normalized `snake_case` values:

| Attribute | Allowed / Preferred Values |
|---|---|
| `primaryLocation` | `beach`, `street`, `nature`, `cafe`, `stores`, `indoor`, `other` |
| `sceneSlugs` (catalog `sceneCategory`) | `beach`, `park`, `studio`, `urban`, `bridge`, `staircase`, `stairs`, `field`, `meadow`, `urban_outdoor`, `lifestyle`, `outdoor`, `sky`, `hillside`, `street` (plus descriptive slugs like `cafe`, `window_seat`, `ocean`, `sand`, `grass`) |
| `environment` | `outdoor`, `indoor` |
| `bodyPositions` | `standing`, `sitting`, `leaning`, `action`, `walking`, `lying` |
| `framing` | `full_body`, `half_body`, `three_quarter`, `close_up` |
| `cameraAngle` | `eye_level`, `low_angle`, `high_angle`, `side_angle`, `over_shoulder` |
| `styles` | `playful`, `casual`, `editorial`, `romantic`, `candid`, `elegant`, `minimal` |
| `moods` (top catalog tokens) | `playful`, `cheerful`, `casual`, `relaxed`, `energetic`, `sporty`, `joyful`, `youthful`, `confident`, `romantic`, `friendly`, `composed`, `carefree`, `cool` |
| `tags` (examples) | `summer`, `beach`, `friends`, `best_friends`, `couple`, `standing`, `sitting`, `leaning`, `outdoor`, `indoor`, `urban`, `streetwear`, `fashion`, `park`, `grass`, `staircase`, `bridge`, `sunset`, `waving`, `walking`, `holding_hands`, `lifestyle` |

---

## 5. Recommended OpenAI Structured Output Prompt & JSON Schema

### System Prompt

```text
You are a photography scene analyzer for ShotCoach AI.
Analyze the user's photo (which may show people in a setting, or an empty location/backdrop where someone plans to pose) and output structured JSON metadata so the mobile app can match suitable pose guides from its catalog.

Rules:
1. All slugs and tags must be lowercase snake_case.
2. Clamp subjectCount to 0, 1, 2, or 3 (use 3 for any group of 3 or more people). Put the exact count in detectedPeopleCount.
3. If the scene is empty (detectedPeopleCount === 0), infer the most natural bodyPositions (e.g. ["sitting"] near a table/bench/stairs, ["standing", "leaning"] by a wall/rail/street) and compatible framing.
4. Keep sceneSummary to one clear, practical sentence (< 160 chars).
5. Prefer terms from the ShotCoach controlled vocabulary whenever applicable.
```

### JSON Schema (`response_format.json_schema`)

```json
{
  "name": "pose_scene_analysis",
  "strict": true,
  "schema": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "subjectCount",
      "detectedPeopleCount",
      "primaryLocation",
      "sceneSlugs",
      "environment",
      "timeOfDay",
      "bodyPositions",
      "framing",
      "cameraAngle",
      "styles",
      "moods",
      "tags",
      "presentationHints",
      "sceneSummary"
    ],
    "properties": {
      "subjectCount": { "type": "integer", "enum": [0, 1, 2, 3] },
      "detectedPeopleCount": { "type": "integer", "minimum": 0, "maximum": 20 },
      "primaryLocation": {
        "type": "string",
        "enum": ["beach", "street", "nature", "cafe", "stores", "indoor", "other"]
      },
      "sceneSlugs": {
        "type": "array",
        "items": { "type": "string" },
        "minItems": 1,
        "maxItems": 4
      },
      "environment": { "type": "string", "enum": ["outdoor", "indoor"] },
      "timeOfDay": { "type": "string" },
      "bodyPositions": {
        "type": "array",
        "items": {
          "type": "string",
          "enum": ["standing", "sitting", "leaning", "action", "walking", "lying"]
        },
        "minItems": 1,
        "maxItems": 3
      },
      "framing": {
        "type": "string",
        "enum": ["full_body", "half_body", "three_quarter", "close_up"]
      },
      "cameraAngle": {
        "type": "string",
        "enum": ["eye_level", "low_angle", "high_angle", "side_angle", "over_shoulder"]
      },
      "styles": {
        "type": "array",
        "items": {
          "type": "string",
          "enum": ["playful", "casual", "editorial", "romantic", "candid", "elegant", "minimal"]
        },
        "minItems": 1,
        "maxItems": 3
      },
      "moods": {
        "type": "array",
        "items": { "type": "string" },
        "minItems": 1,
        "maxItems": 4
      },
      "tags": {
        "type": "array",
        "items": { "type": "string" },
        "minItems": 2,
        "maxItems": 8
      },
      "presentationHints": {
        "type": "array",
        "items": { "type": "string", "enum": ["feminine", "masculine", "neutral"] },
        "maxItems": 3
      },
      "sceneSummary": { "type": "string" }
    }
  }
}
```

---

## 6. Error Contract

Use the standard ShotCoach API error format:

```json
{
  "error": {
    "message": "Invalid image payload.",
    "details": {
      "code": "INVALID_IMAGE"
    }
  }
}
```

| Status | Meaning |
|---|---|
| `400` | Missing or malformed `imageBase64` / `mimeType` |
| `401` / `403` | Invalid or expired Firebase Auth / App Check token |
| `422` | Image unreadable or safety filter triggered |
| `429` | Rate limit exceeded |
| `500` / `502` | Upstream Vision provider failure |

---

## 7. Concrete Examples

### Example 1: Beach Couple (2 people)
```json
{
  "analysisId": "ps_01beach",
  "subjectCount": 2,
  "detectedPeopleCount": 2,
  "primaryLocation": "beach",
  "sceneSlugs": ["beach", "sand", "ocean"],
  "environment": "outdoor",
  "timeOfDay": "daylight",
  "bodyPositions": ["standing", "action"],
  "framing": "full_body",
  "cameraAngle": "low_angle",
  "styles": ["playful", "romantic"],
  "moods": ["cheerful", "relaxed"],
  "tags": ["beach", "couple", "summer", "holding_hands", "outdoor"],
  "presentationHints": ["feminine", "masculine"],
  "sceneSummary": "Two people standing on a sunny sandy beach with open horizon behind them.",
  "model": "gpt-4o-mini"
}
```

### Example 2: Empty Café Corner (0 people)
```json
{
  "analysisId": "ps_02cafe",
  "subjectCount": 0,
  "detectedPeopleCount": 0,
  "primaryLocation": "cafe",
  "sceneSlugs": ["cafe", "window_seat", "studio"],
  "environment": "indoor",
  "timeOfDay": "daylight",
  "bodyPositions": ["sitting"],
  "framing": "half_body",
  "cameraAngle": "eye_level",
  "styles": ["casual", "editorial"],
  "moods": ["relaxed", "composed"],
  "tags": ["indoor", "sitting", "casual", "lifestyle", "coffee_table"],
  "presentationHints": [],
  "sceneSummary": "Empty indoor café corner beside a warm sunlit window and wooden table.",
  "model": "gpt-4o-mini"
}
```

### Example 3: Street Staircase Solo (1 person)
```json
{
  "analysisId": "ps_03stairs",
  "subjectCount": 1,
  "detectedPeopleCount": 1,
  "primaryLocation": "street",
  "sceneSlugs": ["staircase", "urban", "stairs"],
  "environment": "outdoor",
  "timeOfDay": "daylight",
  "bodyPositions": ["sitting", "leaning", "standing"],
  "framing": "full_body",
  "cameraAngle": "low_angle",
  "styles": ["casual", "editorial"],
  "moods": ["cool", "confident"],
  "tags": ["staircase", "stairs", "streetwear", "urban", "fashion"],
  "presentationHints": ["feminine"],
  "sceneSummary": "One person beside outdoor concrete city stairs in bright daylight.",
  "model": "gpt-4o-mini"
}
```

### Example 4: Park Meadow Friends (3+ people)
```json
{
  "analysisId": "ps_04park",
  "subjectCount": 3,
  "detectedPeopleCount": 3,
  "primaryLocation": "nature",
  "sceneSlugs": ["park", "meadow", "grass"],
  "environment": "outdoor",
  "timeOfDay": "golden_hour",
  "bodyPositions": ["standing", "sitting"],
  "framing": "full_body",
  "cameraAngle": "eye_level",
  "styles": ["playful", "casual"],
  "moods": ["friendly", "joyful", "youthful"],
  "tags": ["park", "friends", "grass", "outdoor", "waving"],
  "presentationHints": ["feminine"],
  "sceneSummary": "Three friends standing on an open green park lawn during afternoon sun.",
  "model": "gpt-4o-mini"
}
```
