import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';

import {
  getMachinedShadow,
  V3_PALETTE_META,
  V3_THEMES,
  type V3PaletteId,
  type V3ThemeTokens
} from '../../constants/theme';

const STUDIO_PREFS_STORAGE_KEY = '@shotcoach/v3_studio_prefs_v1';

export type OpticalPrefKey = 'prefGrid' | 'prefHaptic' | 'prefVoice';

interface PersistedStudioPrefs {
  palette: V3PaletteId;
  prefGrid: boolean;
  prefHaptic: boolean;
  prefVoice: boolean;
}

interface StudioThemeStore extends PersistedStudioPrefs {
  hydrated: boolean;
  toastMessage: string | null;
  toastKey: number;
  hydrateStudioPrefs: () => Promise<void>;
  setPalette: (palette: V3PaletteId) => Promise<void>;
  togglePref: (key: OpticalPrefKey) => Promise<void>;
  showToast: (message: string) => void;
  clearToast: () => void;
}

function isValidPalette(value: unknown): value is V3PaletteId {
  return (
    value === 'silver_cobalt' ||
    value === 'pewter_crimson' ||
    value === 'gunmetal_cyan' ||
    value === 'carbon_emerald'
  );
}

async function saveStudioPrefs(prefs: PersistedStudioPrefs): Promise<void> {
  try {
    await AsyncStorage.setItem(STUDIO_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Non-blocking storage fallback
  }
}

let toastTimeoutId: ReturnType<typeof setTimeout> | null = null;

export const useStudioThemeStore = create<StudioThemeStore>((set, get) => ({
  palette: 'silver_cobalt',
  prefGrid: true,
  prefHaptic: true,
  prefVoice: false,
  hydrated: false,
  toastMessage: null,
  toastKey: 0,

  hydrateStudioPrefs: async () => {
    if (get().hydrated) return;
    try {
      const raw = await AsyncStorage.getItem(STUDIO_PREFS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<PersistedStudioPrefs>;
        set({
          palette: isValidPalette(parsed.palette) ? parsed.palette : 'silver_cobalt',
          prefGrid: typeof parsed.prefGrid === 'boolean' ? parsed.prefGrid : true,
          prefHaptic: typeof parsed.prefHaptic === 'boolean' ? parsed.prefHaptic : true,
          prefVoice: typeof parsed.prefVoice === 'boolean' ? parsed.prefVoice : false,
          hydrated: true
        });
        return;
      }
    } catch {
      // Fallback to defaults
    }
    set({ hydrated: true });
  },

  setPalette: async palette => {
    const state = get();
    set({ palette });
    await saveStudioPrefs({
      palette,
      prefGrid: state.prefGrid,
      prefHaptic: state.prefHaptic,
      prefVoice: state.prefVoice
    });
  },

  togglePref: async key => {
    const state = get();
    const nextVal = !state[key];
    const nextPrefs: PersistedStudioPrefs = {
      palette: state.palette,
      prefGrid: key === 'prefGrid' ? nextVal : state.prefGrid,
      prefHaptic: key === 'prefHaptic' ? nextVal : state.prefHaptic,
      prefVoice: key === 'prefVoice' ? nextVal : state.prefVoice
    };
    set({ [key]: nextVal } as Partial<StudioThemeStore>);
    await saveStudioPrefs(nextPrefs);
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
  prefGrid: boolean;
  prefHaptic: boolean;
  prefVoice: boolean;
  setPalette: (palette: V3PaletteId) => Promise<void>;
  togglePref: (key: OpticalPrefKey) => Promise<void>;
  showToast: (message: string) => void;
} {
  const palette = useStudioThemeStore(state => state.palette);
  const prefGrid = useStudioThemeStore(state => state.prefGrid);
  const prefHaptic = useStudioThemeStore(state => state.prefHaptic);
  const prefVoice = useStudioThemeStore(state => state.prefVoice);
  const setPalette = useStudioThemeStore(state => state.setPalette);
  const togglePref = useStudioThemeStore(state => state.togglePref);
  const showToast = useStudioThemeStore(state => state.showToast);

  const tokens = V3_THEMES[palette];
  const meta = V3_PALETTE_META[palette];

  return {
    palette,
    tokens,
    meta,
    isDark: tokens.isDark,
    cardShadow: getMachinedShadow(tokens.isDark),
    prefGrid,
    prefHaptic,
    prefVoice,
    setPalette,
    togglePref,
    showToast
  };
}
