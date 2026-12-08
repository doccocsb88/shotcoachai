import AsyncStorage from '@react-native-async-storage/async-storage';

const FAVORITE_POSES_STORAGE_KEY = '@shotcoach/favorite_pose_ids';

type Listener = (ids: string[]) => void;

let cachedIds: string[] = [];
let hydrated = false;
let hydratePromise: Promise<string[]> | null = null;
const listeners = new Set<Listener>();

function notifyListeners() {
  const snapshot = [...cachedIds];
  listeners.forEach(listener => listener(snapshot));
}

export async function hydrateFavoritePoseIds(): Promise<string[]> {
  if (hydrated) {
    return [...cachedIds];
  }
  if (hydratePromise) {
    return hydratePromise;
  }

  hydratePromise = (async () => {
    try {
      const raw = await AsyncStorage.getItem(FAVORITE_POSES_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          cachedIds = parsed.filter((item): item is string => typeof item === 'string');
        }
      }
    } catch {
      // Keep empty list on corrupted storage
    } finally {
      hydrated = true;
      hydratePromise = null;
      notifyListeners();
    }
    return [...cachedIds];
  })();

  return hydratePromise;
}

export function getFavoritePoseIds(): string[] {
  return [...cachedIds];
}

export function isPoseFavorited(poseId: string): boolean {
  return cachedIds.includes(poseId);
}

export async function toggleFavoritePoseId(poseId: string): Promise<boolean> {
  await hydrateFavoritePoseIds();
  const exists = cachedIds.includes(poseId);
  cachedIds = exists ? cachedIds.filter(id => id !== poseId) : [poseId, ...cachedIds];
  notifyListeners();

  try {
    await AsyncStorage.setItem(FAVORITE_POSES_STORAGE_KEY, JSON.stringify(cachedIds));
  } catch {
    // Keep optimistic in-memory state if AsyncStorage write fails
  }

  return !exists;
}

export function subscribeFavoritePoseIds(listener: Listener): () => void {
  listeners.add(listener);
  listener([...cachedIds]);
  return () => {
    listeners.delete(listener);
  };
}
