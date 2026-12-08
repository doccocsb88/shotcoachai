# ShotCoach AI — System Map

Walkable edit graph over `shotcoachai` (`main` @ `fd18c2f`): nouns (`objects/`), flows (`processes/`), and edit blast-radius (`effects/`).

## Where things live

| Folder | Role |
|---|---|
| [CONTEXT.md](CONTEXT.md) | How to walk this map, the three universes, and naming rules |
| [objects/CONTEXT.md](objects/CONTEXT.md) | Router to the 5 noun clusters |
| [processes/_index.md](processes/_index.md) | Generated index of the 6 runtime & build processes |
| [effects/CONTEXT.md](effects/CONTEXT.md) | Change-impact index ("if editing X, open these cards") |
| [_meta/schema.md](_meta/schema.md) | Closed card types and required sections |
| `_templates/`, `_tools/` | Card templates plus `index.py` and `links.py` |

## Name collisions (product ↔ code)

| Product / UI / Doc term | Code / File / Config name | Scope |
|---|---|---|
| ShotCoach AI | `app.json` `"AI Photo Coach"`, slug `shotcoach-ai`, bundle `co.q7labs.shotcoachai`, iOS target `ios/AIPhotoCoach`, Android keystore `android/keys/kidspeak.jks` | `live` |
| **Films** tab | `PhotoRecipe` (`RecipeListScreen`, `RecipeDetailScreen`, `src/services/photo-recipes/`, `flowType: 'photoRecipe'`) | `live` |
| **Saved** tab | `History` (`HistoryScreen`, `src/services/storage/historyStorage.ts`) | `live` |
| **Darkroom** (GA4 `darkroom_tool`) | `PhotoAiTool` (`editingTool`, `src/models/photoAiTool.ts`, `src/features/photo-preview/`) | `live` |
| `src/services/openai/` | Thin wrappers over `shotCoachBackendService.ts` (`analyzePhoto.ts`, `generateImage.ts`) + 4 unreferenced legacy files | `leftover` / `ghost` |
| Camera mode | `CameraViewMode` (`'coach' \| 'pose'` in `navigationTypes.ts`, live) vs `CameraMode` (`'classic' \| 'pose_ai'` in `analysisStore.ts`, leftover) | `live` / `leftover` |

## Route by question

| Question | Go to |
|---|---|
| What is noun X, and what does it own? | [objects/CONTEXT.md](objects/CONTEXT.md) |
| How does flow Y execute end-to-end? | [processes/_index.md](processes/_index.md) |
| What breaks if I edit X? | [effects/CONTEXT.md](effects/CONTEXT.md) |
