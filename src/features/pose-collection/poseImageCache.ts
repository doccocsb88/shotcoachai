import { Image as ExpoImage } from 'expo-image';

import type { Pose } from '../../models/pose';
import type { HydratedPoseCollection } from './poseCollectionCatalog';

const DEFAULT_BATCH_SIZE = 6;
const MAX_TIER1_OUTLINES = 90;

const prefetchedUrls = new Set<string>();
const inFlightUrls = new Set<string>();

export function isRemotePoseUrl(assetKey?: string | null): boolean {
  return typeof assetKey === 'string' && /^https?:\/\//i.test(assetKey);
}

export async function prefetchPoseUrls(
  urls: Array<string | undefined | null>,
  batchSize = DEFAULT_BATCH_SIZE
): Promise<void> {
  const pending: string[] = [];
  const seen = new Set<string>();

  for (const url of urls) {
    if (!url || !isRemotePoseUrl(url)) continue;
    if (seen.has(url) || prefetchedUrls.has(url) || inFlightUrls.has(url)) continue;
    seen.add(url);
    pending.push(url);
  }

  if (pending.length === 0) return;

  const size = Math.max(1, batchSize);
  for (let i = 0; i < pending.length; i += size) {
    const batch = pending.slice(i, i + size);
    for (const url of batch) {
      inFlightUrls.add(url);
    }

    try {
      const ok = await ExpoImage.prefetch(batch, 'disk');
      if (ok) {
        for (const url of batch) {
          prefetchedUrls.add(url);
        }
      }
    } catch {
      // Ignore network/cache errors so failed URLs can retry later.
    } finally {
      for (const url of batch) {
        inFlightUrls.delete(url);
      }
    }
  }
}

export async function prefetchCatalogTier1(
  collections: HydratedPoseCollection[]
): Promise<void> {
  const stageA: Array<string | undefined> = [];
  const stageB: Array<string | undefined> = [];

  for (const collection of collections) {
    if (isRemotePoseUrl(collection.coverImage.assetKey)) {
      stageA.push(collection.coverImage.assetKey);
    }
    const firstOutlineKey = collection.poses.find(pose => pose.overlayImage)?.overlayImage?.assetKey;
    if (isRemotePoseUrl(firstOutlineKey)) {
      stageA.push(firstOutlineKey);
    }
  }

  await prefetchPoseUrls(stageA);

  for (const collection of collections) {
    for (const pose of collection.poses) {
      if (stageB.length >= MAX_TIER1_OUTLINES) break;
      const outlineKey = pose.overlayImage?.assetKey;
      if (isRemotePoseUrl(outlineKey)) {
        stageB.push(outlineKey);
      }
    }
    if (stageB.length >= MAX_TIER1_OUTLINES) break;
  }

  await prefetchPoseUrls(stageB);
}

export async function prefetchCollectionPoses(poses: Pose[]): Promise<void> {
  const overlayUrls: Array<string | undefined> = [];
  const photoUrls: string[] = [];

  for (const pose of poses) {
    if (isRemotePoseUrl(pose.overlayImage?.assetKey)) {
      overlayUrls.push(pose.overlayImage?.assetKey);
    }
    if (isRemotePoseUrl(pose.browsingImage.assetKey)) {
      photoUrls.push(pose.browsingImage.assetKey);
    }
  }

  await prefetchPoseUrls([...overlayUrls, ...photoUrls]);
}
