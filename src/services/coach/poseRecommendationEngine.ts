import { getAllPoses } from '../../features/pose-collection/poseCollectionCatalog';
import { AnalysisResult } from '../../models/analysis';
import {
  Pose,
  PoseBodyPosition,
  PoseCameraAngle,
  PoseFraming,
  PoseLocation,
  PoseStyle
} from '../../models/pose';

export type PoseRecommendationEngineSource = 'api' | 'local';

export interface RecommendedPoseItem {
  pose: Pose;
  matchScore: number;
  reason: string;
  angleTip: string;
  source: PoseRecommendationEngineSource;
}

export interface PoseRecommendationCandidate {
  id: string;
  title: string;
  primaryLocation: PoseLocation;
  subjectCount: Pose['subjectCount'];
  framing: PoseFraming;
  bodyPosition: PoseBodyPosition;
  cameraAngle: PoseCameraAngle;
  styles: PoseStyle[];
  mood: string[];
  howToPose: string;
  cameraGuidance: string;
}

export interface PoseRecommendSceneSummary {
  environment?: string;
  backgroundDescription?: string;
  sceneMood?: string;
  subjectCount: number;
  poseDescription?: string;
}

interface SceneSignals {
  subjectCount: 1 | 2;
  targetLocation: PoseLocation | null;
  isIndoorOrCafe: boolean;
  targetBodyPositions: PoseBodyPosition[];
  targetFraming: PoseFraming | null;
  targetCameraAngle: PoseCameraAngle | null;
  moodKeywords: string[];
  combinedText: string;
}

const ANGLE_LABEL_MAP: Record<PoseCameraAngle, string> = {
  eye_level: 'Eye level',
  low_angle: 'Low angle',
  high_angle: 'High angle',
  side_angle: 'Side angle',
  over_shoulder: 'Over shoulder'
};

const ANGLE_DEFAULT_TIP_MAP: Record<PoseCameraAngle, string> = {
  eye_level: 'Keep phone vertical at chest-to-eye height',
  low_angle: 'Lower phone near waist and tilt gently up',
  high_angle: 'Hold camera slightly above eye level angled down',
  side_angle: 'Step 45° to the side and keep horizon level',
  over_shoulder: 'Frame slightly behind shoulder with soft depth'
};

const KNOWN_STYLE_KEYWORDS: PoseStyle[] = [
  'casual',
  'candid',
  'elegant',
  'playful',
  'romantic',
  'editorial',
  'minimal'
];

export function getEligiblePoses(posesOverride?: Pose[]): Pose[] {
  const source = posesOverride ?? getAllPoses();
  return source.filter(pose => pose.status === 'published' && Boolean(pose.overlayImage));
}

export function extractSceneSignals(result: AnalysisResult): SceneSignals {
  const v2 = result.coachAnalysisV2;
  const prod = result.productionAnalysis;

  const suggestionText = (result.suggestions ?? [])
    .map(item =>
      [item.title, item.concept, item.composition, item.camera_angle, ...(item.changes ?? [])]
        .filter(Boolean)
        .join(' ')
    )
    .join(' ');

  const v2Text = v2
    ? [
        v2.scene?.photo_type,
        v2.scene?.environment,
        v2.scene?.background_description,
        v2.scene?.scene_mood,
        v2.subject?.pose_description,
        ...(v2.pose?.safe_pose_refinements ?? [])
      ]
        .filter(Boolean)
        .join(' ')
    : '';

  const prodText = prod
    ? [prod.scene?.photo_type, prod.scene?.environment, prod.scene?.visible_subjects, prod.pose?.notes]
        .filter(Boolean)
        .join(' ')
    : '';

  const combinedText = [result.overallAssessment, v2Text, prodText, suggestionText]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  const rawSubjectCount = v2?.subject?.subject_count;
  let subjectCount: 1 | 2 = 1;
  if (typeof rawSubjectCount === 'number' && Number.isFinite(rawSubjectCount)) {
    subjectCount = rawSubjectCount >= 2 ? 2 : 1;
  } else if (/\b(couple|two people|two subjects|both people|pair|partner|romantic duo)\b/i.test(combinedText)) {
    subjectCount = 2;
  }

  const environmentText = [
    v2?.scene?.environment,
    v2?.scene?.background_description,
    v2?.scene?.photo_type,
    prod?.scene?.environment,
    result.overallAssessment
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  let targetLocation: PoseLocation | null = null;
  if (/\b(beach|sand|ocean|sea|coast|shore|waves|seaside)\b/.test(environmentText)) {
    targetLocation = 'beach';
  } else if (/\b(park|garden|forest|tree|trees|grass|nature|mountain|field|flower|lawn|trail)\b/.test(environmentText)) {
    targetLocation = 'nature';
  } else if (/\b(cafe|coffee|restaurant|table|bar|indoor|shop|store|bookstore|interior|bistro|window seat)\b/.test(environmentText)) {
    targetLocation = 'cafe';
  } else if (/\b(street|city|urban|bridge|road|wall|alley|building|sidewalk|stairs|crosswalk|pavement)\b/.test(environmentText)) {
    targetLocation = 'street';
  }

  const isIndoorOrCafe = targetLocation === 'cafe';

  const targetBodyPositions: PoseBodyPosition[] = [];
  if (/\b(sit|sitting|seated|chair|bench|table|stool|curb)\b/.test(combinedText)) {
    targetBodyPositions.push('sitting');
  }
  if (/\b(walk|walking|step|stride|stroll)\b/.test(combinedText)) {
    targetBodyPositions.push('walking');
  }
  if (/\b(lean|leaning|against wall|railing|pillar)\b/.test(combinedText)) {
    targetBodyPositions.push('leaning');
  }
  if (/\b(crouch|squat|kneel)\b/.test(combinedText)) {
    targetBodyPositions.push('action');
  }
  if (/\b(stand|standing|upright)\b/.test(combinedText) || targetBodyPositions.length === 0) {
    targetBodyPositions.push('standing');
  }

  let targetFraming: PoseFraming | null = null;
  if (/\b(half[- ]body|medium shot|waist[- ]up|close[- ]?up|portrait|seated at table|chest[- ]up)\b/.test(combinedText)) {
    targetFraming = 'half_body';
  } else if (/\b(full[- ]body|head[- ]to[- ]toe|full length|whole body)\b/.test(combinedText)) {
    targetFraming = 'full_body';
  }

  let targetCameraAngle: PoseCameraAngle | null = null;
  if (/\b(low[- ]angle|shoot from below|waist height|elongate|longer legs|tilt up)\b/.test(combinedText)) {
    targetCameraAngle = 'low_angle';
  } else if (/\b(high[- ]angle|shoot from above|bird|tilt down)\b/.test(combinedText)) {
    targetCameraAngle = 'high_angle';
  } else if (/\b(over[- ]the[- ]shoulder)\b/.test(combinedText)) {
    targetCameraAngle = 'over_shoulder';
  } else if (/\b(eye[- ]level|straight[- ]on)\b/.test(combinedText)) {
    targetCameraAngle = 'eye_level';
  }

  const moodSource = [v2?.scene?.scene_mood, combinedText].filter(Boolean).join(' ').toLowerCase();
  const moodKeywords = KNOWN_STYLE_KEYWORDS.filter(style => moodSource.includes(style));
  if (/\b(relax|relaxed|chill|natural|easygoing)\b/.test(moodSource) && !moodKeywords.includes('casual')) {
    moodKeywords.push('casual');
  }
  if (/\b(dreamy|soft|calm|warm)\b/.test(moodSource) && !moodKeywords.includes('candid')) {
    moodKeywords.push('candid');
  }
  if (/\b(confident|fashion|chic|editorial)\b/.test(moodSource) && !moodKeywords.includes('editorial')) {
    moodKeywords.push('editorial');
  }

  return {
    subjectCount,
    targetLocation,
    isIndoorOrCafe,
    targetBodyPositions,
    targetFraming,
    targetCameraAngle,
    moodKeywords,
    combinedText
  };
}

function scorePose(pose: Pose, signals: SceneSignals): number {
  let score = 40;

  if (pose.subjectCount === signals.subjectCount) {
    score += 32;
  } else {
    score -= 45;
  }

  if (signals.targetLocation && pose.primaryLocation === signals.targetLocation) {
    score += 18;
  } else if (signals.isIndoorOrCafe) {
    // Soft fallback for indoor/cafe until dedicated cafe collections are added.
    if (pose.bodyPosition === 'sitting') score += 10;
    if (pose.framing === 'half_body') score += 8;
    if (pose.primaryLocation === 'street' || pose.primaryLocation === 'nature') score += 5;
  } else if (!signals.targetLocation && pose.isFeatured) {
    score += 4;
  }

  if (signals.targetBodyPositions.includes(pose.bodyPosition)) {
    score += 10;
  }

  if (signals.targetFraming && pose.framing === signals.targetFraming) {
    score += 8;
  }

  if (signals.targetCameraAngle && pose.cameraAngle === signals.targetCameraAngle) {
    score += 10;
  }

  const poseStyleTokens = new Set([
    ...pose.styles.map(item => item.toLowerCase()),
    ...(pose.mood ?? []).map(item => item.toLowerCase())
  ]);
  let styleBonus = 0;
  for (const keyword of signals.moodKeywords) {
    if (poseStyleTokens.has(keyword)) {
      styleBonus += 4;
    }
  }
  score += Math.min(8, styleBonus);

  const searchOverlap = (pose.searchTerms ?? []).reduce((hits, term) => {
    const normalized = term.toLowerCase().trim();
    if (normalized.length >= 4 && signals.combinedText.includes(normalized)) {
      return hits + 2;
    }
    return hits;
  }, 0);
  score += Math.min(6, searchOverlap);

  return score;
}

function formatLocationLabel(location: PoseLocation): string {
  if (location === 'nature') return 'park/nature';
  return location;
}

export function buildAngleTipForPose(pose: Pose): string {
  const label = ANGLE_LABEL_MAP[pose.cameraAngle] ?? 'Eye level';
  const guidance = pose.cameraGuidance?.trim();
  if (!guidance) {
    return `${label} · ${ANGLE_DEFAULT_TIP_MAP[pose.cameraAngle] ?? ANGLE_DEFAULT_TIP_MAP.eye_level}`;
  }
  const firstSentence = guidance.split(/[.!?]/)[0]?.trim() ?? '';
  if (firstSentence.length > 0 && firstSentence.length <= 68) {
    return `${label} · ${firstSentence}`;
  }
  return `${label} · ${ANGLE_DEFAULT_TIP_MAP[pose.cameraAngle] ?? ANGLE_DEFAULT_TIP_MAP.eye_level}`;
}

function buildLocalReason(pose: Pose, signals: SceneSignals): string {
  const parts: string[] = [];

  if (signals.isIndoorOrCafe && pose.bodyPosition === 'sitting') {
    parts.push('Relaxed seated posture for indoor/café framing');
  } else if (signals.targetLocation && pose.primaryLocation === signals.targetLocation) {
    parts.push(
      pose.subjectCount === 2
        ? `Balanced couple pose for ${formatLocationLabel(pose.primaryLocation)} scenes`
        : `Fits ${formatLocationLabel(pose.primaryLocation)} lighting and framing`
    );
  } else if (pose.subjectCount === 2) {
    parts.push('Natural two-person spacing and connection');
  } else {
    parts.push(`Easy ${pose.bodyPosition} silhouette with clear lines`);
  }

  if (pose.cameraAngle === 'low_angle') {
    parts.push('low angle adds height');
  } else if (pose.cameraAngle === 'high_angle') {
    parts.push('high angle flatters facial framing');
  } else if (pose.framing === 'half_body') {
    parts.push('clean upper-body crop');
  }

  const combined = parts.join(' · ');
  return combined.length > 96 ? `${combined.slice(0, 93).trim()}…` : combined;
}

function selectDiverseRankedPoses(
  ranked: Array<{ pose: Pose; rawScore: number }>,
  limit: number
): Array<{ pose: Pose; rawScore: number }> {
  const selected: Array<{ pose: Pose; rawScore: number }> = [];
  const usedIds = new Set<string>();
  const usedCollections = new Set<string>();

  for (const item of ranked) {
    if (selected.length >= limit) break;
    const collectionKey = item.pose.collectionId ?? item.pose.id;
    if (!usedCollections.has(collectionKey)) {
      selected.push(item);
      usedIds.add(item.pose.id);
      usedCollections.add(collectionKey);
    }
  }

  for (const item of ranked) {
    if (selected.length >= limit) break;
    if (!usedIds.has(item.pose.id)) {
      selected.push(item);
      usedIds.add(item.pose.id);
    }
  }

  return selected;
}

function rankPoses(result: AnalysisResult, posesOverride?: Pose[]) {
  const eligible = getEligiblePoses(posesOverride);
  const signals = extractSceneSignals(result);
  const ranked = eligible
    .map(pose => ({
      pose,
      rawScore: scorePose(pose, signals)
    }))
    .sort((a, b) => {
      if (b.rawScore !== a.rawScore) return b.rawScore - a.rawScore;
      if (a.pose.sortOrder !== b.pose.sortOrder) return a.pose.sortOrder - b.pose.sortOrder;
      return a.pose.id.localeCompare(b.pose.id);
    });

  return { ranked, signals };
}

export function recommendPosesLocally(
  result: AnalysisResult,
  limit = 3,
  posesOverride?: Pose[]
): RecommendedPoseItem[] {
  const { ranked, signals } = rankPoses(result, posesOverride);
  const picked = selectDiverseRankedPoses(ranked, limit);

  return picked.map(({ pose, rawScore }) => ({
    pose,
    matchScore: Math.max(55, Math.min(98, Math.round(rawScore))),
    reason: buildLocalReason(pose, signals),
    angleTip: buildAngleTipForPose(pose),
    source: 'local'
  }));
}

export function buildPoseCandidatesForApi(
  result: AnalysisResult,
  maxCandidates = 28,
  posesOverride?: Pose[]
): PoseRecommendationCandidate[] {
  const { ranked } = rankPoses(result, posesOverride);

  // Take a diverse slice first, then fill with top-scoring candidates so the API sees rich variety.
  const diverseTop = selectDiverseRankedPoses(ranked, Math.min(18, maxCandidates));
  const usedIds = new Set(diverseTop.map(item => item.pose.id));
  const combined = [...diverseTop];

  for (const item of ranked) {
    if (combined.length >= maxCandidates) break;
    if (!usedIds.has(item.pose.id)) {
      combined.push(item);
      usedIds.add(item.pose.id);
    }
  }

  return combined.map(({ pose }) => ({
    id: pose.id,
    title: pose.title,
    primaryLocation: pose.primaryLocation,
    subjectCount: pose.subjectCount,
    framing: pose.framing,
    bodyPosition: pose.bodyPosition,
    cameraAngle: pose.cameraAngle,
    styles: pose.styles,
    mood: pose.mood ?? [],
    howToPose: pose.howToPose.slice(0, 140),
    cameraGuidance: pose.cameraGuidance.slice(0, 120)
  }));
}

export function extractSceneSummaryForApi(result: AnalysisResult): PoseRecommendSceneSummary {
  const v2 = result.coachAnalysisV2;
  const signals = extractSceneSignals(result);
  return {
    environment: v2?.scene?.environment ?? result.productionAnalysis?.scene?.environment,
    backgroundDescription: v2?.scene?.background_description,
    sceneMood: v2?.scene?.scene_mood,
    subjectCount: signals.subjectCount,
    poseDescription: v2?.subject?.pose_description
  };
}
