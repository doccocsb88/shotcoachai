import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const MOBILE_ROOT = path.resolve(__dirname, '../..');
export const ASSETS_COLLECTIONS_DIR = path.join(MOBILE_ROOT, 'assets/pose-collection/collections');

function readDotEnvValue(key) {
  const envPath = path.join(MOBILE_ROOT, '.env');
  if (!fs.existsSync(envPath)) return null;
  const raw = fs.readFileSync(envPath, 'utf8');
  const pattern = new RegExp(`^\\s*${key}\\s*=\\s*(.+?)\\s*$`);
  for (const line of raw.split(/\r?\n/)) {
    const match = line.match(pattern);
    if (match) {
      return match[1].replace(/^["']|["']$/g, '').trim();
    }
  }
  return null;
}

export function resolveR2PoseRoot() {
  const configured =
    process.env.POSE_R2_ASSETS_DIR?.trim() || readDotEnvValue('POSE_R2_ASSETS_DIR');
  if (configured) {
    return path.isAbsolute(configured) ? configured : path.resolve(MOBILE_ROOT, configured);
  }
  return path.resolve(MOBILE_ROOT, '../shotcoachai-r2-assets/pose-collection');
}

export const R2_POSE_ROOT = resolveR2PoseRoot();
export const R2_COLLECTIONS_DIR = path.join(R2_POSE_ROOT, 'collections');
export const R2_MANIFEST_PATH = path.join(R2_POSE_ROOT, 'catalog.json');

export const DEFAULT_KIND_LABELS = {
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

export function loadR2PublicBaseUrl() {
  if (process.env.R2_PUBLIC_URL) {
    return process.env.R2_PUBLIC_URL.replace(/\/+$/, '');
  }
  const fromEnv = readDotEnvValue('R2_PUBLIC_URL');
  if (fromEnv) {
    return fromEnv.replace(/\/+$/, '');
  }
  return 'https://pub-5faada1994af4a61a353a0bb759ae470.r2.dev';
}

const SCENE_TO_LOCATION = {
  beach: 'beach',
  park: 'nature',
  nature: 'nature',
  cafe: 'cafe',
  coffee: 'cafe',
  coffee_shop: 'cafe',
  restaurant: 'cafe',
  bar: 'cafe',
  bakery: 'cafe',
  dinner: 'cafe',
  patio: 'cafe',
  store: 'stores',
  shop: 'stores',
  bookstore: 'stores',
  museum: 'stores',
  gallery: 'stores',
  library: 'stores',
  indoor: 'stores',
  home: 'stores',
  room: 'stores',
  window_seat: 'stores',
  apartment: 'stores',
  living_room: 'stores',
  bedroom: 'stores',
  street: 'street',
  urban: 'street',
  urban_outdoor: 'street',
  bridge: 'street',
  city: 'street',
  christmas: 'street',
  holiday: 'street',
  night: 'street',
  staircase: 'street',
  stairs: 'street'
};

const MOOD_TO_STYLE = {
  playful: 'playful',
  cheerful: 'playful',
  cute: 'playful',
  romantic: 'romantic',
  warm: 'romantic',
  casual: 'casual',
  candid: 'candid',
  elegant: 'elegant',
  editorial: 'editorial',
  minimal: 'minimal',
  relaxed: 'casual',
  whimsical: 'playful',
  joyful: 'playful',
  happy: 'playful',
  friendly: 'casual',
  confident: 'editorial',
  pensive: 'candid',
  dreamy: 'candid',
  active: 'playful',
  energetic: 'playful'
};

const SHOT_TYPE_TO_FRAMING = {
  close_up: 'close_up',
  medium_shot: 'half_body',
  half_body: 'half_body',
  three_quarter: 'three_quarter',
  full_body: 'full_body'
};

const CAMERA_ANGLE_MAP = {
  eye_level: 'eye_level',
  low_angle: 'low_angle',
  slightly_low_angle: 'low_angle',
  high_angle: 'high_angle',
  side_angle: 'side_angle',
  over_shoulder: 'over_shoulder'
};

const PRIMARY_TO_BODY = {
  standing: 'standing',
  sitting: 'sitting',
  walking: 'walking',
  leaning: 'leaning',
  lying: 'lying',
  crouching: 'action',
  squatting: 'action'
};

export function capitalize(value) {
  return value.replace(/\b\w/g, letter => letter.toUpperCase());
}

function mapLocation(sceneCategory) {
  const normalized = (sceneCategory ?? '').toLowerCase();
  if (SCENE_TO_LOCATION[normalized]) return SCENE_TO_LOCATION[normalized];
  for (const [key, value] of Object.entries(SCENE_TO_LOCATION)) {
    if (normalized.includes(key)) return value;
  }
  return 'street';
}

function mapStyles(moods) {
  const styles = new Set();
  for (const mood of moods ?? []) {
    const mapped = MOOD_TO_STYLE[mood.toLowerCase()];
    if (mapped) styles.add(mapped);
  }
  if (styles.size === 0) styles.add('casual');
  return [...styles];
}

function mapFraming(shotType) {
  return SHOT_TYPE_TO_FRAMING[(shotType ?? '').toLowerCase()] ?? 'full_body';
}

function mapCameraAngle(cameraAngle) {
  return CAMERA_ANGLE_MAP[(cameraAngle ?? '').toLowerCase()] ?? 'eye_level';
}

function mapBodyPosition(primary) {
  return PRIMARY_TO_BODY[(primary ?? '').toLowerCase()] ?? 'standing';
}

function mapSubjectTypes(presentation) {
  const types = (presentation ?? []).map(value => value.toLowerCase());
  if (types.includes('feminine') && types.includes('masculine')) return ['any'];
  if (types.includes('feminine')) return ['feminine'];
  if (types.includes('masculine')) return ['masculine'];
  return ['any'];
}

export function mapSubjectCount(count) {
  if (count === 2 || count === 3) return count;
  return count > 3 ? 'group' : 1;
}

function buildPoseTitle(metadata) {
  const primary = metadata.pose?.primary?.replace(/_/g, ' ') ?? 'pose';
  const secondary = metadata.pose?.secondary?.[0]?.replace(/_/g, ' ');
  if (secondary) {
    return `${capitalize(primary)} · ${capitalize(secondary)}`;
  }
  return capitalize(primary);
}

export function getR2CollectionIds() {
  if (!fs.existsSync(R2_COLLECTIONS_DIR)) return [];
  return fs
    .readdirSync(R2_COLLECTIONS_DIR, { withFileTypes: true })
    .filter(entry => entry.isDirectory())
    .map(entry => entry.name)
    .filter(
      id =>
        fs.existsSync(path.join(R2_COLLECTIONS_DIR, id, '_collection.json')) &&
        fs.existsSync(path.join(R2_COLLECTIONS_DIR, id, 'collection_metadata.json'))
    )
    .sort((a, b) => a.localeCompare(b));
}

export function buildR2Collections(r2Ids = getR2CollectionIds()) {
  if (!fs.existsSync(R2_COLLECTIONS_DIR) || r2Ids.length === 0) {
    return { collections: [], assetEntries: [], customKindLabels: {} };
  }

  const r2PublicBaseUrl = loadR2PublicBaseUrl();
  const collections = [];
  const assetEntries = [];
  const customKindLabels = {};

  for (const [index, collectionId] of r2Ids.entries()) {
    const dir = path.join(R2_COLLECTIONS_DIR, collectionId);
    const metadataByPoseId = JSON.parse(
      fs.readFileSync(path.join(dir, 'collection_metadata.json'), 'utf8')
    );

    let config = {};
    const configPath = path.join(dir, '_collection.json');
    if (fs.existsSync(configPath)) {
      config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
    }

    const defaultLabel = capitalize(
      collectionId.replace(/^(travel|coffee|dinner|men|seasonal|indoor)_/, '').replace(/_/g, ' ')
    );
    const title = config.title ?? defaultLabel;
    const kind = config.kind ?? 'other';
    if (typeof config.kindLabel === 'string' && config.kindLabel.trim()) {
      customKindLabels[kind] = config.kindLabel.trim();
    }
    const sceneLabel = config.sceneLabel ?? defaultLabel;
    const collectionSortOrder = typeof config.sortOrder === 'number' ? config.sortOrder : -100 + index * 10;

    const poses = [];
    for (const [poseIndex, [poseId, metadata]] of Object.entries(metadataByPoseId).entries()) {
      const photoPath = path.join(dir, 'cleaned_photos', `beauty__${poseId}.webp`);
      const outlinePath = path.join(dir, 'outlines', `outline__${poseId}.webp`);

      if (!fs.existsSync(photoPath)) {
        console.warn(`Skipping ${collectionId}/${poseId}: missing ${photoPath}`);
        continue;
      }
      if (!fs.existsSync(outlinePath)) {
        console.warn(`Skipping ${collectionId}/${poseId}: missing ${outlinePath}`);
        continue;
      }

      const photoUrl = `${r2PublicBaseUrl}/pose-collection/collections/${collectionId}/cleaned_photos/beauty__${poseId}.webp`;
      const outlineUrl = `${r2PublicBaseUrl}/pose-collection/collections/${collectionId}/outlines/outline__${poseId}.webp`;

      poses.push({
        id: `${collectionId}__${poseId}`,
        collectionId,
        poseId,
        title: buildPoseTitle(metadata),
        subtitle: metadata.semanticText ?? '',
        primaryLocation: mapLocation(metadata.scene?.category),
        subjectCount: mapSubjectCount(metadata.people?.count),
        ageApplicability: ['teen', 'adult'],
        subjectTypes: mapSubjectTypes(metadata.people?.presentation),
        styles: mapStyles(metadata.mood),
        framing: mapFraming(metadata.framing?.shotType),
        bodyPosition: mapBodyPosition(metadata.pose?.primary),
        cameraAngle: mapCameraAngle(metadata.framing?.cameraAngle),
        howToPose: metadata.semanticText ?? '',
        cameraGuidance: `${capitalize((metadata.framing?.shotType ?? 'full body').replace(/_/g, ' '))}, ${capitalize((metadata.framing?.cameraAngle ?? 'eye level').replace(/_/g, ' '))}.`,
        browsingImageKey: photoUrl,
        overlayImageKey: outlineUrl,
        searchTerms: metadata.searchTags ?? [],
        difficulty: metadata.difficulty ?? 'easy',
        sceneCategory: metadata.scene?.category ?? 'street',
        mood: metadata.mood ?? [],
        isFeatured: poseIndex < 2,
        sortOrder: collectionSortOrder * 10 + poseIndex,
        status: 'published',
        rawMetadata: metadata
      });
    }

    if (poses.length === 0) continue;

    collections.push({
      id: collectionId,
      title,
      kind,
      subtitle: `${poses.length} ${poses.length === 1 ? 'pose' : 'poses'} · ${sceneLabel}`,
      poseCount: poses.length,
      coverImageKey: poses[0].browsingImageKey,
      sortOrder: collectionSortOrder,
      poses
    });
  }

  collections.sort((a, b) => a.sortOrder - b.sortOrder);
  return { collections, assetEntries, customKindLabels };
}

export function buildRemoteCatalogManifest(r2Ids = getR2CollectionIds()) {
  const { collections, customKindLabels } = buildR2Collections(r2Ids);
  const kindLabels = { ...DEFAULT_KIND_LABELS, ...customKindLabels };

  for (const collection of collections) {
    if (!kindLabels[collection.kind]) {
      kindLabels[collection.kind] = capitalize(String(collection.kind).replace(/[_-]+/g, ' '));
    }
  }

  return {
    schemaVersion: 1,
    updatedAt: new Date().toISOString(),
    kindLabels,
    collections
  };
}

export async function fetchRemoteCatalogManifest(r2PublicBaseUrl = loadR2PublicBaseUrl()) {
  const url = `${r2PublicBaseUrl}/pose-collection/catalog.json?t=${Date.now()}`;
  const response = await fetch(url, {
    headers: { Accept: 'application/json', 'Cache-Control': 'no-cache' }
  });
  if (response.status === 404) {
    return { status: 'not_found', manifest: null };
  }
  if (!response.ok) {
    throw new Error(`Failed to fetch remote catalog.json: HTTP ${response.status}`);
  }
  const payload = await response.json();
  if (payload?.schemaVersion !== 1 || !Array.isArray(payload?.collections)) {
    throw new Error('Remote catalog.json has an invalid payload schema');
  }
  return { status: 'ok', manifest: payload };
}

export function mergeRemoteAndLocalManifests(remoteManifest, localManifest, options = {}) {
  const removeIds = new Set(options.removeIds ?? []);
  const byId = new Map();

  for (const col of remoteManifest?.collections ?? []) {
    if (!col?.id || removeIds.has(col.id)) continue;
    byId.set(col.id, col);
  }

  for (const col of localManifest?.collections ?? []) {
    if (!col?.id || removeIds.has(col.id)) continue;
    byId.set(col.id, col);
  }

  // Collections published before 2026-12-25 label groups as 1 person; relabel them on every merge.
  const collections = [...byId.values()]
    .map(col => ({
      ...col,
      poses: col.poses.map(pose =>
        pose.rawMetadata?.people?.count > 2
          ? { ...pose, subjectCount: mapSubjectCount(pose.rawMetadata.people.count) }
          : pose
      )
    }))
    .sort((a, b) => {
      const orderDiff = (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
      return orderDiff !== 0 ? orderDiff : String(a.id).localeCompare(String(b.id));
    });

  const kindLabels = {
    ...DEFAULT_KIND_LABELS,
    ...(remoteManifest?.kindLabels && typeof remoteManifest.kindLabels === 'object'
      ? remoteManifest.kindLabels
      : {}),
    ...(localManifest?.kindLabels && typeof localManifest.kindLabels === 'object'
      ? localManifest.kindLabels
      : {})
  };

  for (const collection of collections) {
    if (!kindLabels[collection.kind]) {
      kindLabels[collection.kind] = capitalize(String(collection.kind).replace(/[_-]+/g, ' '));
    }
  }

  return {
    schemaVersion: 1,
    updatedAt: new Date().toISOString(),
    kindLabels,
    collections
  };
}
