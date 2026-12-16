import { useIsFocused } from '@react-navigation/native';
import { Accelerometer } from 'expo-sensors';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  NativeEventEmitter,
  NativeModules,
  Platform
} from 'react-native';

export type PhysicalDeviceOrientation =
  | 'portrait'
  | 'landscape-left'
  | 'landscape-right'
  | 'portrait-upside-down';

type NativeCameraOrientationModule = {
  getCurrentOrientation?: () => Promise<string>;
  addListener?: (eventName: string) => void;
  removeListeners?: (count: number) => void;
};

function isPhysicalDeviceOrientation(value: unknown): value is PhysicalDeviceOrientation {
  return (
    value === 'portrait' ||
    value === 'landscape-left' ||
    value === 'landscape-right' ||
    value === 'portrait-upside-down'
  );
}

export type IconRotateStyle = {
  transform: Array<{ rotate: Animated.AnimatedInterpolation<string> }>;
};

export interface CameraIconRotationState {
  orientation: PhysicalDeviceOrientation;
  iconRotateStyle: IconRotateStyle;
}

const UPDATE_INTERVAL_MS = 120;
const SMOOTH_ALPHA = 0.35;
const MIN_GRAVITY_XY_NORM = 0.45;
const ANIMATION_DURATION_MS = 240;

function targetDegreesForOrientation(orientation: PhysicalDeviceOrientation): number {
  switch (orientation) {
    case 'landscape-left':
      return 90;
    case 'landscape-right':
      return -90;
    case 'portrait-upside-down':
      return 180;
    case 'portrait':
    default:
      return 0;
  }
}

function classifyOrientationWithHysteresis(
  gx: number,
  gy: number,
  current: PhysicalDeviceOrientation
): PhysicalDeviceOrientation {
  const xyNorm = Math.hypot(gx, gy);
  if (xyNorm < MIN_GRAVITY_XY_NORM) {
    return current;
  }

  const gravityAngleDeg = Math.atan2(gx, -gy) * (180 / Math.PI);
  const absAngle = Math.abs(gravityAngleDeg);

  if (absAngle <= 30) {
    return 'portrait';
  }
  if (gravityAngleDeg >= 60 && gravityAngleDeg <= 120) {
    return 'landscape-right';
  }
  if (gravityAngleDeg <= -60 && gravityAngleDeg >= -120) {
    return 'landscape-left';
  }
  if (absAngle >= 150) {
    return 'portrait-upside-down';
  }
  return current;
}

/**
 * Tracks physical device orientation while the camera UI remains portrait-locked,
 * returning a smooth shortest-path animated rotation transform (like iPhone Camera icons).
 *
 * Uses the native iOS CameraOrientationModule (single shared CMMotionManager with
 * UIDeviceOrientation simulator fallback) when available, and expo-sensors Accelerometer
 * elsewhere.
 */
export function useCameraIconRotation(options?: {
  enabled?: boolean;
}): CameraIconRotationState {
  const enabled = options?.enabled ?? true;
  const isFocused = useIsFocused();
  const active = enabled && isFocused && Platform.OS !== 'web';

  const [orientation, setOrientation] = useState<PhysicalDeviceOrientation>('portrait');
  const orientationRef = useRef<PhysicalDeviceOrientation>('portrait');
  const smoothedGravityRef = useRef<{ x: number; y: number } | null>(null);
  const rotationAnim = useRef(new Animated.Value(0)).current;
  const visualDegRef = useRef(0);
  const hasAnimatedOnceRef = useRef(false);

  useEffect(() => {
    if (!active) {
      smoothedGravityRef.current = null;
      return;
    }

    let mounted = true;

    const commitOrientation = (next: PhysicalDeviceOrientation) => {
      if (!mounted || next === orientationRef.current) return;
      orientationRef.current = next;
      setOrientation(next);
    };

    const nativeOrientationModule =
      Platform.OS === 'ios'
        ? (NativeModules.CameraOrientationModule as NativeCameraOrientationModule | undefined)
        : undefined;

    if (nativeOrientationModule) {
      const emitter = new NativeEventEmitter(nativeOrientationModule as never);
      const nativeSub = emitter.addListener(
        'onPhysicalOrientationChange',
        (event: { orientation?: unknown } | undefined) => {
          if (isPhysicalDeviceOrientation(event?.orientation)) {
            commitOrientation(event.orientation);
          }
        }
      );

      if (typeof nativeOrientationModule.getCurrentOrientation === 'function') {
        void nativeOrientationModule
          .getCurrentOrientation()
          .then(current => {
            if (isPhysicalDeviceOrientation(current)) {
              commitOrientation(current);
            }
          })
          .catch(() => {
            // Ignore transient native bridge errors.
          });
      }

      return () => {
        mounted = false;
        nativeSub.remove();
      };
    }

    let subscription: { remove: () => void } | null = null;
    const platformSign = Platform.OS === 'android' ? -1 : 1;

    void Accelerometer.isAvailableAsync()
      .then(available => {
        if (!mounted || !available) return;
        Accelerometer.setUpdateInterval(UPDATE_INTERVAL_MS);
        subscription = Accelerometer.addListener(sample => {
          if (!mounted) return;
          if (
            !Number.isFinite(sample.x) ||
            !Number.isFinite(sample.y)
          ) {
            return;
          }

          const gx = sample.x * platformSign;
          const gy = sample.y * platformSign;
          const prev = smoothedGravityRef.current;
          const sx = prev ? prev.x + (gx - prev.x) * SMOOTH_ALPHA : gx;
          const sy = prev ? prev.y + (gy - prev.y) * SMOOTH_ALPHA : gy;
          smoothedGravityRef.current = { x: sx, y: sy };

          const nextOrientation = classifyOrientationWithHysteresis(
            sx,
            sy,
            orientationRef.current
          );
          commitOrientation(nextOrientation);
        });
      })
      .catch(() => {
        // Ignore on simulators or platforms without accelerometer access.
      });

    return () => {
      mounted = false;
      subscription?.remove();
    };
  }, [active]);

  useEffect(() => {
    const targetDeg = targetDegreesForOrientation(orientation);
    const current = visualDegRef.current;
    const delta = ((targetDeg - current + 540) % 360) - 180;
    if (!hasAnimatedOnceRef.current) {
      hasAnimatedOnceRef.current = true;
      if (delta === 0) return;
    }

    const nextDeg = current + delta;
    visualDegRef.current = nextDeg;

    Animated.timing(rotationAnim, {
      toValue: nextDeg,
      duration: ANIMATION_DURATION_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true
    }).start(({ finished }) => {
      if (!finished) return;
      if (Math.abs(visualDegRef.current) > 180) {
        const normalized = (((visualDegRef.current + 180) % 360) + 360) % 360 - 180;
        visualDegRef.current = normalized;
        rotationAnim.setValue(normalized);
      }
    });
  }, [orientation, rotationAnim]);

  const iconRotateStyle = useMemo<IconRotateStyle>(() => {
    const rotate = rotationAnim.interpolate({
      inputRange: [-720, 720],
      outputRange: ['-720deg', '720deg']
    });
    return { transform: [{ rotate }] };
  }, [rotationAnim]);

  return {
    orientation,
    iconRotateStyle
  };
}
