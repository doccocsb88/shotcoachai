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
}

export interface PoseMatchEvaluation {
  items: MatchedPoseItem[];
  allSelectableTags: string[];
  effectiveSubjectCount: 1 | 2 | null;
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
    fallbackLocations: ['street'],
    sceneCategories: ['studio', 'lifestyle', 'urban'],
    preferredEnv: 'indoor',
    preferredPositions: ['sitting'],
    preferredFraming: 'half_body'
  },
  coffee_shop: {
    fallbackLocations: ['street'],
    sceneCategories: ['studio', 'lifestyle', 'urban'],
    preferredEnv: 'indoor',
    preferredPositions: ['sitting'],
    preferredFraming: 'half_body'
  },
  restaurant: {
    fallbackLocations: ['street'],
    sceneCategories: ['studio', 'lifestyle', 'urban'],
    preferredEnv: 'indoor',
    preferredPositions: ['sitting'],
    preferredFraming: 'half_body'
  },
  bar: {
    fallbackLocations: ['street'],
    sceneCategories: ['studio', 'lifestyle', 'urban'],
    preferredEnv: 'indoor',
    preferredPositions: ['sitting'],
    preferredFraming: 'half_body'
  },
  bakery: {
    fallbackLocations: ['street'],
    sceneCategories: ['studio', 'lifestyle', 'urban'],
    preferredEnv: 'indoor',
    preferredPositions: ['sitting'],
    preferredFraming: 'half_body'
  },
  stores: {
    fallbackLocations: ['street'],
    sceneCategories: ['studio', 'urban', 'lifestyle'],
    preferredEnv: 'indoor'
  },
  mall: {
    fallbackLocations: ['street'],
    sceneCategories: ['studio', 'urban', 'lifestyle'],
    preferredEnv: 'indoor'
  },
  shop: {
    fallbackLocations: ['street'],
    sceneCategories: ['studio', 'urban', 'lifestyle'],
    preferredEnv: 'indoor'
  },
  indoor: {
    fallbackLocations: ['street'],
    sceneCategories: ['studio', 'urban', 'lifestyle'],
    preferredEnv: 'indoor'
  },
  room: {
    fallbackLocations: ['street'],
    sceneCategories: ['studio', 'urban', 'lifestyle'],
    preferredEnv: 'indoor'
  },
  home: {
    fallbackLocations: ['street'],
    sceneCategories: ['studio', 'urban', 'lifestyle'],
    preferredEnv: 'indoor'
  },
  studio: {
    fallbackLocations: ['street'],
    sceneCategories: ['studio', 'urban', 'lifestyle'],
    preferredEnv: 'indoor'
  },
  park: {
    fallbackLocations: ['nature'],
    sceneCategories: ['park', 'meadow', 'field', 'hillside', 'hillside_pathway', 'outdoor_path']
  },
  garden: {
    fallbackLocations: ['nature'],
    sceneCategories: ['park', 'meadow', 'field', 'hillside', 'hillside_pathway', 'outdoor_path']
  },
  forest: {
    fallbackLocations: ['nature'],
    sceneCategories: ['park', 'meadow', 'field', 'hillside', 'hillside_pathway', 'outdoor_path']
  },
  meadow: {
    fallbackLocations: ['nature'],
    sceneCategories: ['park', 'meadow', 'field', 'hillside', 'hillside_pathway', 'outdoor_path']
  },
  field: {
    fallbackLocations: ['nature'],
    sceneCategories: ['park', 'meadow', 'field', 'hillside', 'hillside_pathway', 'outdoor_path']
  },
  hill: {
    fallbackLocations: ['nature'],
    sceneCategories: ['park', 'meadow', 'field', 'hillside', 'hillside_pathway', 'outdoor_path']
  },
  hillside: {
    fallbackLocations: ['nature'],
    sceneCategories: ['park', 'meadow', 'field', 'hillside', 'hillside_pathway', 'outdoor_path']
  },
  mountain: {
    fallbackLocations: ['nature'],
    sceneCategories: ['park', 'meadow', 'field', 'hillside', 'hillside_pathway', 'outdoor_path']
  },
  grass: {
    fallbackLocations: ['nature'],
    sceneCategories: ['park', 'meadow', 'field', 'hillside', 'hillside_pathway', 'outdoor_path']
  },
  nature: {
    fallbackLocations: ['nature'],
    sceneCategories: ['park', 'meadow', 'field', 'hillside', 'hillside_pathway', 'outdoor_path']
  },
  ocean: {
    fallbackLocations: ['beach'],
    sceneCategories: ['beach']
  },
  sea: {
    fallbackLocations: ['beach'],
    sceneCategories: ['beach']
  },
  shore: {
    fallbackLocations: ['beach'],
    sceneCategories: ['beach']
  },
  coast: {
    fallbackLocations: ['beach'],
    sceneCategories: ['beach']
  },
  sand: {
    fallbackLocations: ['beach'],
    sceneCategories: ['beach']
  },
  beach: {
    fallbackLocations: ['beach'],
    sceneCategories: ['beach']
  },
  city: {
    fallbackLocations: ['street'],
    sceneCategories: ['urban', 'urban_outdoor', 'street', 'bridge', 'staircase', 'stairs']
  },
  urban: {
    fallbackLocations: ['street'],
    sceneCategories: ['urban', 'urban_outdoor', 'street', 'bridge', 'staircase', 'stairs']
  },
  street: {
    fallbackLocations: ['street'],
    sceneCategories: ['urban', 'urban_outdoor', 'street', 'bridge', 'staircase', 'stairs']
  },
  road: {
    fallbackLocations: ['street'],
    sceneCategories: ['urban', 'urban_outdoor', 'street', 'bridge', 'staircase', 'stairs']
  },
  bridge: {
    fallbackLocations: ['street'],
    sceneCategories: ['urban', 'urban_outdoor', 'street', 'bridge', 'staircase', 'stairs']
  },
  stairs: {
    fallbackLocations: ['street'],
    sceneCategories: ['urban', 'urban_outdoor', 'street', 'bridge', 'staircase', 'stairs']
  },
  staircase: {
    fallbackLocations: ['street'],
    sceneCategories: ['urban', 'urban_outdoor', 'street', 'bridge', 'staircase', 'stairs']
  },
  crosswalk: {
    fallbackLocations: ['street'],
    sceneCategories: ['urban', 'urban_outdoor', 'street', 'bridge', 'staircase', 'stairs']
  }
};

const MAX_SELECTABLE_TAGS = 16;
const DEFAULT_MAX_RESULTS = 12;
const MAX_PER_COLLECTION_PASS_ONE = 4;
const THEORETICAL_MAX_SCORE = 96;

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
  const disabledSet = new Set((options.disabledTags ?? []).map(normalizeSlug).filter(Boolean));

  const validPoses = allPoses.filter(
    pose => pose.status === 'published' && Boolean(pose.overlayImage)
  );

  const allSelectableTags = extractSelectableTags(analysis);
  const activeTags = allSelectableTags.filter(tag => !disabledSet.has(tag));
  const activeTagSet = new Set(activeTags);

  const fallbackNotes: string[] = [];
  let effectiveSubjectCount: 1 | 2 | null = null;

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
    effectiveSubjectCount = 2;
    fallbackNotes.push(
      'Catalog currently covers 1–2 person poses — showing best Couple & Friends matches for your group.'
    );
  }

  const normalizedPrimaryLocation = normalizeSlug(analysis.primaryLocation || 'other');
  const fallbackRule =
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

  const normalizedSlugs = new Set(
    (analysis.sceneSlugs ?? []).map(normalizeSlug).filter(slug => slug && !disabledSet.has(slug))
  );
  const preferredPositions = new Set(
    [
      ...(analysis.bodyPositions ?? []),
      ...(fallbackRule?.preferredPositions ?? [])
    ]
      .map(normalizeSlug)
      .filter(Boolean)
  );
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
    return pose.subjectCount === effectiveSubjectCount;
  });

  const scored: MatchedPoseItem[] = candidatePoses.map(pose => {
    let score = 0;

    // 1. Subject fit
    if (effectiveSubjectCount === null) {
      score += pose.subjectCount === 1 ? 24 : 18;
    } else {
      score += 30;
    }

    // 2. Primary location & fallback location
    const poseLocation = normalizeSlug(pose.primaryLocation);
    const fallbackLocations = fallbackRule?.fallbackLocations ?? [];
    if (poseLocation === normalizedPrimaryLocation) {
      score += 22;
    } else if (fallbackLocations.includes(poseLocation)) {
      score += 12;
    }

    // 3. Scene category match
    const poseSceneCategory = normalizeSlug(pose.sceneCategory ?? '');
    const fallbackCategories = fallbackRule?.sceneCategories ?? [];
    if (
      poseSceneCategory &&
      (normalizedSlugs.has(poseSceneCategory) || fallbackCategories.includes(poseSceneCategory))
    ) {
      score += 14;
    }

    // 4. Environment match
    const poseEnv = getPoseEnvironment(pose);
    if (poseEnv === targetEnv) {
      score += 12;
    }

    // 5. Body position
    const poseBodyPos = normalizeSlug(pose.bodyPosition);
    if (preferredPositions.has(poseBodyPos)) {
      score += 10;
    }

    // 6. Framing
    if (preferredFraming && normalizeSlug(pose.framing) === preferredFraming) {
      score += 6;
    }

    // 7. Camera angle
    if (preferredAngle && normalizeSlug(pose.cameraAngle) === preferredAngle) {
      score += 6;
    }

    // 8. Active tag overlap
    const primaryPoseTag = getPosePrimaryTag(pose);
    const poseTokens = new Set<string>(
      [
        ...pose.searchTerms,
        ...(pose.mood ?? []),
        ...pose.styles,
        pose.sceneCategory ?? '',
        primaryPoseTag ?? ''
      ]
        .map(normalizeSlug)
        .filter(Boolean)
    );

    const matchedTags: string[] = [];
    for (const token of activeTagSet) {
      if (poseTokens.has(token)) {
        matchedTags.push(token);
      }
    }
    score += Math.min(20, matchedTags.length * 4);

    // 9. Soft presentation tie-breaker (never hard filters)
    if (presentationHints.size > 0) {
      const posePresentations = getPosePresentations(pose);
      if (posePresentations.some(p => presentationHints.has(p))) {
        score += 3;
      }
    }

    const matchPercent = Math.min(
      99,
      Math.max(45, Math.round((score / THEORETICAL_MAX_SCORE) * 100))
    );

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
      reason: reasonParts.join(' · ')
    };
  });

  scored.sort((a, b) => {
    if (b.rawScore !== a.rawScore) return b.rawScore - a.rawScore;
    if (a.pose.isFeatured !== b.pose.isFeatured) return a.pose.isFeatured ? -1 : 1;
    return a.pose.sortOrder - b.pose.sortOrder;
  });

  // Pass 1: encourage variety across collections (up to 4 per collectionId)
  const selected: MatchedPoseItem[] = [];
  const selectedIds = new Set<string>();
  const collectionCounts = new Map<string, number>();

  for (const item of scored) {
    if (selected.length >= maxResults) break;
    const colKey = item.pose.collectionId || '__default__';
    const currentCount = collectionCounts.get(colKey) ?? 0;
    if (currentCount < MAX_PER_COLLECTION_PASS_ONE) {
      selected.push(item);
      selectedIds.add(item.pose.id);
      collectionCounts.set(colKey, currentCount + 1);
    }
  }

  // Pass 2: fill remaining slots if needed
  if (selected.length < maxResults) {
    for (const item of scored) {
      if (selected.length >= maxResults) break;
      if (!selectedIds.has(item.pose.id)) {
        selected.push(item);
        selectedIds.add(item.pose.id);
      }
    }
  }

  return {
    items: selected,
    allSelectableTags,
    effectiveSubjectCount,
    fallbackNotes
  };
}
