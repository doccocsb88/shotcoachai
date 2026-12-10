import * as ScreenOrientation from 'expo-screen-orientation';
import { useEffect, useRef } from 'react';
import { Animated, Dimensions, StyleSheet } from 'react-native';

import {
  CAMERA_ROTATION_BACKGROUND,
  useCameraRotationActive
} from './useCameraScreenOrientation';

/**
 * Light dim only: the native/root backgrounds are already black (fix A), so the
 * curtain just softens the layout jump instead of blacking out the camera.
 */
const PEAK_OPACITY = 0.45;
const HOLD_MS = 160;
const FADE_OUT_MS = 260;

/**
 * Full-screen black curtain shown while the interface is rotating on camera
 * screens. React Native re-lays out asynchronously after UIKit has already
 * started rotating the window, so for a few frames the old portrait-sized
 * tree is visible inside the landscape container. The curtain hides that
 * mismatch and fades out once the new layout has settled.
 */
export function CameraRotationCurtain() {
  const rotationActive = useCameraRotationActive();
  const opacity = useRef(new Animated.Value(0)).current;
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!rotationActive) {
      opacity.stopAnimation();
      opacity.setValue(0);
      return;
    }

    let lastIsLandscape: boolean | null = null;

    const cover = () => {
      opacity.stopAnimation();
      opacity.setValue(PEAK_OPACITY);
      if (hideTimer.current) clearTimeout(hideTimer.current);
      hideTimer.current = setTimeout(() => {
        hideTimer.current = null;
        requestAnimationFrame(() => {
          Animated.timing(opacity, {
            toValue: 0,
            duration: FADE_OUT_MS,
            useNativeDriver: true
          }).start();
        });
      }, HOLD_MS);
    };

    const { width, height } = Dimensions.get('window');
    lastIsLandscape = width > height;

    const onDimensions = ({ window }: { window: { width: number; height: number } }) => {
      const isLandscape = window.width > window.height;
      if (isLandscape === lastIsLandscape) return;
      lastIsLandscape = isLandscape;
      cover();
    };

    const dimensionsSub = Dimensions.addEventListener('change', onDimensions);
    // Fires as soon as native reports the new interface orientation — often
    // earlier than the Dimensions event, which reduces the visible flash.
    const orientationSub = ScreenOrientation.addOrientationChangeListener((event) => {
      const o = event.orientationInfo.orientation;
      const isLandscape =
        o === ScreenOrientation.Orientation.LANDSCAPE_LEFT ||
        o === ScreenOrientation.Orientation.LANDSCAPE_RIGHT;
      const isPortrait =
        o === ScreenOrientation.Orientation.PORTRAIT_UP ||
        o === ScreenOrientation.Orientation.PORTRAIT_DOWN;
      if (!isLandscape && !isPortrait) return;
      if (isLandscape === lastIsLandscape) return;
      lastIsLandscape = isLandscape;
      cover();
    });

    return () => {
      dimensionsSub.remove();
      ScreenOrientation.removeOrientationChangeListener(orientationSub);
      if (hideTimer.current) {
        clearTimeout(hideTimer.current);
        hideTimer.current = null;
      }
    };
  }, [opacity, rotationActive]);

  if (!rotationActive) return null;

  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.curtain, { opacity }]}
    />
  );
}

const styles = StyleSheet.create({
  curtain: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: CAMERA_ROTATION_BACKGROUND,
    zIndex: 9999,
    elevation: 9999
  }
});
