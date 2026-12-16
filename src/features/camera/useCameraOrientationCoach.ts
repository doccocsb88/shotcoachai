import { DeviceMotion } from 'expo-sensors';
import { useEffect, useRef, useState } from 'react';

import { PoseCameraAngle } from '../../models/pose';
import { triggerHorizonLockHaptic } from './cameraHaptics';
import {
  CameraOrientationEvaluation,
  evaluateCameraOrientation,
  extractPortraitAngles,
  OrientationAngles,
  smoothAngles
} from './cameraOrientationMath';
import { PhysicalDeviceOrientation } from './useCameraIconRotation';

const UPDATE_INTERVAL_MS = 66; // ~15 Hz
const LOCK_HYSTERESIS_MS = 350;
const HAPTIC_COOLDOWN_MS = 2500;

interface UseCameraOrientationCoachOptions {
  enabled: boolean;
  targetAngle?: PoseCameraAngle | null;
  cameraFacing: 'front' | 'back';
  physicalOrientation?: PhysicalDeviceOrientation;
  hapticsEnabled?: boolean;
}

export function useCameraOrientationCoach({
  enabled,
  targetAngle = null,
  cameraFacing,
  physicalOrientation = 'portrait',
  hapticsEnabled = true
}: UseCameraOrientationCoachOptions): {
  isAvailable: boolean;
  evaluation: CameraOrientationEvaluation | null;
} {
  const [isAvailable, setIsAvailable] = useState<boolean>(true);
  const [evaluation, setEvaluation] = useState<CameraOrientationEvaluation | null>(null);

  const smoothedRef = useRef<OrientationAngles | null>(null);
  const lockedSinceRef = useRef<number | null>(null);
  const lastHapticAtRef = useRef<number>(0);
  const hapticFiredForLockRef = useRef<boolean>(false);
  const lastPublishedRef = useRef<CameraOrientationEvaluation | null>(null);

  useEffect(() => {
    smoothedRef.current = null;
    lockedSinceRef.current = null;
    hapticFiredForLockRef.current = false;
  }, [cameraFacing, physicalOrientation, targetAngle]);

  useEffect(() => {
    if (!enabled) {
      smoothedRef.current = null;
      lockedSinceRef.current = null;
      hapticFiredForLockRef.current = false;
      lastPublishedRef.current = null;
      setEvaluation(null);
      return;
    }

    let mounted = true;
    let subscription: { remove: () => void } | null = null;

    void DeviceMotion.isAvailableAsync()
      .then(available => {
        if (!mounted) return;
        setIsAvailable(available);
        if (!available) {
          setEvaluation(null);
          return;
        }

        DeviceMotion.setUpdateInterval(UPDATE_INTERVAL_MS);
        subscription = DeviceMotion.addListener(sample => {
          if (!mounted) return;
          const rawAngles = extractPortraitAngles(sample, cameraFacing, physicalOrientation);
          if (!rawAngles) return;

          const smoothed = smoothAngles(smoothedRef.current, rawAngles);
          smoothedRef.current = smoothed;
          const nextEval = evaluateCameraOrientation(smoothed, targetAngle);
          const now = Date.now();

          if (nextEval.alignmentState === 'locked') {
            if (lockedSinceRef.current === null) {
              lockedSinceRef.current = now;
            }
            if (
              hapticsEnabled &&
              !hapticFiredForLockRef.current &&
              now - lockedSinceRef.current >= LOCK_HYSTERESIS_MS &&
              now - lastHapticAtRef.current >= HAPTIC_COOLDOWN_MS
            ) {
              hapticFiredForLockRef.current = true;
              lastHapticAtRef.current = now;
              triggerHorizonLockHaptic(hapticsEnabled, Boolean(targetAngle));
            }
          } else {
            lockedSinceRef.current = null;
            hapticFiredForLockRef.current = false;
          }

          const prev = lastPublishedRef.current;
          const shouldPublish =
            !prev ||
            prev.alignmentState !== nextEval.alignmentState ||
            prev.cueText !== nextEval.cueText ||
            prev.targetLabel !== nextEval.targetLabel ||
            Math.abs(prev.rollDeg - nextEval.rollDeg) >= 0.5 ||
            Math.abs(prev.pitchDeg - nextEval.pitchDeg) >= 0.5;

          if (shouldPublish) {
            lastPublishedRef.current = nextEval;
            setEvaluation(nextEval);
          }
        });
      })
      .catch(() => {
        if (mounted) {
          setIsAvailable(false);
          setEvaluation(null);
        }
      });

    return () => {
      mounted = false;
      subscription?.remove();
    };
  }, [cameraFacing, enabled, hapticsEnabled, physicalOrientation, targetAngle]);

  return {
    isAvailable,
    evaluation
  };
}
