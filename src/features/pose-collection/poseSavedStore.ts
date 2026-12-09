import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';

const POSE_SAVED_STORAGE_KEY = '@shotcoach/pose_collection_prefs_v1';

export type PoseCollectionLayoutMode = 'grid' | 'list';

interface PersistedPoseCollectionPrefs {
  savedIds: string[];
  layoutMode: PoseCollectionLayoutMode;
  showGuides: boolean;
}

interface PoseSavedStore extends PersistedPoseCollectionPrefs {
  hydrated: boolean;
  hydrate: () => Promise<void>;
  toggleSaved: (collectionId: string) => void;
  setLayoutMode: (mode: PoseCollectionLayoutMode) => void;
  toggleShowGuides: () => void;
}

function isValidLayoutMode(value: unknown): value is PoseCollectionLayoutMode {
  return value === 'grid' || value === 'list';
}

async function persistPrefs(prefs: PersistedPoseCollectionPrefs): Promise<void> {
  try {
    await AsyncStorage.setItem(POSE_SAVED_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Non-blocking storage fallback
  }
}

export const usePoseSavedStore = create<PoseSavedStore>((set, get) => ({
  savedIds: [],
  layoutMode: 'grid',
  showGuides: false,
  hydrated: false,

  hydrate: async () => {
    if (get().hydrated) return;
    try {
      const raw = await AsyncStorage.getItem(POSE_SAVED_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<PersistedPoseCollectionPrefs>;
        set({
          savedIds: Array.isArray(parsed.savedIds)
            ? parsed.savedIds.filter((id): id is string => typeof id === 'string')
            : [],
          layoutMode: isValidLayoutMode(parsed.layoutMode) ? parsed.layoutMode : 'grid',
          showGuides: typeof parsed.showGuides === 'boolean' ? parsed.showGuides : false,
          hydrated: true
        });
        return;
      }
    } catch {
      // Fallback to defaults
    }
    set({ hydrated: true });
  },

  toggleSaved: collectionId => {
    const state = get();
    const exists = state.savedIds.includes(collectionId);
    const nextSavedIds = exists
      ? state.savedIds.filter(id => id !== collectionId)
      : [...state.savedIds, collectionId];

    set({ savedIds: nextSavedIds });
    void persistPrefs({
      savedIds: nextSavedIds,
      layoutMode: state.layoutMode,
      showGuides: state.showGuides
    });
  },

  setLayoutMode: mode => {
    const state = get();
    if (state.layoutMode === mode) return;
    set({ layoutMode: mode });
    void persistPrefs({
      savedIds: state.savedIds,
      layoutMode: mode,
      showGuides: state.showGuides
    });
  },

  toggleShowGuides: () => {
    const state = get();
    const nextShowGuides = !state.showGuides;
    set({ showGuides: nextShowGuides });
    void persistPrefs({
      savedIds: state.savedIds,
      layoutMode: state.layoutMode,
      showGuides: nextShowGuides
    });
  }
}));
