import { useEffect, useMemo, useState } from 'react';

import { AnalysisResult } from '../../models/analysis';
import { recommendPosesWithBackend } from '../../services/api/shotCoachBackendService';
import {
  PoseRecommendationEngineSource,
  RecommendedPoseItem,
  recommendPosesLocally
} from '../../services/coach/poseRecommendationEngine';

interface CachedRecommendationEntry {
  items: RecommendedPoseItem[];
  source: PoseRecommendationEngineSource;
}

const recommendationCache = new Map<string, CachedRecommendationEntry>();

function getCacheKey(result: AnalysisResult, limit: number): string {
  return `${result.analysisId}::${result.originalImageUri}::${limit}`;
}

export function usePoseRecommendations(
  result: AnalysisResult,
  options: { enabled?: boolean; limit?: number } = {}
): {
  recommendations: RecommendedPoseItem[];
  isRefreshing: boolean;
  source: PoseRecommendationEngineSource;
} {
  const enabled = options.enabled ?? true;
  const limit = options.limit ?? 3;
  const cacheKey = getCacheKey(result, limit);

  const initialEntry = useMemo<CachedRecommendationEntry>(() => {
    if (!enabled) {
      return { items: [], source: 'local' };
    }
    const cached = recommendationCache.get(cacheKey);
    if (cached) {
      return cached;
    }
    return {
      items: recommendPosesLocally(result, limit),
      source: 'local'
    };
  }, [cacheKey, enabled, limit, result]);

  const [entry, setEntry] = useState<CachedRecommendationEntry>(initialEntry);
  const [isRefreshing, setIsRefreshing] = useState(false);

  useEffect(() => {
    setEntry(initialEntry);
  }, [initialEntry]);

  useEffect(() => {
    if (!enabled || !result.originalImageUri) {
      setIsRefreshing(false);
      return;
    }

    const cached = recommendationCache.get(cacheKey);
    if (cached?.source === 'api') {
      setEntry(cached);
      setIsRefreshing(false);
      return;
    }

    const abortController = new AbortController();
    let active = true;
    setIsRefreshing(true);

    void recommendPosesWithBackend({
      result,
      limit,
      signal: abortController.signal
    })
      .then(next => {
        if (!active || abortController.signal.aborted) return;
        recommendationCache.set(cacheKey, next);
        setEntry(next);
      })
      .catch(() => {
        // recommendPosesWithBackend only rejects on abort; keep local recommendations.
      })
      .finally(() => {
        if (active) {
          setIsRefreshing(false);
        }
      });

    return () => {
      active = false;
      abortController.abort();
    };
  }, [cacheKey, enabled, limit, result]);

  return {
    recommendations: entry.items,
    isRefreshing,
    source: entry.source
  };
}
