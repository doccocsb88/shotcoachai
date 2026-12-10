import { useIsFocused } from '@react-navigation/native';
import * as ScreenOrientation from 'expo-screen-orientation';
import { useEffect } from 'react';
import { Platform } from 'react-native';

/**
 * Centralized screen orientation controller:
 * - Entire app stays locked to PORTRAIT_UP by default.
 * - Only focused camera screens (CameraScreen & LiveFilmCameraScreen) unlock
 *   ALL_BUT_UPSIDE_DOWN so users can shoot in Landscape Left / Landscape Right.
 * - Any full-screen non-camera overlay (Paywall, Settings, Legal WebView)
 *   temporarily forces PORTRAIT_UP until dismissed.
 */
let activeCameraTokenCount = 0;
let portraitOverrideCount = 0;
let lastAppliedLock: ScreenOrientation.OrientationLock | null = null;

function applyEffectiveOrientationLock(force = false): void {
  if (Platform.OS === 'web') return;

  const targetLock =
    activeCameraTokenCount > 0 && portraitOverrideCount === 0
      ? ScreenOrientation.OrientationLock.DEFAULT
      : ScreenOrientation.OrientationLock.PORTRAIT_UP;

  if (!force && lastAppliedLock === targetLock) {
    return;
  }

  lastAppliedLock = targetLock;
  void ScreenOrientation.lockAsync(targetLock).catch(() => {
    // Ignore on simulators or platforms where native module is unavailable.
  });
}

/**
 * Call once at app startup to guarantee PORTRAIT_UP on non-camera screens
 * (especially Android where manifest uses screenOrientation="unspecified").
 */
export function lockAppToPortrait(): void {
  applyEffectiveOrientationLock(true);
}

/**
 * Temporarily forces PORTRAIT_UP while a non-camera modal/overlay (e.g. Paywall,
 * Settings, Legal WebView) is presented over a camera screen.
 */
export function useForcePortraitOverlay(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    portraitOverrideCount += 1;
    applyEffectiveOrientationLock();
    return () => {
      portraitOverrideCount = Math.max(0, portraitOverrideCount - 1);
      applyEffectiveOrientationLock();
    };
  }, [active]);
}

/**
 * Enables portrait + landscape rotation while the host camera screen is focused.
 * Automatically re-locks to PORTRAIT_UP on blur or unmount.
 */
export function useCameraScreenOrientation(enabled = true): void {
  const isFocused = useIsFocused();
  const shouldAllowRotation = enabled && isFocused;

  useEffect(() => {
    if (!shouldAllowRotation) return;
    activeCameraTokenCount += 1;
    applyEffectiveOrientationLock();
    return () => {
      activeCameraTokenCount = Math.max(0, activeCameraTokenCount - 1);
      applyEffectiveOrientationLock();
    };
  }, [shouldAllowRotation]);
}
