---
type: object
cluster: studio-flows
universe: live
status: verified
verified_at: 2026-12-08
commit: fd18c2f
description: Direct AI photo editing tool catalog (PhotoAiTool / GA4 darkroom_tool) and prompt builders.
entity: src/models/photoAiTool.ts
---

# PhotoAiTool

Direct photo-editing tool definition (`PhotoAiTool`, `PhotoAiToolId`), known in GA4 tracking as **`darkroom_tool`** (`editingTool` flow).

## Why this shape

Separates the classic multi-direction `ai_coach` critique from 10 single-pass conservative edits (plus `'photo_recipe'` in the union type), each carrying its own quick suggestions and identity-preservation prompt focus.

## Shape

- `PhotoAiToolId` defines 12 IDs (`ai_coach`, `enhance_photo`, `better_composition`, `light_color`, `restore_color`, `upscale`, `background_boost`, `replace_background`, `remove_object`, `expand_frame`, `smooth_skin`, `photo_recipe`), while `PHOTO_AI_TOOLS` registers 11 entries (omitting `photo_recipe`).
- `PhotoPreviewScreen` filters `id !== 'ai_coach'` for the direct tool selector (`directTools`).
- `buildDirectEditInstruction` prioritizes custom typed text over quick-suggestion expansions; `buildDirectToolImagePrompt` maps tool IDs to conservative prompt templates (note `restore_color` falls through to `genericDirectTool`).

Citations: `src/models/photoAiTool.ts:1-240`, `src/features/photo-preview/PhotoPreviewScreen.tsx:55`, `src/features/photo-preview/buildDirectEditInstruction.ts:3-21`, `src/services/photo-tools/directToolPromptBuilder.ts:3-26`

## Connected to

- **owns:** `PHOTO_AI_TOOLS`, `PHOTO_AI_TOOL_CATEGORIES`, `DEFAULT_PHOTO_AI_TOOL_ID` (`'ai_coach'`)
- **owned-by:** `useAnalysisStore` (`selectedPhotoAiTool`, `selectedPhotoAiInstruction`)
- **joins:** `createDirectToolResult` (emits `analysisId: direct:${tool.id}:...`), `UserManager` (`usedAiTools` free-trial gating), `TrackingManager` (`flow_type: 'darkroom_tool'`)
- **looks-like-but-is-not:** `PhotoRecipe` (Film color grades live in `photoRecipeLibrary.ts`, even though `'photo_recipe'` exists on `PhotoAiToolId`)

## If you change this

- **Hits:** `src/services/photo-tools/directToolPromptBuilder.ts`, `src/features/photo-preview/PhotoPreviewScreen.tsx`, `src/core/navigation/navigationTypes.ts` (`CameraIntent`), `src/services/api/ApiClient.ts` (`ToolEditRequest`), `src/services/user/UserManager.ts`
- **Does not hit:** `src/services/photo-recipes/` or `src/features/pose-collection/`

## Surfaces

| Surface | Role |
|---|---|
| `PhotoPreviewScreen` | renders tool grid, quick suggestions, and custom instruction input |
| `useAnalysisStore` | stores selected tool and instruction |
| `shotCoachBackendService` | sends `toolId` + `instruction` to backend tool edit endpoint |

## See

- Source: [src/models/photoAiTool.ts](../../../src/models/photoAiTool.ts)
- Prompt builder: [src/services/photo-tools/directToolPromptBuilder.ts](../../../src/services/photo-tools/directToolPromptBuilder.ts)
- UI screen: [src/features/photo-preview/PhotoPreviewScreen.tsx](../../../src/features/photo-preview/PhotoPreviewScreen.tsx)
- Instruction helper: [src/features/photo-preview/buildDirectEditInstruction.ts](../../../src/features/photo-preview/buildDirectEditInstruction.ts)
