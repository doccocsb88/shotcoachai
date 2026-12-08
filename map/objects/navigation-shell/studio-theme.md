---
type: object
cluster: navigation-shell
universe: live
status: verified
verified_at: 2026-12-08
commit: fd18c2f
description: Version 3 hardware-finish theme tokens, Zustand palette store, and UI component primitives.
entity: src/core/store/studioThemeStore.ts
---

# Studio Theme

Version 3 design system (`V3ThemeTokens`, 4 camera-body palettes) hydrated and persisted via `useStudioThemeStore` and consumed across screens via `useV3Theme()`.

## Why this shape

Hydrating `palette`, `prefGrid`, and `prefHaptic` early from AsyncStorage (`@shotcoach/v3_studio_prefs_v1`) ensures `StatusBar`, `LoadingScreen`, and stack backgrounds match the user's finish before native splash hides.

## Shape

- 4 palettes (`V3PaletteId`): `'silver_cobalt'` (default light), `'pewter_crimson'` (light), `'gunmetal_cyan'` (dark), `'carbon_emerald'` (dark).
- `setPalette` syncs the GA4 `app_theme` user property via `TrackingManager.identity.setUserProperties` and persists preferences.
- `studioThemeStore` also owns global toast state (`toastMessage`, `showToast` auto-clearing after `2200ms`).
- UI primitives live in `src/components/v3/` (hardware bezel, floating dock, island button, sub-header, toast, rating sheet) alongside shared primitives in `src/components/common/`.

Citations: `src/constants/theme.ts:8-90`, `src/core/store/studioThemeStore.ts:13-119`

## Connected to

- **owns:** `V3_PALETTE_META`, `V3_THEMES`, `useStudioThemeStore`, `useV3Theme`, `StudioToast`
- **owned-by:** app-wide singleton store
- **joins:** `AppRootShell`, `SettingView`, `RootStackNavigator`, `TrackingManager` (`app_theme`)
- **looks-like-but-is-not:** `AppIconService` / `AppIconPickerScreen` (switches native iOS/Android launcher icons, independent of `V3PaletteId`)

## If you change this

- **Hits:** `src/constants/theme.ts`, `src/core/store/studioThemeStore.ts`, `src/features/settings/SettingView.tsx`, `src/services/tracking/trackingTypes.ts` (`AppThemeName`)
- **Does not hit:** `AnalysisResult`, `UserManager`, or backend payloads

## Surfaces

| Surface | Role |
|---|---|
| All `src/features/*` & `src/components/*` | reads `tokens`, `isDark`, `cardShadow` via `useV3Theme()` |
| `SettingView` | edits `palette`, `prefGrid`, `prefHaptic` |

## See

- Theme store: [src/core/store/studioThemeStore.ts](../../../src/core/store/studioThemeStore.ts)
- Token definitions: [src/constants/theme.ts](../../../src/constants/theme.ts)
