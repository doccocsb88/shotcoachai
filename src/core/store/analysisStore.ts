import { create } from 'zustand';

import { AnalysisResult, PickedPhoto } from '../../models/analysis';
import { CoachPreferences, DEFAULT_COACH_PREFERENCES } from '../../models/coachPreferences';
import { DEFAULT_PHOTO_AI_TOOL_ID, PhotoAiToolId } from '../../models/photoAiTool';
import {
  capHistory,
  deleteUnreferencedHistoryImages,
  loadHistoryWithMeta,
  persistHistory
} from '../../services/storage/historyStorage';

let hydratePromise: Promise<void> | null = null;
let persistQueue: Promise<void> = Promise.resolve();

function enqueuePersistHistory(results: AnalysisResult[]): Promise<void> {
  persistQueue = persistQueue
    .catch(() => undefined)
    .then(() => persistHistory(results));
  return persistQueue;
}

export type { CoachMode } from '../../models/coach';
export { DEFAULT_COACH_MODE } from '../../models/coach';

interface AnalysisStore {
  currentPhoto?: PickedPhoto;
  currentResult?: AnalysisResult;
  recentResults: AnalysisResult[];
  isAnalyzing: boolean;
  error?: string;
  historyLoaded: boolean;
  selectedPhotoAiTool: PhotoAiToolId;
  selectedPhotoAiInstruction?: string;
  coachPreferences: CoachPreferences;

  setCurrentPhoto: (photo: PickedPhoto) => void;
  replaceCurrentPhoto: (photo: PickedPhoto) => void;
  setAnalyzing: (value: boolean) => void;
  setCurrentResult: (result: AnalysisResult) => void;
  addRecentResult: (result: AnalysisResult) => Promise<void>;
  removeRecentResult: (analysisId: string) => Promise<void>;
  setRecentResults: (results: AnalysisResult[]) => void;
  hydrateHistory: () => Promise<void>;
  setError: (message?: string) => void;
  setSelectedPhotoAiTool: (toolId: PhotoAiToolId) => void;
  setSelectedPhotoAiEdit: (toolId: PhotoAiToolId, instruction?: string) => void;
  setSelectedPhotoAiInstruction: (instruction?: string) => void;
  clearCurrent: () => void;
  clearCurrentResult: () => void;
}

export const useAnalysisStore = create<AnalysisStore>((set, get) => ({
  recentResults: [],
  isAnalyzing: false,
  historyLoaded: false,
  selectedPhotoAiTool: DEFAULT_PHOTO_AI_TOOL_ID,
  coachPreferences: DEFAULT_COACH_PREFERENCES,

  setCurrentPhoto: photo =>
    set({
      currentPhoto: photo,
      error: undefined,
      selectedPhotoAiTool: DEFAULT_PHOTO_AI_TOOL_ID,
      selectedPhotoAiInstruction: undefined
    }),
  replaceCurrentPhoto: photo =>
    set({
      currentPhoto: photo,
      error: undefined
    }),
  setAnalyzing: value => set({ isAnalyzing: value }),
  setCurrentResult: result => set({ currentResult: result }),
  setRecentResults: results => set({ recentResults: results, historyLoaded: true }),
  addRecentResult: async result => {
    const existing = get().recentResults.filter(item => item.analysisId !== result.analysisId);
    const candidates = [result, ...existing];
    const next = capHistory(candidates);
    set({ recentResults: next });
    await enqueuePersistHistory(next);
    const evicted = candidates.filter(item => !next.includes(item));
    if (evicted.length > 0) {
      void deleteUnreferencedHistoryImages(evicted, [...next, get().currentResult]);
    }
  },
  removeRecentResult: async analysisId => {
    const all = get().recentResults;
    const next = all.filter(item => item.analysisId !== analysisId);
    set({ recentResults: next });
    await enqueuePersistHistory(next);
    void deleteUnreferencedHistoryImages(
      all.filter(item => item.analysisId === analysisId),
      [...next, get().currentResult]
    );
  },
  hydrateHistory: async () => {
    if (get().historyLoaded) return;
    if (hydratePromise) return hydratePromise;

    hydratePromise = (async () => {
      const { results, didMigrate } = await loadHistoryWithMeta();
      const inMemory = get().recentResults;
      let merged = results;
      let shouldPersist = didMigrate;

      if (inMemory.length > 0) {
        const inMemoryIds = new Set(inMemory.map(item => item.analysisId));
        merged = capHistory([...inMemory, ...results.filter(item => !inMemoryIds.has(item.analysisId))]);
        shouldPersist = true;
      }

      set({ recentResults: merged, historyLoaded: true });
      if (shouldPersist && merged.length > 0) {
        await enqueuePersistHistory(merged);
      }
    })().finally(() => {
      hydratePromise = null;
    });

    return hydratePromise;
  },
  setError: message => set({ error: message }),
  setSelectedPhotoAiTool: toolId => set({ selectedPhotoAiTool: toolId, selectedPhotoAiInstruction: undefined }),
  setSelectedPhotoAiEdit: (toolId, instruction) =>
    set({ selectedPhotoAiTool: toolId, selectedPhotoAiInstruction: instruction }),
  setSelectedPhotoAiInstruction: instruction => set({ selectedPhotoAiInstruction: instruction }),
  clearCurrent: () =>
    set({
      currentPhoto: undefined,
      currentResult: undefined,
      error: undefined,
      selectedPhotoAiTool: DEFAULT_PHOTO_AI_TOOL_ID,
      selectedPhotoAiInstruction: undefined
    }),
  clearCurrentResult: () =>
    set({
      currentResult: undefined,
      error: undefined
    })
}));
