import type { Pose } from '../../models/pose';
import type { PoseSceneAnalysisResponse, PoseSubjectOverride } from './poseSceneTypes';

export interface MatchedPoseItem {
  pose: Pose;
  rawScore: number;
  matchPercent: number;
  matchedTags: string[];
  reason: string;
}

export interface PoseMatchOptions {
  subjectOverride?: PoseSubjectOverride;
  disabledTags?: string[];
  maxResults?: number;
  minMatchPercent?: number;
}

export interface PoseMatchEvaluation {
  items: MatchedPoseItem[];
  allSelectableTags: string[];
  /** 3 means three or more people. */
  effectiveSubjectCount: 1 | 2 | 3 | null;
  fallbackNotes: string[];
}

interface LocationFallbackRule {
  fallbackLocations: string[];
  sceneCategories: string[];
  preferredEnv?: 'indoor' | 'outdoor';
  preferredPositions?: string[];
  preferredFraming?: string;
}

const LOCATION_FALLBACKS: Record<string, LocationFallbackRule> = {
  cafe: {
    fallbackLocations: ['cafe', 'street'],
    sceneCategories: ['cafe', 'restaurant', 'bar', 'studio', 'lifestyle', 'urban'],
    preferredEnv: 'indoor',
    preferredPositions: ['sitting'],
    preferredFraming: 'half_body'
  },
  coffee_shop: {
    fallbackLocations: ['cafe', 'street'],
    sceneCategories: ['cafe', 'restaurant', 'bar', 'studio', 'lifestyle', 'urban'],
    preferredEnv: 'indoor',
    preferredPositions: ['sitting'],
    preferredFraming: 'half_body'
  },
  restaurant: {
    fallbackLocations: ['cafe', 'street'],
    sceneCategories: ['restaurant', 'bar', 'cafe', 'studio', 'lifestyle', 'urban'],
    preferredEnv: 'indoor',
    preferredPositions: ['sitting'],
    preferredFraming: 'half_body'
  },
  dinner: {
    fallbackLocations: ['cafe', 'street'],
    sceneCategories: ['restaurant', 'bar', 'cafe', 'studio', 'lifestyle', 'urban'],
    preferredEnv: 'indoor',
    preferredPositions: ['sitting'],
    preferredFraming: 'half_body'
  },
  date_night: {
    fallbackLocations: ['cafe', 'street'],
    sceneCategories: ['restaurant', 'bar', 'cafe', 'studio', 'lifestyle', 'urban'],
    preferredEnv: 'indoor',
    preferredPositions: ['sitting'],
    preferredFraming: 'half_body'
  },
  bar: {
    fallbackLocations: ['cafe', 'street'],
    sceneCategories: ['bar', 'restaurant', 'cafe', 'studio', 'lifestyle', 'urban'],
    preferredEnv: 'indoor',
    preferredPositions: ['sitting'],
    preferredFraming: 'half_body'
  },
  bakery: {
    fallbackLocations: ['cafe', 'street'],
    sceneCategories: ['cafe', 'restaurant', 'bar', 'studio', 'lifestyle', 'urban'],
    preferredEnv: 'indoor',
    preferredPositions: ['sitting'],
    preferredFraming: 'half_body'
  },
  stores: {
    fallbackLocations: ['stores', 'street'],
    sceneCategories: ['museum', 'gallery', 'bookstore', 'home', 'room', 'indoor', 'studio', 'lifestyle', 'urban'],
    preferredEnv: 'indoor'
  },
  mall: {
    fallbackLocations: ['stores', 'street'],
    sceneCategories: ['museum', 'gallery', 'bookstore', 'home', 'room', 'indoor', 'studio', 'lifestyle', 'urban'],
    preferredEnv: 'indoor'
  },
  shop: {
    fallbackLocations: ['stores', 'street'],
    sceneCategories: ['museum', 'gallery', 'bookstore', 'home', 'room', 'indoor', 'studio', 'lifestyle', 'urban'],
    preferredEnv: 'indoor'
  },
  indoor: {
    fallbackLocations: ['stores', 'street'],
    sceneCategories: ['museum', 'gallery', 'bookstore', 'home', 'room', 'indoor', 'studio', 'lifestyle', 'urban'],
    preferredEnv: 'indoor'
  },
  room: {
    fallbackLocations: ['stores', 'street'],
    sceneCategories: ['museum', 'gallery', 'bookstore', 'home', 'room', 'indoor', 'studio', 'lifestyle', 'urban'],
    preferredEnv: 'indoor'
  },
  home: {
    fallbackLocations: ['stores', 'street'],
    sceneCategories: ['museum', 'gallery', 'bookstore', 'home', 'room', 'indoor', 'studio', 'lifestyle', 'urban'],
    preferredEnv: 'indoor'
  },
  studio: {
    fallbackLocations: ['stores', 'street'],
    sceneCategories: ['museum', 'gallery', 'bookstore', 'home', 'room', 'indoor', 'studio', 'lifestyle', 'urban'],
    preferredEnv: 'indoor'
  },
  museum: {
    fallbackLocations: ['stores', 'street'],
    sceneCategories: ['museum', 'gallery', 'bookstore', 'indoor', 'studio', 'lifestyle'],
    preferredEnv: 'indoor'
  },
  gallery: {
    fallbackLocations: ['stores', 'street'],
    sceneCategories: ['museum', 'gallery', 'bookstore', 'indoor', 'studio', 'lifestyle'],
    preferredEnv: 'indoor'
  },
  exhibition: {
    fallbackLocations: ['stores', 'street'],
    sceneCategories: ['museum', 'gallery', 'bookstore', 'indoor', 'studio', 'lifestyle'],
    preferredEnv: 'indoor'
  },
  bookstore: {
    fallbackLocations: ['stores', 'street'],
    sceneCategories: ['museum', 'gallery', 'bookstore', 'indoor', 'studio', 'lifestyle'],
    preferredEnv: 'indoor'
  },
  library: {
    fallbackLocations: ['stores', 'street'],
    sceneCategories: ['museum', 'gallery', 'bookstore', 'indoor', 'studio', 'lifestyle'],
    preferredEnv: 'indoor'
  },
  apartment: {
    fallbackLocations: ['stores', 'cafe'],
    sceneCategories: ['home', 'room', 'window_seat', 'indoor', 'studio', 'lifestyle'],
    preferredEnv: 'indoor'
  },
  bedroom: {
    fallbackLocations: ['stores', 'cafe'],
    sceneCategories: ['home', 'room', 'window_seat', 'indoor', 'studio', 'lifestyle'],
    preferredEnv: 'indoor'
  },
  living_room: {
    fallbackLocations: ['stores', 'cafe'],
    sceneCategories: ['home', 'room', 'window_seat', 'indoor', 'studio', 'lifestyle'],
    preferredEnv: 'indoor'
  },
  sofa: {
    fallbackLocations: ['stores', 'cafe'],
    sceneCategories: ['home', 'room', 'window_seat', 'indoor', 'studio', 'lifestyle'],
    preferredEnv: 'indoor'
  },
  window_seat: {
    fallbackLocations: ['stores', 'cafe'],
    sceneCategories: ['home', 'room', 'window_seat', 'indoor', 'studio', 'lifestyle'],
    preferredEnv: 'indoor'
  },
  mirror: {
    fallbackLocations: ['stores', 'cafe'],
    sceneCategories: ['home', 'room', 'window_seat', 'indoor', 'studio', 'lifestyle'],
    preferredEnv: 'indoor'
  },
  patio: {
    fallbackLocations: ['cafe', 'street', 'nature'],
    sceneCategories: ['cafe', 'coffee_shop', 'patio', 'garden', 'street', 'lifestyle'],
    preferredEnv: 'outdoor',
    preferredPositions: ['sitting', 'standing']
  },
  sidewalk_cafe: {
    fallbackLocations: ['cafe', 'street', 'nature'],
    sceneCategories: ['cafe', 'coffee_shop', 'patio', 'garden', 'street', 'lifestyle'],
    preferredEnv: 'outdoor',
    preferredPositions: ['sitting', 'standing']
  },
  garden_cafe: {
    fallbackLocations: ['cafe', 'street', 'nature'],
    sceneCategories: ['cafe', 'coffee_shop', 'patio', 'garden', 'street', 'lifestyle'],
    preferredEnv: 'outdoor',
    preferredPositions: ['sitting', 'standing']
  },
  terrace: {
    fallbackLocations: ['cafe', 'street', 'nature'],
    sceneCategories: ['cafe', 'coffee_shop', 'patio', 'garden', 'street', 'lifestyle'],
    preferredEnv: 'outdoor',
    preferredPositions: ['sitting', 'standing']
  },
  courtyard: {
    fallbackLocations: ['cafe', 'street', 'nature'],
    sceneCategories: ['cafe', 'coffee_shop', 'patio', 'garden', 'street', 'lifestyle'],
    preferredEnv: 'outdoor',
    preferredPositions: ['sitting', 'standing']
  },
  park: {
    fallbackLocations: ['nature'],
    sceneCategories: ['park', 'meadow', 'field', 'hillside', 'hillside_pathway', 'outdoor_path'],
    preferredEnv: 'outdoor'
  },
  garden: {
    fallbackLocations: ['nature'],
    sceneCategories: ['park', 'meadow', 'field', 'hillside', 'hillside_pathway', 'outdoor_path'],
    preferredEnv: 'outdoor'
  },
  forest: {
    fallbackLocations: ['nature'],
    sceneCategories: ['park', 'meadow', 'field', 'hillside', 'hillside_pathway', 'outdoor_path'],
    preferredEnv: 'outdoor'
  },
  meadow: {
    fallbackLocations: ['nature'],
    sceneCategories: ['park', 'meadow', 'field', 'hillside', 'hillside_pathway', 'outdoor_path'],
    preferredEnv: 'outdoor'
  },
  field: {
    fallbackLocations: ['nature'],
    sceneCategories: ['park', 'meadow', 'field', 'hillside', 'hillside_pathway', 'outdoor_path'],
    preferredEnv: 'outdoor'
  },
  hill: {
    fallbackLocations: ['nature'],
    sceneCategories: ['park', 'meadow', 'field', 'hillside', 'hillside_pathway', 'outdoor_path'],
    preferredEnv: 'outdoor'
  },
  hillside: {
    fallbackLocations: ['nature'],
    sceneCategories: ['park', 'meadow', 'field', 'hillside', 'hillside_pathway', 'outdoor_path'],
    preferredEnv: 'outdoor'
  },
  mountain: {
    fallbackLocations: ['nature'],
    sceneCategories: ['park', 'meadow', 'field', 'hillside', 'hillside_pathway', 'outdoor_path'],
    preferredEnv: 'outdoor'
  },
  grass: {
    fallbackLocations: ['nature'],
    sceneCategories: ['park', 'meadow', 'field', 'hillside', 'hillside_pathway', 'outdoor_path'],
    preferredEnv: 'outdoor'
  },
  nature: {
    fallbackLocations: ['nature'],
    sceneCategories: ['park', 'meadow', 'field', 'hillside', 'hillside_pathway', 'outdoor_path'],
    preferredEnv: 'outdoor'
  },
  ocean: {
    fallbackLocations: ['beach'],
    sceneCategories: ['beach'],
    preferredEnv: 'outdoor'
  },
  sea: {
    fallbackLocations: ['beach'],
    sceneCategories: ['beach'],
    preferredEnv: 'outdoor'
  },
  shore: {
    fallbackLocations: ['beach'],
    sceneCategories: ['beach'],
    preferredEnv: 'outdoor'
  },
  coast: {
    fallbackLocations: ['beach'],
    sceneCategories: ['beach'],
    preferredEnv: 'outdoor'
  },
  sand: {
    fallbackLocations: ['beach'],
    sceneCategories: ['beach'],
    preferredEnv: 'outdoor'
  },
  beach: {
    fallbackLocations: ['beach'],
    sceneCategories: ['beach'],
    preferredEnv: 'outdoor'
  },
  bridge: {
    fallbackLocations: ['street', 'nature', 'beach'],
    sceneCategories: ['bridge', 'urban_outdoor', 'street', 'outdoor', 'lifestyle', 'sky'],
    preferredEnv: 'outdoor'
  },
  river: {
    fallbackLocations: ['beach', 'nature', 'street'],
    sceneCategories: ['bridge', 'beach', 'park', 'outdoor', 'lifestyle', 'sky'],
    preferredEnv: 'outdoor'
  },
  riverside: {
    fallbackLocations: ['beach', 'nature', 'street'],
    sceneCategories: ['bridge', 'beach', 'park', 'outdoor', 'lifestyle', 'sky'],
    preferredEnv: 'outdoor'
  },
  waterfront: {
    fallbackLocations: ['beach', 'nature', 'street'],
    sceneCategories: ['bridge', 'beach', 'park', 'outdoor', 'lifestyle', 'sky'],
    preferredEnv: 'outdoor'
  },
  canal: {
    fallbackLocations: ['beach', 'nature', 'street'],
    sceneCategories: ['bridge', 'beach', 'park', 'outdoor', 'lifestyle', 'sky'],
    preferredEnv: 'outdoor'
  },
  lake: {
    fallbackLocations: ['beach', 'nature', 'street'],
    sceneCategories: ['bridge', 'beach', 'park', 'outdoor', 'lifestyle', 'sky'],
    preferredEnv: 'outdoor'
  },
  stairs: {
    fallbackLocations: ['street'],
    sceneCategories: ['staircase', 'stairs', 'urban', 'urban_outdoor'],
    preferredEnv: 'outdoor',
    preferredPositions: ['sitting', 'standing']
  },
  staircase: {
    fallbackLocations: ['street'],
    sceneCategories: ['staircase', 'stairs', 'urban', 'urban_outdoor'],
    preferredEnv: 'outdoor',
    preferredPositions: ['sitting', 'standing']
  },
  steps: {
    fallbackLocations: ['street'],
    sceneCategories: ['staircase', 'stairs', 'urban', 'urban_outdoor'],
    preferredEnv: 'outdoor',
    preferredPositions: ['sitting', 'standing']
  },
  city: {
    fallbackLocations: ['street', 'nature'],
    sceneCategories: ['urban', 'urban_outdoor', 'street', 'bridge', 'lifestyle', 'outdoor'],
    preferredEnv: 'outdoor'
  },
  urban: {
    fallbackLocations: ['street', 'nature'],
    sceneCategories: ['urban', 'urban_outdoor', 'street', 'bridge', 'lifestyle', 'outdoor'],
    preferredEnv: 'outdoor'
  },
  street: {
    fallbackLocations: ['street', 'nature'],
    sceneCategories: ['urban', 'urban_outdoor', 'street', 'bridge', 'lifestyle', 'outdoor'],
    preferredEnv: 'outdoor'
  },
  road: {
    fallbackLocations: ['street', 'nature'],
    sceneCategories: ['urban', 'urban_outdoor', 'street', 'bridge', 'lifestyle', 'outdoor'],
    preferredEnv: 'outdoor'
  },
  crosswalk: {
    fallbackLocations: ['street', 'nature'],
    sceneCategories: ['urban', 'urban_outdoor', 'street', 'bridge', 'lifestyle', 'outdoor'],
    preferredEnv: 'outdoor'
  },
  christmas: {
    fallbackLocations: ['street', 'cafe'],
    sceneCategories: ['christmas', 'street', 'indoor', 'cafe', 'urban', 'lifestyle'],
    preferredEnv: 'outdoor'
  },
  holiday: {
    fallbackLocations: ['street', 'cafe'],
    sceneCategories: ['christmas', 'street', 'indoor', 'cafe', 'urban', 'lifestyle'],
    preferredEnv: 'outdoor'
  },
  winter_lights: {
    fallbackLocations: ['street', 'cafe'],
    sceneCategories: ['christmas', 'street', 'indoor', 'cafe', 'urban', 'lifestyle'],
    preferredEnv: 'outdoor'
  },
  night: {
    fallbackLocations: ['street', 'cafe'],
    sceneCategories: ['restaurant', 'bar', 'street', 'urban']
  },
  nightlife: {
    fallbackLocations: ['street', 'cafe'],
    sceneCategories: ['restaurant', 'bar', 'street', 'urban']
  },
  neon: {
    fallbackLocations: ['street', 'cafe'],
    sceneCategories: ['restaurant', 'bar', 'street', 'urban']
  }
};

const MAX_SELECTABLE_TAGS = 16;
const DEFAULT_MAX_RESULTS = 12;
const DEFAULT_MIN_MATCH_PERCENT = 60;
const MAX_PER_COLLECTION_DIRECT_SCENE = 6;
const MAX_PER_COLLECTION_FALLBACK = 3;
const MATCH_SCORE_SCALE = 104;
const AUTO_SUBJECT_MIN_COMPATIBLE_SCORE = 55;

const STAIR_TOKENS = new Set(['stairs', 'staircase', 'sitting_on_stairs', 'steps']);
const LEDGE_SITTING_TOKENS = new Set(['ledge_sitting', 'ledge_pose', 'brick_wall']);
const SITTING_AFFORDANCE_TOKENS = new Set([
  'sitting',
  'bench',
  'chair',
  'table',
  'cafe',
  'coffee_shop',
  'ledge',
  'window_seat',
  'sofa',
  'couch',
  'armchair',
  'patio',
  'wicker_chair',
  'window'
]);

interface ScoredPoseEntry extends MatchedPoseItem {
  hasDirectSceneCategory: boolean;
}

export function normalizeSlug(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_')
    .replace(/[^a-z0-9_]/g, '')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');
}

export function extractSelectableTags(analysis: PoseSceneAnalysisResponse): string[] {
  const ordered = new Set<string>();
  const sources = [
    ...(analysis.sceneSlugs ?? []),
    ...(analysis.tags ?? []),
    ...(analysis.styles ?? []),
    ...(analysis.moods ?? [])
  ];

  for (const item of sources) {
    const normalized = normalizeSlug(item);
    if (normalized) {
      ordered.add(normalized);
    }
    if (ordered.size >= MAX_SELECTABLE_TAGS) {
      break;
    }
  }

  return Array.from(ordered);
}

function getPoseEnvironment(pose: Pose): 'indoor' | 'outdoor' {
  const rawScene = pose.rawMetadata?.scene as { environment?: unknown } | undefined;
  const rawEnv = typeof rawScene?.environment === 'string' ? normalizeSlug(rawScene.environment) : '';
  return rawEnv === 'indoor' ? 'indoor' : 'outdoor';
}

function getPosePresentations(pose: Pose): string[] {
  const rawPeople = pose.rawMetadata?.people as { presentation?: unknown } | undefined;
  if (!Array.isArray(rawPeople?.presentation)) {
    return [];
  }
  return rawPeople.presentation
    .filter((item): item is string => typeof item === 'string')
    .map(normalizeSlug)
    .filter(Boolean);
}

function getPosePrimaryTag(pose: Pose): string | null {
  const rawPose = pose.rawMetadata?.pose as { primary?: unknown } | undefined;
  return typeof rawPose?.primary === 'string' ? normalizeSlug(rawPose.primary) : null;
}

function hasAnyToken(tokens: Set<string>, candidates: Set<string>): boolean {
  for (const token of candidates) {
    if (tokens.has(token)) {
      return true;
    }
  }
  return false;
}

function isStairPose(poseSceneCategory: string, poseTokens: Set<string>): boolean {
  return (
    poseSceneCategory === 'staircase' ||
    poseSceneCategory === 'stairs' ||
    hasAnyToken(poseTokens, STAIR_TOKENS)
  );
}

function isLedgeSittingPose(poseBodyPos: string, poseTokens: Set<string>): boolean {
  return poseBodyPos === 'sitting' && hasAnyToken(poseTokens, LEDGE_SITTING_TOKENS);
}

function compareScoredEntries(a: ScoredPoseEntry, b: ScoredPoseEntry): number {
  if (b.rawScore !== a.rawScore) return b.rawScore - a.rawScore;
  if (a.pose.isFeatured !== b.pose.isFeatured) return a.pose.isFeatured ? -1 : 1;
  return a.pose.sortOrder - b.pose.sortOrder;
}

function formatAngleReason(cameraAngle: string): string {
  if (cameraAngle === 'low_angle') return 'Low Angle';
  if (cameraAngle === 'high_angle') return 'High Angle';
  if (cameraAngle === 'side_angle') return 'Side Angle';
  if (cameraAngle === 'over_shoulder') return 'Over Shoulder';
  return 'Eye Level';
}

function formatLocationReason(location: string): string {
  if (!location) return 'Scene';
  return location
    .split('_')
    .map(part => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function matchPosesForScene(
  analysis: PoseSceneAnalysisResponse,
  allPoses: Pose[],
  options: PoseMatchOptions = {}
): PoseMatchEvaluation {
  const subjectOverride: PoseSubjectOverride = options.subjectOverride ?? 'auto';
  const maxResults = options.maxResults ?? DEFAULT_MAX_RESULTS;
  const minMatchPercent = options.minMatchPercent ?? DEFAULT_MIN_MATCH_PERCENT;
  const disabledSet = new Set((options.disabledTags ?? []).map(normalizeSlug).filter(Boolean));

  const validPoses = allPoses.filter(
    pose => pose.status === 'published' && Boolean(pose.overlayImage)
  );

  const allSelectableTags = extractSelectableTags(analysis);
  const activeTags = allSelectableTags.filter(tag => !disabledSet.has(tag));
  const activeTagSet = new Set(activeTags);

  const fallbackNotes: string[] = [];
  let effectiveSubjectCount: 1 | 2 | 3 | null = null;

  if (subjectOverride === 1 || subjectOverride === 2) {
    effectiveSubjectCount = subjectOverride;
  } else if (analysis.subjectCount === 1 || analysis.subjectCount === 2) {
    effectiveSubjectCount = analysis.subjectCount;
  } else if (analysis.subjectCount <= 0) {
    effectiveSubjectCount = null;
    fallbackNotes.push(
      'No subject detected in frame — showing top Solo & Couple guides. Tap Solo or Couple to narrow down.'
    );
  } else {
    effectiveSubjectCount = 3;
    fallbackNotes.push(
      'Showing Group poses, plus Couple poses that can also work for your group.'
    );
  }

  const normalizedPrimaryLocation = normalizeSlug(analysis.primaryLocation || 'other');
  const activeSlugsList = (analysis.sceneSlugs ?? [])
    .map(normalizeSlug)
    .filter(slug => Boolean(slug) && !disabledSet.has(slug));
  const normalizedSlugs = new Set(activeSlugsList);

  const fallbackRule =
    activeSlugsList.map(slug => LOCATION_FALLBACKS[slug]).find(Boolean) ??
    LOCATION_FALLBACKS[normalizedPrimaryLocation] ??
    activeTags.map(tag => LOCATION_FALLBACKS[tag]).find(Boolean);

  const hasDirectLocationInCatalog = validPoses.some(
    pose => normalizeSlug(pose.primaryLocation) === normalizedPrimaryLocation
  );
  if (!hasDirectLocationInCatalog && normalizedPrimaryLocation && normalizedPrimaryLocation !== 'other') {
    const envHint = fallbackRule?.preferredEnv ?? analysis.environment ?? 'outdoor';
    fallbackNotes.push(
      `No direct "${analysis.primaryLocation}" tag in catalog — matching via ${envHint} & posture compatibility.`
    );
  }

  const preferredPositions = new Set(
    [
      ...(analysis.bodyPositions ?? []),
      ...(fallbackRule?.preferredPositions ?? [])
    ]
      .map(normalizeSlug)
      .filter(Boolean)
  );
  const wantsStandingFamily =
    preferredPositions.has('standing') ||
    preferredPositions.has('leaning') ||
    preferredPositions.has('walking') ||
    preferredPositions.has('action');

  const sceneHasStairs =
    normalizedPrimaryLocation === 'stairs' ||
    normalizedPrimaryLocation === 'staircase' ||
    normalizedPrimaryLocation === 'steps' ||
    hasAnyToken(normalizedSlugs, STAIR_TOKENS) ||
    hasAnyToken(activeTagSet, STAIR_TOKENS);

  const sceneAllowsSitting =
    preferredPositions.has('sitting') ||
    sceneHasStairs ||
    hasAnyToken(activeTagSet, SITTING_AFFORDANCE_TOKENS);

  const preferredFraming = normalizeSlug(
    analysis.framing || fallbackRule?.preferredFraming || ''
  );
  const preferredAngle = normalizeSlug(analysis.cameraAngle || '');
  const targetEnv = fallbackRule?.preferredEnv ?? analysis.environment ?? 'outdoor';
  const presentationHints = new Set(
    (analysis.presentationHints ?? []).map(normalizeSlug).filter(Boolean)
  );

  const candidatePoses = validPoses.filter(pose => {
    if (effectiveSubjectCount === null) {
      return pose.subjectCount === 1 || pose.subjectCount === 2;
    }
    // Group poses are few, so couples stay in and groups get a score bonus instead.
    if (effectiveSubjectCount === 3) return pose.subjectCount !== 1;
    return pose.subjectCount === effectiveSubjectCount;
  });

  const scored: ScoredPoseEntry[] = candidatePoses.map(pose => {
    let score = 0;

    // 1. Subject fit (no Solo bias in Auto mode when scene has no subject)
    if (effectiveSubjectCount === null) {
      score += 18;
    } else if (effectiveSubjectCount === 3 && pose.subjectCount !== 2) {
      score += 30;
    } else {
      score += 20;
    }

    // Build tokens early so posture/prop rules can inspect pose attributes
    const primaryPoseTag = getPosePrimaryTag(pose);
    const titleTokens = pose.title
      .split(/[\s·,/]+/)
      .map(normalizeSlug)
      .filter(Boolean);
    const poseTokens = new Set<string>(
      [
        ...pose.searchTerms,
        ...(pose.mood ?? []),
        ...pose.styles,
        pose.sceneCategory ?? '',
        primaryPoseTag ?? '',
        ...titleTokens
      ]
        .map(normalizeSlug)
        .filter(Boolean)
    );

    // 2. Environment match & mismatch penalty
    const poseEnv = getPoseEnvironment(pose);
    if (poseEnv === targetEnv) {
      score += 16;
    } else {
      score -= 18;
    }

    // 3. Body position / posture usability fit
    const poseBodyPos = normalizeSlug(pose.bodyPosition);
    if (poseBodyPos === 'sitting') {
      if (preferredPositions.has('sitting')) {
        score += 22;
      } else if (!sceneAllowsSitting) {
        score -= 28;
      } else {
        score += 4;
      }
    } else if (poseBodyPos === 'standing') {
      if (preferredPositions.has('standing')) {
        score += 22;
      } else if (preferredPositions.has('leaning') && poseTokens.has('leaning')) {
        score += 22;
      } else if (wantsStandingFamily) {
        score += 18;
      } else if (preferredPositions.size === 0) {
        score += 12;
      } else {
        score += 2;
      }
    } else if (poseBodyPos === 'leaning') {
      if (preferredPositions.has('leaning')) {
        score += 22;
      } else if (wantsStandingFamily) {
        score += 18;
      } else {
        score += 4;
      }
    } else if (poseBodyPos === 'action') {
      if (preferredPositions.has('action') || preferredPositions.has('walking')) {
        score += 20;
      } else if (wantsStandingFamily) {
        score += 14;
      } else {
        score += 2;
      }
    } else if (preferredPositions.has(poseBodyPos)) {
      score += 20;
    }

    // 4. Prop / surface mismatch penalties
    const poseSceneCategory = normalizeSlug(pose.sceneCategory ?? '');
    const stairPose = isStairPose(poseSceneCategory, poseTokens);
    const ledgeSittingPose = isLedgeSittingPose(poseBodyPos, poseTokens);
    if (stairPose && !sceneHasStairs) {
      score -= 24;
    }
    if (ledgeSittingPose && !sceneAllowsSitting) {
      score -= 10;
    }

    // 5. Scene category & primary location fit
    const fallbackCategories = fallbackRule?.sceneCategories ?? [];
    const hasDirectSceneCategory = Boolean(
      poseSceneCategory && normalizedSlugs.has(poseSceneCategory)
    );
    if (hasDirectSceneCategory) {
      score += 18;
    } else if (poseSceneCategory && fallbackCategories.includes(poseSceneCategory)) {
      score += 8;
    }

    const poseLocation = normalizeSlug(pose.primaryLocation);
    const fallbackLocations = fallbackRule?.fallbackLocations ?? [];
    if (poseLocation === normalizedPrimaryLocation) {
      score += 10;
    } else if (fallbackLocations.includes(poseLocation)) {
      score += 6;
    }

    // 6. Framing & camera angle
    if (preferredFraming && normalizeSlug(pose.framing) === preferredFraming) {
      score += 5;
    }
    if (preferredAngle && normalizeSlug(pose.cameraAngle) === preferredAngle) {
      score += 5;
    }

    // 7. Active tag overlap (skip generic outdoor/indoor already counted in env)
    const matchedTags: string[] = [];
    for (const token of activeTagSet) {
      if (token === 'outdoor' || token === 'indoor') {
        continue;
      }
      if (poseTokens.has(token)) {
        matchedTags.push(token);
      }
    }
    score += Math.min(12, matchedTags.length * 3);

    // 8. Soft presentation tie-breaker (never hard filters)
    if (presentationHints.size > 0) {
      const posePresentations = getPosePresentations(pose);
      if (posePresentations.some(p => presentationHints.has(p))) {
        score += 2;
      }
    }

    const hasMajorUsabilityMismatch =
      (poseBodyPos === 'sitting' && !sceneAllowsSitting) ||
      (stairPose && !sceneHasStairs) ||
      poseEnv !== targetEnv;

    let matchPercent = Math.min(
      98,
      Math.max(35, Math.round((score / MATCH_SCORE_SCALE) * 100))
    );
    if (hasMajorUsabilityMismatch) {
      matchPercent = Math.min(matchPercent, 68);
    }

    const reasonParts = [
      formatLocationReason(pose.sceneCategory || pose.primaryLocation),
      poseEnv === 'indoor' ? 'Indoor' : 'Outdoor',
      formatAngleReason(pose.cameraAngle)
    ];

    return {
      pose,
      rawScore: score,
      matchPercent,
      matchedTags,
      reason: reasonParts.join(' · '),
      hasDirectSceneCategory
    };
  });

  scored.sort(compareScoredEntries);

  const eligible = scored.filter(item => item.matchPercent >= minMatchPercent);

  // Pass 1: encourage variety across collections while keeping direct scene matches intact
  const selected: ScoredPoseEntry[] = [];
  const selectedIds = new Set<string>();
  const collectionCounts = new Map<string, number>();

  const trySelect = (item: ScoredPoseEntry): boolean => {
    if (selected.length >= maxResults || selectedIds.has(item.pose.id)) {
      return false;
    }
    const colKey = item.pose.collectionId || '__default__';
    const cap = item.hasDirectSceneCategory
      ? MAX_PER_COLLECTION_DIRECT_SCENE
      : MAX_PER_COLLECTION_FALLBACK;
    const currentCount = collectionCounts.get(colKey) ?? 0;
    if (currentCount >= cap) {
      return false;
    }
    selected.push(item);
    selectedIds.add(item.pose.id);
    collectionCounts.set(colKey, currentCount + 1);
    return true;
  };

  if (effectiveSubjectCount === null && maxResults >= 6) {
    const reservedPerSubject = Math.min(4, Math.floor(maxResults / 3));
    for (const targetSubject of [1, 2] as const) {
      let picked = 0;
      for (const item of eligible) {
        if (picked >= reservedPerSubject) break;
        if (
          item.pose.subjectCount === targetSubject &&
          item.rawScore >= AUTO_SUBJECT_MIN_COMPATIBLE_SCORE &&
          trySelect(item)
        ) {
          picked += 1;
        }
      }
    }
  }

  for (const item of eligible) {
    if (selected.length >= maxResults) break;
    trySelect(item);
  }

  // Pass 2: fill remaining slots if collection caps left fewer than maxResults
  if (selected.length < maxResults) {
    for (const item of eligible) {
      if (selected.length >= maxResults) break;
      if (!selectedIds.has(item.pose.id)) {
        selected.push(item);
        selectedIds.add(item.pose.id);
      }
    }
  }

  selected.sort(compareScoredEntries);

  return {
    items: selected.map(({ hasDirectSceneCategory: _direct, ...publicItem }) => publicItem),
    allSelectableTags,
    effectiveSubjectCount,
    fallbackNotes
  };
}
