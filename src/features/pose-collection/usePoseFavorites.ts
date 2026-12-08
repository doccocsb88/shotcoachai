import { useCallback, useEffect, useMemo, useState } from 'react';

import {
  getFavoritePoseIds,
  hydrateFavoritePoseIds,
  subscribeFavoritePoseIds,
  toggleFavoritePoseId
} from '../../services/storage/poseFavoritesStorage';

export function usePoseFavorites() {
  const [favoriteIds, setFavoriteIds] = useState<string[]>(getFavoritePoseIds);

  useEffect(() => {
    const unsubscribe = subscribeFavoritePoseIds(setFavoriteIds);
    void hydrateFavoritePoseIds();
    return unsubscribe;
  }, []);

  const favoriteSet = useMemo(() => new Set(favoriteIds), [favoriteIds]);

  const isFavorite = useCallback(
    (poseId: string) => favoriteSet.has(poseId),
    [favoriteSet]
  );

  const toggleFavorite = useCallback(async (poseId: string) => {
    return toggleFavoritePoseId(poseId);
  }, []);

  return {
    favoriteIds,
    favoriteSet,
    isFavorite,
    toggleFavorite,
    count: favoriteIds.length
  };
}
