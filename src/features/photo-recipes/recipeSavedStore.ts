import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';

const RECIPE_SAVED_STORAGE_KEY = '@shotcoach/photo_recipe_saved_v1';

interface PersistedRecipeSavedPrefs {
  savedIds: string[];
}

interface RecipeSavedStore extends PersistedRecipeSavedPrefs {
  hydrated: boolean;
  hydrate: () => Promise<void>;
  toggleSaved: (recipeId: string) => boolean;
}

let hydratePromise: Promise<void> | null = null;
const pendingOps = new Map<string, boolean>();

function dedupeIds(ids: string[]): string[] {
  return Array.from(new Set(ids));
}

async function persistSavedIds(savedIds: string[]): Promise<void> {
  try {
    const payload: PersistedRecipeSavedPrefs = { savedIds };
    await AsyncStorage.setItem(RECIPE_SAVED_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Non-blocking storage fallback
  }
}

export const useRecipeSavedStore = create<RecipeSavedStore>((set, get) => ({
  savedIds: [],
  hydrated: false,

  hydrate: async () => {
    if (get().hydrated) return;
    if (hydratePromise) return hydratePromise;

    hydratePromise = (async () => {
      let persistedIds: string[] = [];
      try {
        const raw = await AsyncStorage.getItem(RECIPE_SAVED_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<PersistedRecipeSavedPrefs>;
          if (Array.isArray(parsed.savedIds)) {
            persistedIds = dedupeIds(
              parsed.savedIds.filter((id): id is string => typeof id === 'string')
            );
          }
        }
      } catch {
        // Fallback to defaults
      }

      const hadPending = pendingOps.size > 0;
      const mergedSet = new Set(persistedIds);
      pendingOps.forEach((shouldSave, recipeId) => {
        if (shouldSave) {
          mergedSet.add(recipeId);
        } else {
          mergedSet.delete(recipeId);
        }
      });
      pendingOps.clear();

      const merged = Array.from(mergedSet);
      set({
        savedIds: merged,
        hydrated: true
      });

      if (hadPending) {
        void persistSavedIds(merged);
      }
    })();

    try {
      await hydratePromise;
    } finally {
      hydratePromise = null;
    }
  },

  toggleSaved: recipeId => {
    const state = get();
    const exists = state.savedIds.includes(recipeId);
    const nextSaved = !exists;

    const nextSavedIds = exists
      ? state.savedIds.filter(id => id !== recipeId)
      : [...state.savedIds, recipeId];

    set({ savedIds: nextSavedIds });

    if (!state.hydrated) {
      pendingOps.set(recipeId, nextSaved);
      void get().hydrate();
    } else {
      void persistSavedIds(nextSavedIds);
    }

    return nextSaved;
  }
}));
