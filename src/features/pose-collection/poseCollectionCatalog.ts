import { useSyncExternalStore } from 'react';
import { ImageSourcePropType } from 'react-native';

import { Pose, PoseAsset, PoseSubjectCount } from '../../models/pose';
import { poseAssetMap } from './generated/poseAssetMap';
import { POSE_COLLECTIONS } from './generated/poseCollectionsData';
import { PoseCollection, PoseCollectionEntry } from './poseCollectionTypes';
import { prefetchCatalogTier1 } from './poseImageCache';
import {
  CachedRemotePoseCatalog,
  fetchRemotePoseCatalog,
  loadCachedRemotePoseCatalog,
  saveCachedRemotePoseCatalog
} from './remotePoseCatalog';

export interface HydratedPoseCollection extends Omit<PoseCollection, 'coverImageKey' | 'poses'> {
  coverImage: PoseAsset;
  poses: Pose[];
}

export interface PoseCatalogSnapshot {
  collections: HydratedPoseCollection[];
  poses: Pose[];
  kindLabels: Record<string, string>;
  isRefreshing: boolean;
  lastUpdatedAt: string | null;
  source: 'bundled' | 'cache' | 'remote';
}

export const DEFAULT_KIND_LABELS: Record<string, string> = {
  travel: 'Travel',
  cafe: 'Café',
  night: 'Night',
  indoor: 'Indoor',
  men: 'Men',
  seasonal: 'Seasonal',
  girl: 'Solo',
  couple: 'Couple',
  other: 'Mixed'
};

const REFRESH_TTL_MS = 5 * 60 * 1000;

function resolveAsset(assetKey: string): ImageSourcePropType {
  return poseAssetMap[assetKey] ?? { uri: assetKey };
}

function toPoseAsset(assetKey: string): PoseAsset {
  return {
    assetKey,
    source: resolveAsset(assetKey)
  };
}

/** The live R2 catalog and cached copies of it may still label groups as 1 person. */
function getSubjectCount(entry: PoseCollectionEntry): PoseSubjectCount {
  const people = entry.rawMetadata?.people as { count?: number } | undefined;
  const count = people?.count ?? 0;
  if (count <= 2) return entry.subjectCount;
  return count === 3 ? 3 : 'group';
}

function hydratePose(entry: PoseCollectionEntry): Pose {
  return {
    id: entry.id,
    title: entry.title,
    subtitle: entry.subtitle,
    primaryLocation: entry.primaryLocation,
    subjectCount: getSubjectCount(entry),
    ageApplicability: entry.ageApplicability,
    subjectTypes: entry.subjectTypes,
    styles: entry.styles,
    framing: entry.framing,
    bodyPosition: entry.bodyPosition,
    cameraAngle: entry.cameraAngle,
    howToPose: entry.howToPose,
    cameraGuidance: entry.cameraGuidance,
    browsingImage: toPoseAsset(entry.browsingImageKey),
    overlayImage: toPoseAsset(entry.overlayImageKey),
    searchTerms: entry.searchTerms,
    isFeatured: entry.isFeatured,
    sortOrder: entry.sortOrder,
    status: entry.status,
    collectionId: entry.collectionId,
    poseId: entry.poseId,
    difficulty: entry.difficulty,
    sceneCategory: entry.sceneCategory,
    mood: entry.mood,
    rawMetadata: entry.rawMetadata
  };
}

function hydrateCollection(collection: PoseCollection): HydratedPoseCollection {
  return {
    id: collection.id,
    title: collection.title,
    kind: collection.kind,
    subtitle: collection.subtitle,
    poseCount: collection.poseCount,
    sortOrder: collection.sortOrder,
    coverImage: toPoseAsset(collection.coverImageKey),
    poses: collection.poses.map(hydratePose)
  };
}

const LOCAL_BUNDLED_COLLECTIONS = POSE_COLLECTIONS.filter(
  collection => !/^https?:\/\//i.test(collection.coverImageKey)
);

const INITIAL_HYDRATED_COLLECTIONS = POSE_COLLECTIONS.map(hydrateCollection).sort(
  (a, b) => a.sortOrder - b.sortOrder
);

let snapshot: PoseCatalogSnapshot = {
  collections: INITIAL_HYDRATED_COLLECTIONS,
  poses: INITIAL_HYDRATED_COLLECTIONS.flatMap(collection => collection.poses),
  kindLabels: { ...DEFAULT_KIND_LABELS },
  isRefreshing: false,
  lastUpdatedAt: null,
  source: 'bundled'
};

const listeners = new Set<() => void>();
let cacheHydrationPromise: Promise<void> | null = null;
let cachedCatalogState: CachedRemotePoseCatalog | null = null;
let cachedEtag: string | undefined;
let lastFetchedAt = 0;
let inFlightRefresh: Promise<boolean> | null = null;

function notifyListeners(): void {
  for (const listener of listeners) {
    listener();
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): PoseCatalogSnapshot {
  return snapshot;
}

export function mergeWithLocalBundledCollections(
  remoteCollections: PoseCollection[]
): HydratedPoseCollection[] {
  const byId = new Map<string, PoseCollection>();
  for (const localCol of LOCAL_BUNDLED_COLLECTIONS) {
    byId.set(localCol.id, localCol);
  }
  for (const remoteCol of remoteCollections) {
    byId.set(remoteCol.id, remoteCol);
  }
  return Array.from(byId.values())
    .map(hydrateCollection)
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

function applyRemoteCatalog(
  remoteCollections: PoseCollection[],
  remoteKindLabels: Record<string, string>,
  updatedAt: string | undefined,
  source: 'cache' | 'remote'
): void {
  const mergedCollections = mergeWithLocalBundledCollections(remoteCollections);
  snapshot = {
    ...snapshot,
    collections: mergedCollections,
    poses: mergedCollections.flatMap(collection => collection.poses),
    kindLabels: { ...DEFAULT_KIND_LABELS, ...remoteKindLabels },
    lastUpdatedAt: updatedAt ?? snapshot.lastUpdatedAt,
    source
  };
  notifyListeners();
  if (source === 'remote') {
    void prefetchCatalogTier1(snapshot.collections);
  }
}

export function formatPoseKindLabel(
  kind: string,
  kindLabels: Record<string, string> = snapshot.kindLabels
): string {
  const mapped = kindLabels[kind] ?? DEFAULT_KIND_LABELS[kind];
  if (mapped) return mapped;
  return String(kind)
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, letter => letter.toUpperCase());
}

export function getPoseKindLabel(kind: string): string {
  return formatPoseKindLabel(kind, snapshot.kindLabels);
}

export async function hydratePoseCatalogFromCache(): Promise<void> {
  if (cacheHydrationPromise) {
    return cacheHydrationPromise;
  }

  cacheHydrationPromise = (async () => {
    const cached = await loadCachedRemotePoseCatalog();
    if (cached) {
      cachedCatalogState = cached;
      cachedEtag = cached.etag;
      lastFetchedAt = cached.fetchedAt;

      if (snapshot.source === 'bundled') {
        applyRemoteCatalog(cached.collections, cached.kindLabels, cached.updatedAt, 'cache');
      }
    }

    void prefetchCatalogTier1(snapshot.collections);
  })();

  return cacheHydrationPromise;
}

export async function refreshRemotePoseCatalog(force = false): Promise<boolean> {
  await hydratePoseCatalogFromCache();

  if (!force && Date.now() - lastFetchedAt < REFRESH_TTL_MS) {
    return false;
  }

  if (inFlightRefresh) {
    return inFlightRefresh;
  }

  inFlightRefresh = (async () => {
    snapshot = { ...snapshot, isRefreshing: true };
    notifyListeners();

    try {
      const result = await fetchRemotePoseCatalog({
        etag: force ? undefined : cachedEtag,
        force
      });

      if (result.status === 'updated') {
        cachedCatalogState = result.data;
        cachedEtag = result.data.etag;
        lastFetchedAt = result.data.fetchedAt;
        applyRemoteCatalog(
          result.data.collections,
          result.data.kindLabels,
          result.data.updatedAt,
          'remote'
        );
        await saveCachedRemotePoseCatalog(result.data);
        return true;
      }

      if (result.status === 'not_modified') {
        lastFetchedAt = result.fetchedAt;
        if (cachedCatalogState) {
          cachedCatalogState = { ...cachedCatalogState, fetchedAt: result.fetchedAt };
          await saveCachedRemotePoseCatalog(cachedCatalogState);
        }
        return false;
      }

      return false;
    } finally {
      snapshot = { ...snapshot, isRefreshing: false };
      notifyListeners();
      inFlightRefresh = null;
    }
  })();

  return inFlightRefresh;
}

export function usePoseCatalog(): PoseCatalogSnapshot & {
  refresh: (force?: boolean) => Promise<boolean>;
} {
  const current = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  return {
    ...current,
    refresh: refreshRemotePoseCatalog
  };
}

export function getAllCollections(): HydratedPoseCollection[] {
  return snapshot.collections;
}

export function getCollectionById(collectionId: string): HydratedPoseCollection | undefined {
  return snapshot.collections.find(collection => collection.id === collectionId);
}

export function getAllPoses(): Pose[] {
  return snapshot.poses;
}

export function getPoseById(poseId: string): Pose | undefined {
  return snapshot.poses.find(pose => pose.id === poseId);
}

export function getPosesForCollection(collectionId: string): Pose[] {
  return getCollectionById(collectionId)?.poses ?? [];
}

export function getPoseIndexInCollection(
  pose: Pick<Pose, 'id' | 'collectionId'>
): number | undefined {
  if (pose.collectionId) {
    const collection = getCollectionById(pose.collectionId);
    if (collection) {
      const idx = collection.poses.findIndex(entry => entry.id === pose.id);
      if (idx >= 0) return idx;
    }
  }
  for (const collection of snapshot.collections) {
    const idx = collection.poses.findIndex(entry => entry.id === pose.id);
    if (idx >= 0) return idx;
  }
  return undefined;
}

export function getCollectionTitle(collectionId: string): string {
  return getCollectionById(collectionId)?.title ?? collectionId;
}

export function getPoseCountLabel(count: number): string {
  return count === 1 ? '1 pose' : `${count} poses`;
}

export function getCollectionSceneLabel(subtitle: string): string {
  return subtitle
    .replace(/^\s*\d+\s+poses?\s*(?:[·•|–—-]\s*)?/i, '')
    .trim();
}

export function formatCollectionSubtitle(poseCount: number, subtitle: string): string {
  const cleanedSubtitle = getCollectionSceneLabel(subtitle);
  const countLabel = getPoseCountLabel(poseCount);
  return cleanedSubtitle ? `${countLabel} · ${cleanedSubtitle}` : countLabel;
}
