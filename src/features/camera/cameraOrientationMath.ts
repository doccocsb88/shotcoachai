import { PoseCameraAngle } from '../../models/pose';
import { PhysicalDeviceOrientation } from './useCameraIconRotation';

export type OrientationAlignmentState = 'adjust' | 'close' | 'locked';

export interface DeviceMotionSample {
  acceleration?: { x: number; y: number; z: number } | null;
  accelerationIncludingGravity?: { x: number; y: number; z: number } | null;
  rotation?: { alpha: number; beta: number; gamma: number } | null;
}

export interface OrientationAngles {
  /** Roll in degrees: 0 = level portrait horizon; positive = tilted clockwise, negative = counter-clockwise */
  rollDeg: number;
  /** Pitch in degrees relative to vertical portrait: 0 = upright eye-level; positive = active camera aimed UP (low_angle); negative = active camera aimed DOWN (high_angle) */
  pitchDeg: number;
}

export interface AngleTargetProfile {
  label: string;
  rollToleranceDeg: number;
  pitchMinDeg: number | null;
  pitchMaxDeg: number | null;
  lockedText: string;
  defaultCue: string;
}

export interface CameraOrientationEvaluation {
  rollDeg: number;
  pitchDeg: number;
  isHorizonLevel: boolean;
  isPitchInRange: boolean;
  alignmentState: OrientationAlignmentState;
  cueText: string;
  targetLabel: string;
  horizonLabel: string;
  /** Normalized -1..+1 indicator for vertical pitch gauge (0 = center of target window) */
  pitchOffsetNormalized: number;
  showPitchGauge: boolean;
}

const RAD_TO_DEG = 180 / Math.PI;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function isFiniteVec3(
  vec?: { x: number; y: number; z: number } | null
): vec is { x: number; y: number; z: number } {
  return Boolean(
    vec && Number.isFinite(vec.x) && Number.isFinite(vec.y) && Number.isFinite(vec.z)
  );
}

/**
 * Extracts portrait roll & pitch from an expo-sensors DeviceMotion sample.
 *
 * Verified native sign convention across both expo-sensors iOS (`DeviceMotionModule.swift`)
 * and Android (`DeviceMotionModule.kt` via `accel - 2*gravity`):
 * - Stationary upright portrait yields `accelerationIncludingGravity ≈ (0, -9.81, 0)`.
 * - Subtracting `sample.acceleration` when available isolates pure gravity from hand jitter.
 * - Tilting clockwise (top right) yields positive `gx` -> `atan2(gx, -gy) > 0`.
 * - Tilting top edge forward so rear camera (`-Z`) aims UP yields positive `gz` -> `atan2(gz, hypot(gx, gy)) > 0`.
 * - When `cameraFacing === 'front'`, pitch sign is inverted so positive still means the active camera aims UP.
 */
export function extractPortraitAngles(
  sample: DeviceMotionSample,
  cameraFacing: 'front' | 'back',
  physicalOrientation: PhysicalDeviceOrientation = 'portrait'
): OrientationAngles | null {
  const g = sample.accelerationIncludingGravity;
  if (isFiniteVec3(g)) {
    const a = sample.acceleration;
    const hasLinearAccel = isFiniteVec3(a);
    const gx = hasLinearAccel ? g.x - a.x : g.x;
    const gy = hasLinearAccel ? g.y - a.y : g.y;
    const gz = hasLinearAccel ? g.z - a.z : g.z;
    const magnitude = Math.hypot(gx, gy, gz);

    if (magnitude > 1.0) {
      let rawRollRad: number;
      switch (physicalOrientation) {
        case 'landscape-left':
          rawRollRad = Math.atan2(-gy, -gx);
          break;
        case 'landscape-right':
          rawRollRad = Math.atan2(gy, gx);
          break;
        case 'portrait-upside-down':
          rawRollRad = Math.atan2(-gx, gy);
          break;
        case 'portrait':
        default:
          rawRollRad = Math.atan2(gx, -gy);
          break;
      }
      const rollDeg = clamp(rawRollRad * RAD_TO_DEG, -45, 45);
      const xyNorm = Math.hypot(gx, gy);
      const rearPitchDeg = Math.atan2(gz, xyNorm) * RAD_TO_DEG;
      const pitchDeg = clamp(
        cameraFacing === 'front' ? -rearPitchDeg : rearPitchDeg,
        -60,
        60
      );
      return { rollDeg, pitchDeg };
    }
  }

  const rot = sample.rotation;
  if (rot && Number.isFinite(rot.beta) && Number.isFinite(rot.gamma)) {
    const rollDeg = clamp(rot.gamma * RAD_TO_DEG, -45, 45);
    // Attitude pitch is +pi/2 when upright portrait; tilting top forward varies around pi/2.
    const rearPitchDeg = 90 - rot.beta * RAD_TO_DEG;
    const pitchDeg = clamp(
      cameraFacing === 'front' ? -rearPitchDeg : rearPitchDeg,
      -60,
      60
    );
    return { rollDeg, pitchDeg };
  }

  return null;
}

export function smoothAngles(
  prev: OrientationAngles | null,
  next: OrientationAngles,
  alpha = 0.22
): OrientationAngles {
  if (!prev) {
    return next;
  }
  const factor = clamp(alpha, 0.05, 1);
  return {
    rollDeg: prev.rollDeg + (next.rollDeg - prev.rollDeg) * factor,
    pitchDeg: prev.pitchDeg + (next.pitchDeg - prev.pitchDeg) * factor
  };
}

export function getAngleTargetProfile(targetAngle?: PoseCameraAngle | null): AngleTargetProfile {
  switch (targetAngle) {
    case 'low_angle':
      return {
        label: 'LOW ANGLE',
        rollToleranceDeg: 3.5,
        pitchMinDeg: 7,
        pitchMaxDeg: 24,
        lockedText: 'Low angle locked',
        defaultCue: 'Lower phone & tilt camera slightly up'
      };
    case 'high_angle':
      return {
        label: 'HIGH ANGLE',
        rollToleranceDeg: 3.5,
        pitchMinDeg: -24,
        pitchMaxDeg: -7,
        lockedText: 'High angle locked',
        defaultCue: 'Raise phone & angle camera slightly down'
      };
    case 'side_angle':
      return {
        label: 'SIDE ANGLE',
        rollToleranceDeg: 3.0,
        pitchMinDeg: -10,
        pitchMaxDeg: 10,
        lockedText: 'Horizon & angle locked',
        defaultCue: 'Step 45° to the side · keep level'
      };
    case 'over_shoulder':
      return {
        label: 'OVER SHOULDER',
        rollToleranceDeg: 3.0,
        pitchMinDeg: -10,
        pitchMaxDeg: 10,
        lockedText: 'Horizon & angle locked',
        defaultCue: 'Frame behind shoulder · keep level'
      };
    case 'eye_level':
      return {
        label: 'EYE LEVEL',
        rollToleranceDeg: 3.0,
        pitchMinDeg: -8,
        pitchMaxDeg: 8,
        lockedText: 'Eye level locked',
        defaultCue: 'Hold phone upright at chest-to-eye level'
      };
    default:
      return {
        label: 'HORIZON',
        rollToleranceDeg: 2.5,
        pitchMinDeg: null,
        pitchMaxDeg: null,
        lockedText: 'Horizon level',
        defaultCue: 'Level the horizon bar'
      };
  }
}

export function formatHorizonDeg(rollDeg: number): string {
  if (Math.abs(rollDeg) < 0.3) {
    return '0.0°';
  }
  const sign = rollDeg > 0 ? '+' : '';
  return `${sign}${rollDeg.toFixed(1)}°`;
}

export function evaluateCameraOrientation(
  angles: OrientationAngles,
  targetAngle?: PoseCameraAngle | null
): CameraOrientationEvaluation {
  const profile = getAngleTargetProfile(targetAngle);
  const absRoll = Math.abs(angles.rollDeg);
  const isHorizonLevel = absRoll <= profile.rollToleranceDeg;

  const hasPitchTarget = profile.pitchMinDeg !== null && profile.pitchMaxDeg !== null;
  const pitchMin = profile.pitchMinDeg ?? -90;
  const pitchMax = profile.pitchMaxDeg ?? 90;
  const isPitchInRange =
    !hasPitchTarget || (angles.pitchDeg >= pitchMin && angles.pitchDeg <= pitchMax);

  const pitchDistanceDeg = !hasPitchTarget
    ? 0
    : angles.pitchDeg < pitchMin
      ? pitchMin - angles.pitchDeg
      : angles.pitchDeg > pitchMax
        ? angles.pitchDeg - pitchMax
        : 0;

  let alignmentState: OrientationAlignmentState = 'adjust';
  if (isHorizonLevel && isPitchInRange) {
    alignmentState = 'locked';
  } else if (absRoll <= profile.rollToleranceDeg * 2 && pitchDistanceDeg <= 6) {
    alignmentState = 'close';
  }

  let cueText = profile.lockedText;
  if (alignmentState !== 'locked') {
    if (!isPitchInRange && hasPitchTarget) {
      if (targetAngle === 'low_angle') {
        cueText =
          angles.pitchDeg < pitchMin
            ? 'Lower phone & tilt camera slightly up'
            : 'Ease upward tilt slightly';
      } else if (targetAngle === 'high_angle') {
        cueText =
          angles.pitchDeg > pitchMax
            ? 'Raise phone & angle camera slightly down'
            : 'Ease downward tilt slightly';
      } else if (angles.pitchDeg < pitchMin) {
        cueText = 'Tilt phone slightly up';
      } else {
        cueText = 'Tilt phone slightly down';
      }
    } else if (!isHorizonLevel) {
      cueText = angles.rollDeg > 0 ? 'Tilt slightly left to level' : 'Tilt slightly right to level';
    } else {
      cueText = profile.defaultCue;
    }
  }

  const pitchCenter = hasPitchTarget ? (pitchMin + pitchMax) / 2 : 0;
  const pitchSpan = hasPitchTarget ? Math.max(12, (pitchMax - pitchMin) / 2 + 12) : 20;
  const pitchOffsetNormalized = clamp((angles.pitchDeg - pitchCenter) / pitchSpan, -1, 1);

  const showPitchGauge =
    targetAngle === 'low_angle' || targetAngle === 'high_angle' || targetAngle === 'eye_level';

  return {
    rollDeg: angles.rollDeg,
    pitchDeg: angles.pitchDeg,
    isHorizonLevel,
    isPitchInRange,
    alignmentState,
    cueText,
    targetLabel: profile.label,
    horizonLabel: formatHorizonDeg(angles.rollDeg),
    pitchOffsetNormalized,
    showPitchGauge
  };
}
