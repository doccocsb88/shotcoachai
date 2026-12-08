import { AnalysisResult } from '../../models/analysis';
import { Pose, PoseSubjectCount } from '../../models/pose';

export type PoseCompatibilityLevel = 'compatible' | 'caution' | 'incompatible';

export interface PoseCompatibilityAssessment {
  level: PoseCompatibilityLevel;
  score: number;
  reasons: string[];
  primaryMessage: string;
  canProceed: boolean;
}

type CoarsePosture = 'sitting' | 'lying' | 'upright' | 'unknown';

function normalizeSubjectCount(count: PoseSubjectCount): number {
  if (count === 'group') return 3;
  return count;
}

function inferSourcePosture(description: string): CoarsePosture {
  const text = description.toLowerCase();
  if (/\b(lying|reclining|lounging)\b/.test(text)) {
    return 'lying';
  }
  if (/\b(sit|sitting|seated|crouch|crouching|kneel|kneeling|perched)\b/.test(text)) {
    return 'sitting';
  }
  if (/\b(stand|standing|walk|walking|lean|leaning|stroll|stride)\b/.test(text)) {
    return 'upright';
  }
  return 'unknown';
}

function normalizeTargetPosture(bodyPosition: Pose['bodyPosition']): CoarsePosture {
  if (bodyPosition === 'lying') return 'lying';
  if (bodyPosition === 'sitting') return 'sitting';
  if (bodyPosition === 'standing' || bodyPosition === 'walking' || bodyPosition === 'leaning') {
    return 'upright';
  }
  return 'unknown';
}

function upgradeSeverity(
  current: PoseCompatibilityLevel,
  next: PoseCompatibilityLevel
): PoseCompatibilityLevel {
  const rank: Record<PoseCompatibilityLevel, number> = {
    compatible: 0,
    caution: 1,
    incompatible: 2
  };
  return rank[next] > rank[current] ? next : current;
}

export function evaluatePoseCompatibility(
  pose: Pose,
  analysis?: AnalysisResult | null
): PoseCompatibilityAssessment {
  let score = 100;
  let level: PoseCompatibilityLevel = 'compatible';
  const reasons: string[] = [];

  const targetCount = normalizeSubjectCount(pose.subjectCount);
  const v2 = analysis?.coachAnalysisV2;

  if (!v2) {
    if (pose.subjectCount === 'group' || targetCount >= 3) {
      return {
        level: 'caution',
        score: 72,
        reasons: [
          'Group repose works best when all subjects are already clearly visible in the source photo.'
        ],
        primaryMessage:
          'Group repose works best when all subjects are already clearly visible in the source photo.',
        canProceed: true
      };
    }

    return {
      level: 'compatible',
      score: 95,
      reasons: [],
      primaryMessage: 'Good match for AI Repose.',
      canProceed: true
    };
  }

  const sourceCount =
    typeof v2.subject?.subject_count === 'number' && v2.subject.subject_count > 0
      ? Math.round(v2.subject.subject_count)
      : 1;

  // 1. Subject count compatibility
  if (sourceCount === 1 && targetCount >= 2) {
    level = upgradeSeverity(level, 'incompatible');
    score -= 55;
    reasons.push(
      `Your photo shows 1 person, while "${pose.title}" is designed for ${
        pose.subjectCount === 'group' ? 'a group' : `${targetCount} people`
      }.`
    );
  } else if (sourceCount >= 2 && targetCount === 1) {
    level = upgradeSeverity(level, 'incompatible');
    score -= 55;
    reasons.push(
      `Your photo shows ${sourceCount} people, while "${pose.title}" is a solo pose.`
    );
  } else if (Math.abs(sourceCount - targetCount) >= 2) {
    level = upgradeSeverity(level, 'caution');
    score -= 25;
    reasons.push(
      `Subject count differs (${sourceCount} in photo vs ${
        pose.subjectCount === 'group' ? 'group' : targetCount
      } in pose reference).`
    );
  }

  // 2. Major posture shift check (e.g. sitting <-> standing or lying)
  const sourcePosture = inferSourcePosture(
    `${v2.subject?.pose_description ?? ''} ${analysis?.overallAssessment ?? ''}`
  );
  const targetPosture = normalizeTargetPosture(pose.bodyPosition);

  if (
    sourcePosture !== 'unknown' &&
    targetPosture !== 'unknown' &&
    sourcePosture !== targetPosture
  ) {
    level = upgradeSeverity(level, 'caution');
    score -= 22;
    reasons.push(
      `Switching from ${sourcePosture === 'upright' ? 'standing' : sourcePosture} to ${pose.bodyPosition} is a large posture shift and may alter body proportions or background.`
    );
  }

  // 3. Framing jump check (close-up -> full body requires synthesizing lower body)
  const sceneAndPoseText = `${v2.scene?.photo_type ?? ''} ${v2.subject?.pose_description ?? ''}`;
  const isSourceCloseUp = /close[\s-]?up|selfie|headshot|face only/i.test(sceneAndPoseText);
  if (isSourceCloseUp && pose.framing === 'full_body') {
    level = upgradeSeverity(level, 'caution');
    score -= 20;
    reasons.push(
      'Your source shot is a close-up/selfie, so AI Repose will need to reconstruct the full body and outfit.'
    );
  }

  // 4. Identity risk check from V2 coach analysis
  if (v2.subject?.identity_risk_level === 'high') {
    level = upgradeSeverity(level, 'caution');
    score -= 18;
    reasons.push(
      'Face angle or lighting in this photo carries higher identity-drift risk during repose.'
    );
  }

  const clampedScore = Math.max(0, Math.min(100, score));
  const primaryMessage = reasons[0] ?? 'Good match for AI Repose.';

  return {
    level,
    score: clampedScore,
    reasons,
    primaryMessage,
    canProceed: level !== 'incompatible'
  };
}
