import AsyncStorage from '@react-native-async-storage/async-storage';

import type { PoseCollection, PoseCollectionEntry } from './poseCollectionTypes';

export const REMOTE_POSE_CATALOG_URL =
  process.env.EXPO_PUBLIC_POSE_CATALOG_URL?.trim() ||
  'https://pub-5faada1994af4a61a353a0bb759ae470.r2.dev/pose-collection/catalog.json';

const STORAGE_KEY = '@shotcoach/remote_pose_catalog_v1';
const FETCH_TIMEOUT_MS = 8000;

export interface RemotePoseCatalogPayload {
  schemaVersion: 1;
  updatedAt?: string;
  kindLabels?: Record<string, string>;
  collections: PoseCollection[];
}

export interface CachedRemotePoseCatalog {
  etag?: string;
  fetchedAt: number;
  updatedAt?: string;
  kindLabels: Record<string, string>;
  collections: PoseCollection[];
}

export type RemoteCatalogFetchResult =
  | { status: 'updated'; data: CachedRemotePoseCatalog }
  | { status: 'not_modified'; fetchedAt: number }
  | { status: 'error'; error: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isValidImageKey(key: unknown): key is string {
  if (!isNonEmptyString(key)) return false;
  return key.startsWith('https://') || key.startsWith('assets/');
}

function isValidPoseEntry(raw: unknown): raw is PoseCollectionEntry {
  if (!isRecord(raw)) return false;
  if (!isNonEmptyString(raw.id)) return false;
  if (!isNonEmptyString(raw.title)) return false;
  if (!isValidImageKey(raw.browsingImageKey)) return false;
  if (!isValidImageKey(raw.overlayImageKey)) return false;
  if (!isNonEmptyString(raw.primaryLocation)) return false;
  if (raw.subjectCount !== 1 && raw.subjectCount !== 2 && raw.subjectCount !== 3 && raw.subjectCount !== 'group') {
    return false;
  }
  if (raw.status !== 'published' && raw.status !== 'draft') return false;
  return true;
}

export function validateRemoteCatalogPayload(
  raw: unknown
): { collections: PoseCollection[]; kindLabels: Record<string, string>; updatedAt?: string } | null {
  if (!isRecord(raw)) return null;
  if (raw.schemaVersion !== 1) return null;
  if (!Array.isArray(raw.collections)) return null;

  const validCollections: PoseCollection[] = [];
  for (const item of raw.collections) {
    if (!isRecord(item)) continue;
    if (!isNonEmptyString(item.id)) continue;
    if (!isNonEmptyString(item.title)) continue;
    if (!isNonEmptyString(item.kind)) continue;
    if (typeof item.subtitle !== 'string') continue;
    if (!isValidImageKey(item.coverImageKey)) continue;
    if (!Array.isArray(item.poses)) continue;

    const validPoses = item.poses.filter(isValidPoseEntry);
    if (validPoses.length === 0) continue;

    validCollections.push({
      ...(item as unknown as PoseCollection),
      poseCount: validPoses.length,
      sortOrder: typeof item.sortOrder === 'number' && Number.isFinite(item.sortOrder) ? item.sortOrder : 0,
      poses: validPoses
    });
  }

  if (validCollections.length === 0) return null;

  const kindLabels: Record<string, string> = {};
  if (isRecord(raw.kindLabels)) {
    for (const [key, value] of Object.entries(raw.kindLabels)) {
      if (isNonEmptyString(key) && isNonEmptyString(value)) {
        kindLabels[key] = value.trim();
      }
    }
  }

  return {
    collections: validCollections,
    kindLabels,
    updatedAt: isNonEmptyString(raw.updatedAt) ? raw.updatedAt : undefined
  };
}

export async function loadCachedRemotePoseCatalog(): Promise<CachedRemotePoseCatalog | null> {
  try {
    const rawJson = await AsyncStorage.getItem(STORAGE_KEY);
    if (!rawJson) return null;
    const parsed: unknown = JSON.parse(rawJson);
    if (!isRecord(parsed)) return null;

    const validated = validateRemoteCatalogPayload({
      schemaVersion: 1,
      updatedAt: parsed.updatedAt,
      kindLabels: parsed.kindLabels,
      collections: parsed.collections
    });
    if (!validated) return null;

    return {
      etag: isNonEmptyString(parsed.etag) ? parsed.etag : undefined,
      fetchedAt: typeof parsed.fetchedAt === 'number' && Number.isFinite(parsed.fetchedAt) ? parsed.fetchedAt : 0,
      updatedAt: validated.updatedAt,
      kindLabels: validated.kindLabels,
      collections: validated.collections
    };
  } catch {
    return null;
  }
}

export async function saveCachedRemotePoseCatalog(data: CachedRemotePoseCatalog): Promise<void> {
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore persistence errors; in-memory state remains active.
  }
}

export async function fetchRemotePoseCatalog(options?: {
  etag?: string;
  force?: boolean;
  timeoutMs?: number;
}): Promise<RemoteCatalogFetchResult> {
  const timeoutMs = options?.timeoutMs ?? FETCH_TIMEOUT_MS;
  const force = options?.force === true;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const url = force
      ? `${REMOTE_POSE_CATALOG_URL}${REMOTE_POSE_CATALOG_URL.includes('?') ? '&' : '?'}t=${Date.now()}`
      : REMOTE_POSE_CATALOG_URL;

    const headers: Record<string, string> = {
      Accept: 'application/json',
      'Cache-Control': 'no-cache'
    };
    if (!force && options?.etag) {
      headers['If-None-Match'] = options.etag;
    }

    const response = await fetch(url, {
      method: 'GET',
      headers,
      signal: controller.signal
    });

    if (response.status === 304) {
      return { status: 'not_modified', fetchedAt: Date.now() };
    }

    if (!response.ok) {
      return { status: 'error', error: `HTTP ${response.status}` };
    }

    const rawPayload: unknown = await response.json();
    const validated = validateRemoteCatalogPayload(rawPayload);
    if (!validated) {
      return { status: 'error', error: 'Invalid remote pose catalog payload' };
    }

    return {
      status: 'updated',
      data: {
        etag: response.headers.get('etag') ?? undefined,
        fetchedAt: Date.now(),
        updatedAt: validated.updatedAt,
        kindLabels: validated.kindLabels,
        collections: validated.collections
      }
    };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Failed to fetch remote pose catalog';
    return { status: 'error', error: message };
  } finally {
    clearTimeout(timeoutId);
  }
}
