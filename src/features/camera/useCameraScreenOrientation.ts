import { useIsFocused } from '@react-navigation/native';
import * as ScreenOrientation from 'expo-screen-orientation';
import * as SystemUI from 'expo-system-ui';
import { useEffect, useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

/**
 * Centralized screen orientation controller:
 * - Entire app stays locked to PORTRAIT_UP by default.
 * - Only focused camera screens (CameraScreen & LiveFilmCameraScreen) unlock
 *   ALL_BUT_UPSIDE_DOWN so users can shoot in Landscape Left / Landscape Right.
 * - Any full-screen non-camera overlay (Paywall, Settings, Legal WebView)
 *   temporarily forces PORTRAIT_UP until dismissed.
 *
 * While rotation is allowed, the native root view / window background is
 * switched to black so the area exposed during the iOS rotation animation
 * (before React Native re-lays out) blends with the dark camera UI instead of
 * flashing the light theme / system white.
 */
export const CAMERA_ROTATION_BACKGROUND = '#000000';

let activeCameraTokenCount = 0;
let portraitOverrideCount = 0;
let lastAppliedLock: ScreenOrientation.OrientationLock | null = null;
let appRootBackgroundColor: string | null = null;
let lastAppliedRootBackground: string | null = null;

const rotationListeners = new Set<() => void>();

function isRotationAllowed(): boolean {
  return activeCameraTokenCount > 0 && portraitOverrideCount === 0;
}

function applyRootBackground(): void {
  if (Platform.OS === 'web') return;
  const target = isRotationAllowed() ? CAMERA_ROTATION_BACKGROUND : appRootBackgroundColor;
  if (!target || target === lastAppliedRootBackground) return;
  lastAppliedRootBackground = target;
  void SystemUI.setBackgroundColorAsync(target).catch(() => {
    // Native module may be unavailable (e.g. stale dev client) — ignore.
  });
}

function applyEffectiveOrientationLock(force = false): void {
  if (Platform.OS === 'web') return;

  applyRootBackground();

  const targetLock = isRotationAllowed()
    ? ScreenOrientation.OrientationLock.DEFAULT
    : ScreenOrientation.OrientationLock.PORTRAIT_UP;

  if (!force && lastAppliedLock === targetLock) {
    return;
  }

  lastAppliedLock = targetLock;
  rotationListeners.forEach((listener) => listener());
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
 * Registers the theme background used for the native root view whenever
 * camera rotation is NOT active (keeps light/dark theme correct elsewhere).
 */
export function setAppRootBackgroundColor(color: string): void {
  appRootBackgroundColor = color;
  applyRootBackground();
}

function subscribeRotation(listener: () => void): () => void {
  rotationListeners.add(listener);
  return () => {
    rotationListeners.delete(listener);
  };
}

/** True while a focused camera screen allows portrait ⇄ landscape rotation. */
export function useCameraRotationActive(): boolean {
  return useSyncExternalStore(subscribeRotation, isRotationAllowed, isRotationAllowed);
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
