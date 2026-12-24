import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';

import {
  getControlShadow,
  getMachinedShadow,
  V3_PALETTE_META,
  V3_THEMES,
  type V3PaletteId,
  type V3ThemeTokens
} from '../../constants/theme';
import {
  type ActiveCompositionGuideId,
  type CompositionGuideId,
  getCompositionGuideSpec,
  isValidCompositionGuideId
} from '../../features/camera/compositionGuides';
import { TrackingManager } from '../../services/tracking/TrackingManager';

const STUDIO_PREFS_STORAGE_KEY = '@shotcoach/v3_studio_prefs_v1';
const THEME_SCHEMA_VERSION = 2;

export type OpticalPrefKey = 'prefGrid' | 'prefHaptic';

interface PersistedStudioPrefs {
  palette: V3PaletteId;
  prefGrid: boolean;
  prefHaptic: boolean;
  compositionGuide?: CompositionGuideId;
  lastActiveCompositionGuide?: ActiveCompositionGuideId;
  compositionGuideVariant?: number;
  themeVersion?: number;
}

interface StudioThemeStore extends PersistedStudioPrefs {
  compositionGuide: CompositionGuideId;
  lastActiveCompositionGuide: ActiveCompositionGuideId;
  compositionGuideVariant: number;
  hydrated: boolean;
  toastMessage: string | null;
  toastKey: number;
  hydrateStudioPrefs: () => Promise<void>;
  setPalette: (palette: V3PaletteId) => Promise<void>;
  togglePref: (key: OpticalPrefKey) => Promise<void>;
  setCompositionGuide: (guide: CompositionGuideId) => Promise<void>;
  cycleCompositionGuideVariant: () => Promise<void>;
  toggleCompositionGuideQuick: () => Promise<void>;
  showToast: (message: string) => void;
  clearToast: () => void;
}

function isValidPalette(value: unknown): value is V3PaletteId {
  return (
    value === 'obsidian_lime' ||
    value === 'silver_cobalt' ||
    value === 'pewter_crimson' ||
    value === 'gunmetal_cyan' ||
    value === 'carbon_emerald'
  );
}

async function saveStudioPrefs(prefs: PersistedStudioPrefs): Promise<void> {
  try {
    await AsyncStorage.setItem(
      STUDIO_PREFS_STORAGE_KEY,
      JSON.stringify({ ...prefs, themeVersion: THEME_SCHEMA_VERSION })
    );
  } catch {
    // Non-blocking storage fallback
  }
}

let toastTimeoutId: ReturnType<typeof setTimeout> | null = null;
let hydratePrefsPromise: Promise<void> | null = null;

export const useStudioThemeStore = create<StudioThemeStore>((set, get) => ({
  palette: 'obsidian_lime',
  prefGrid: true,
  prefHaptic: true,
  compositionGuide: 'thirds',
  lastActiveCompositionGuide: 'thirds',
  compositionGuideVariant: 0,
  hydrated: false,
  toastMessage: null,
  toastKey: 0,

  hydrateStudioPrefs: async () => {
    if (get().hydrated) return;
    if (hydratePrefsPromise) return hydratePrefsPromise;
    hydratePrefsPromise = (async () => {
      try {
        const raw = await AsyncStorage.getItem(STUDIO_PREFS_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<PersistedStudioPrefs>;
          const rawPrefGrid = typeof parsed.prefGrid === 'boolean' ? parsed.prefGrid : true;
          const prefHaptic = typeof parsed.prefHaptic === 'boolean' ? parsed.prefHaptic : true;
          const rawGuide: unknown =
            parsed.compositionGuide === ('cross' as string)
              ? 'center_cross'
              : parsed.compositionGuide;
          const compositionGuide: CompositionGuideId = isValidCompositionGuideId(rawGuide)
            ? rawGuide
            : rawPrefGrid
              ? 'thirds'
              : 'off';
          const rawLastActive: unknown =
            parsed.lastActiveCompositionGuide === ('cross' as string)
              ? 'center_cross'
              : parsed.lastActiveCompositionGuide;
          const lastActiveCompositionGuide: ActiveCompositionGuideId =
            isValidCompositionGuideId(rawLastActive) && rawLastActive !== 'off'
              ? rawLastActive
              : compositionGuide !== 'off'
                ? compositionGuide
                : 'thirds';
          const variantCount = getCompositionGuideSpec(compositionGuide).variantCount;
          const rawVariant =
            typeof parsed.compositionGuideVariant === 'number' &&
            Number.isFinite(parsed.compositionGuideVariant)
              ? Math.max(0, Math.trunc(parsed.compositionGuideVariant))
              : 0;
          const compositionGuideVariant = variantCount > 1 ? rawVariant % variantCount : 0;
          const prefGrid = compositionGuide !== 'off';
          const shouldMigrate = parsed.themeVersion !== THEME_SCHEMA_VERSION;
          const nextPalette: V3PaletteId = shouldMigrate
            ? 'obsidian_lime'
            : isValidPalette(parsed.palette)
              ? parsed.palette
              : 'obsidian_lime';
          set({
            palette: nextPalette,
            prefGrid,
            prefHaptic,
            compositionGuide,
            lastActiveCompositionGuide,
            compositionGuideVariant,
            hydrated: true
          });
          if (shouldMigrate) {
            void saveStudioPrefs({
              palette: 'obsidian_lime',
              prefGrid,
              prefHaptic,
              compositionGuide,
              lastActiveCompositionGuide,
              compositionGuideVariant,
              themeVersion: THEME_SCHEMA_VERSION
            });
          }
          void TrackingManager.identity.setUserProperties({ app_theme: nextPalette });
          return;
        }
      } catch {
        // Fallback to defaults
      }
      set({ hydrated: true });
      void TrackingManager.identity.setUserProperties({ app_theme: get().palette });
    })().finally(() => {
      hydratePrefsPromise = null;
    });
    return hydratePrefsPromise;
  },

  setPalette: async palette => {
    const state = get();
    set({ palette });
    void TrackingManager.identity.setUserProperties({ app_theme: palette });
    await saveStudioPrefs({
      palette,
      prefGrid: state.prefGrid,
      prefHaptic: state.prefHaptic,
      compositionGuide: state.compositionGuide,
      lastActiveCompositionGuide: state.lastActiveCompositionGuide,
      compositionGuideVariant: state.compositionGuideVariant
    });
  },

  togglePref: async key => {
    if (key === 'prefGrid') {
      await get().toggleCompositionGuideQuick();
      return;
    }
    const state = get();
    const nextVal = !state.prefHaptic;
    const nextPrefs: PersistedStudioPrefs = {
      palette: state.palette,
      prefGrid: state.prefGrid,
      prefHaptic: nextVal,
      compositionGuide: state.compositionGuide,
      lastActiveCompositionGuide: state.lastActiveCompositionGuide,
      compositionGuideVariant: state.compositionGuideVariant
    };
    set({ prefHaptic: nextVal });
    await saveStudioPrefs(nextPrefs);
  },

  setCompositionGuide: async guide => {
    const state = get();
    const lastActiveCompositionGuide: ActiveCompositionGuideId =
      guide !== 'off' ? guide : state.lastActiveCompositionGuide;
    const compositionGuideVariant =
      guide !== state.compositionGuide ? 0 : state.compositionGuideVariant;
    const prefGrid = guide !== 'off';
    set({
      compositionGuide: guide,
      lastActiveCompositionGuide,
      compositionGuideVariant,
      prefGrid
    });
    await saveStudioPrefs({
      palette: state.palette,
      prefGrid,
      prefHaptic: state.prefHaptic,
      compositionGuide: guide,
      lastActiveCompositionGuide,
      compositionGuideVariant
    });
  },

  cycleCompositionGuideVariant: async () => {
    const state = get();
    const spec = getCompositionGuideSpec(state.compositionGuide);
    if (spec.variantCount <= 1) return;
    const compositionGuideVariant = (state.compositionGuideVariant + 1) % spec.variantCount;
    set({ compositionGuideVariant });
    await saveStudioPrefs({
      palette: state.palette,
      prefGrid: state.prefGrid,
      prefHaptic: state.prefHaptic,
      compositionGuide: state.compositionGuide,
      lastActiveCompositionGuide: state.lastActiveCompositionGuide,
      compositionGuideVariant
    });
  },

  toggleCompositionGuideQuick: async () => {
    const state = get();
    const nextGuide: CompositionGuideId =
      state.compositionGuide === 'off' ? state.lastActiveCompositionGuide : 'off';
    await get().setCompositionGuide(nextGuide);
  },

  showToast: message => {
    if (toastTimeoutId) {
      clearTimeout(toastTimeoutId);
    }
    const nextKey = get().toastKey + 1;
    set({ toastMessage: message, toastKey: nextKey });
    toastTimeoutId = setTimeout(() => {
      if (get().toastKey === nextKey) {
        set({ toastMessage: null });
      }
    }, 2200);
  },

  clearToast: () => {
    if (toastTimeoutId) {
      clearTimeout(toastTimeoutId);
      toastTimeoutId = null;
    }
    set({ toastMessage: null });
  }
}));

export function useV3Theme(): {
  palette: V3PaletteId;
  tokens: V3ThemeTokens;
  meta: (typeof V3_PALETTE_META)[V3PaletteId];
  isDark: boolean;
  cardShadow: ReturnType<typeof getMachinedShadow>;
  controlShadow: ReturnType<typeof getControlShadow>;
  prefGrid: boolean;
  prefHaptic: boolean;
  compositionGuide: CompositionGuideId;
  compositionGuideVariant: number;
  setPalette: (palette: V3PaletteId) => Promise<void>;
  togglePref: (key: OpticalPrefKey) => Promise<void>;
  setCompositionGuide: (guide: CompositionGuideId) => Promise<void>;
  cycleCompositionGuideVariant: () => Promise<void>;
  toggleCompositionGuideQuick: () => Promise<void>;
  showToast: (message: string) => void;
} {
  const palette = useStudioThemeStore(state => state.palette);
  const prefGrid = useStudioThemeStore(state => state.prefGrid);
  const prefHaptic = useStudioThemeStore(state => state.prefHaptic);
  const compositionGuide = useStudioThemeStore(state => state.compositionGuide);
  const compositionGuideVariant = useStudioThemeStore(state => state.compositionGuideVariant);
  const setPalette = useStudioThemeStore(state => state.setPalette);
  const togglePref = useStudioThemeStore(state => state.togglePref);
  const setCompositionGuide = useStudioThemeStore(state => state.setCompositionGuide);
  const cycleCompositionGuideVariant = useStudioThemeStore(
    state => state.cycleCompositionGuideVariant
  );
  const toggleCompositionGuideQuick = useStudioThemeStore(
    state => state.toggleCompositionGuideQuick
  );
  const showToast = useStudioThemeStore(state => state.showToast);

  const tokens = V3_THEMES[palette];
  const meta = V3_PALETTE_META[palette];

  return {
    palette,
    tokens,
    meta,
    isDark: tokens.isDark,
    cardShadow: getMachinedShadow(tokens.isDark),
    controlShadow: getControlShadow(tokens.isDark),
    prefGrid,
    prefHaptic,
    compositionGuide,
    compositionGuideVariant,
    setPalette,
    togglePref,
    setCompositionGuide,
    cycleCompositionGuideVariant,
    toggleCompositionGuideQuick,
    showToast
  };
}
