import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Animated,
  LayoutChangeEvent,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  View
} from 'react-native';
import { ArrowCounterClockwise, UserFocus } from 'phosphor-react-native';

import { useV3Theme } from '../../core/store/studioThemeStore';
import { useI18n } from '../../i18n';
import { Pose } from '../../models/pose';
import { OverlayOpacitySlider } from '../pose-collection/components/OverlayOpacitySlider';
import { PoseAssetImage } from '../pose-collection/components/PoseAssetImage';
import { PoseCameraPoseStrip } from '../pose-collection/components/PoseCameraPoseStrip';
import { POSE_EYES } from '../pose-collection/poseEyes';
import { triggerControlHaptic } from './cameraHaptics';
import { buildCompositionGeometry } from './compositionGuides';
import {
  DEFAULT_POSE_GUIDE_TRANSFORM,
  getPoseAnchor,
  readTouches,
  snapPoseGuideTransform,
  stepPoseGuideTransform,
  type PoseGuideSnap,
  type PoseGuideTransform,
  type TouchFrame
} from './poseGuideTransform';
import { getLockTargets } from './powerPointLock';
import { IconRotateStyle, PhysicalDeviceOrientation } from './useCameraIconRotation';

const OVERLAY_SIDE_INSET = 16;
const GESTURE_HINT_MS = 4000;


interface PoseSilhouetteOverlayProps {
  pose: Pose;
  top: number;
  bottom: number;
  opacity: number;
  mirrored: boolean;
  /** Owned by the screen, so the placement survives hiding the outline or switching pose. */
  transform: PoseGuideTransform;
  onChangeTransform: (transform: PoseGuideTransform) => void;
  orientation?: PhysicalDeviceOrientation;
  iconRotateStyle?: IconRotateStyle;
}

/**
 * Renders the semi-transparent pose guide silhouette. Drag moves it, pinch resizes it, and it
 * snaps to the selected composition guide: close framings by the eyes on both axes, full bodies
 * by the body on the vertical lines. Couples and groups only snap to the middle.
 */
export function PoseSilhouetteOverlay({
  pose,
  top,
  bottom,
  opacity,
  mirrored,
  transform,
  onChangeTransform,
  orientation = 'portrait',
  iconRotateStyle
}: PoseSilhouetteOverlayProps) {
  const { t } = useI18n();
  const { prefHaptic, compositionGuide, compositionGuideVariant } = useV3Theme();
  const [containerSize, setContainerSize] = useState<{ width: number; height: number } | null>(null);

  const handleLayout = useCallback((event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    if (width <= 0 || height <= 0) return;
    setContainerSize(prev =>
      prev && Math.abs(prev.width - width) < 0.5 && Math.abs(prev.height - height) < 0.5
        ? prev
        : { width, height }
    );
  }, []);

  const isLandscape = orientation === 'landscape-left' || orientation === 'landscape-right';

  const snap = useMemo<PoseGuideSnap>(() => {
    // The photo's horizontal axis is the screen's vertical one in landscape.
    const homeAxis = isLandscape ? 'y' : 'x';
    const eyes = POSE_EYES[pose.id];
    const free: PoseGuideSnap = { anchor: { x: 0, y: 0 }, xTargets: [], yTargets: [], homeAxis };
    if (!containerSize || pose.subjectCount !== 1) return free;

    const { width, height } = containerSize;
    const screenWidth = width + OVERLAY_SIDE_INSET * 2;
    const targets = getLockTargets(
      compositionGuide,
      buildCompositionGeometry(
        compositionGuide,
        screenWidth,
        top + height + bottom,
        compositionGuideVariant
      )
    );
    const xTargets = targets.map(target => target.x - screenWidth / 2);
    const yTargets = targets.flatMap(target =>
      target.y === null ? [] : [target.y - (top + height / 2)]
    );
    if (eyes) {
      const anchor = getPoseAnchor(eyes, Math.min(width, height), mirrored, orientation);
      return { anchor, xTargets, yTargets, homeAxis };
    }
    return isLandscape ? { ...free, yTargets } : { ...free, xTargets };
  }, [
    bottom,
    compositionGuide,
    compositionGuideVariant,
    containerSize,
    isLandscape,
    mirrored,
    orientation,
    pose,
    top
  ]);

  const translate = useRef(new Animated.ValueXY({ x: transform.x, y: transform.y })).current;
  const scale = useRef(new Animated.Value(transform.scale)).current;
  const [showHint, setShowHint] = useState(true);

  useEffect(() => {
    translate.setValue({ x: transform.x, y: transform.y });
    scale.setValue(transform.scale);
  }, [scale, transform, translate]);

  useEffect(() => {
    const timer = setTimeout(() => setShowHint(false), GESTURE_HINT_MS);
    return () => clearTimeout(timer);
  }, []);

  const latest = useRef({ containerSize, onChangeTransform, prefHaptic, snap, transform });
  latest.current = { containerSize, onChangeTransform, prefHaptic, snap, transform };

  const panResponder = useMemo(() => {
    let touch: TouchFrame | null = null;
    let raw = latest.current.transform;
    let snapped = snapPoseGuideTransform(raw, latest.current.snap);
    let shown = raw;

    const finish = () => {
      touch = null;
      latest.current.onChangeTransform(shown);
    };

    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: event => {
        touch = readTouches(event.nativeEvent.touches);
        raw = latest.current.transform;
        shown = raw;
        snapped = snapPoseGuideTransform(raw, latest.current.snap);
        setShowHint(false);
      },
      onPanResponderMove: event => {
        const { containerSize: size, snap: currentSnap } = latest.current;
        const next = readTouches(event.nativeEvent.touches);
        if (!size || !next) return;
        if (touch) raw = stepPoseGuideTransform(raw, touch, next, size, currentSnap.anchor);
        touch = next;

        const result = snapPoseGuideTransform(raw, currentSnap);
        const caughtX = result.xIndex >= 0 && result.xIndex !== snapped.xIndex;
        const caughtY = result.yIndex >= 0 && result.yIndex !== snapped.yIndex;
        if (caughtX || caughtY) triggerControlHaptic(latest.current.prefHaptic);
        snapped = result;
        shown = result.transform;
        translate.setValue({ x: shown.x, y: shown.y });
        scale.setValue(shown.scale);
      },
      onPanResponderRelease: finish,
      onPanResponderTerminate: finish
    });
  }, [scale, translate]);

  if (!pose.overlayImage) {
    return null;
  }

  const isAdjusted = transform.x !== 0 || transform.y !== 0 || transform.scale !== 1;
  const rotatedFrameStyle = containerSize
    ? {
        width: isLandscape ? containerSize.height : containerSize.width,
        height: isLandscape ? containerSize.width : containerSize.height
      }
    : styles.overlayFrameFull;

  return (
    <View
      onLayout={handleLayout}
      {...panResponder.panHandlers}
      style={[
        styles.overlayLayer,
        {
          top,
          bottom
        }
      ]}
    >
      <Animated.View
        pointerEvents="none"
        style={[styles.overlayPlacement, { transform: [...translate.getTranslateTransform(), { scale }] }]}
      >
        <Animated.View style={[rotatedFrameStyle, iconRotateStyle]}>
          <PoseAssetImage
            key={pose.overlayImage.assetKey}
            asset={pose.overlayImage}
            contentFit="contain"
            transition={0}
            priority="high"
            style={[
              styles.overlayImage,
              {
                opacity,
                transform: [{ scaleX: mirrored ? -1 : 1 }]
              }
            ]}
          />
        </Animated.View>
      </Animated.View>

      {isAdjusted ? (
        <Pressable
          accessibilityRole="button"
          hitSlop={8}
          onPress={() => {
            triggerControlHaptic(prefHaptic);
            onChangeTransform(DEFAULT_POSE_GUIDE_TRANSFORM);
          }}
          style={({ pressed }) => [styles.guidePill, pressed && styles.pressed]}
        >
          <ArrowCounterClockwise size={14} color="#FFFFFF" weight="bold" />
          <Text style={styles.guidePillText}>{t('camera.poseGuideReset')}</Text>
        </Pressable>
      ) : showHint ? (
        <View pointerEvents="none" style={styles.guidePill}>
          <Text style={styles.guidePillText}>{t('camera.poseGuideHint')}</Text>
        </View>
      ) : null}
    </View>
  );
}

interface PoseGuideBottomDeckProps {
  pose: Pose;
  collectionPoses: Pose[];
  overlayOpacity: number;
  isOverlayHidden: boolean;
  isCapturing: boolean;
  bottomPadding: number;
  iconRotateStyle?: IconRotateStyle;
  zoomDial: ReactNode;
  onChangeOpacity: (value: number) => void;
  onSelectPose: (pose: Pose) => void;
  onOpenPoseCollections?: () => void;
  isPoseLocked?: (pose: Pose, index: number) => boolean;
  onCapture: () => void;
}

/**
 * Renders the Pose Guide bottom controls (zoom, opacity slider, pose strip, and shutter bar).
 */
export function PoseGuideBottomDeck({
  pose,
  collectionPoses,
  overlayOpacity,
  isOverlayHidden,
  isCapturing,
  bottomPadding,
  iconRotateStyle,
  zoomDial,
  onChangeOpacity,
  onSelectPose,
  onOpenPoseCollections,
  isPoseLocked,
  onCapture
}: PoseGuideBottomDeckProps) {
  const { tokens } = useV3Theme();
  const showPoseStrip = collectionPoses.length > 1;

  return (
    <LinearGradient
      colors={['transparent', 'rgba(6,8,12,0.34)', 'rgba(6,8,12,0.58)']}
      locations={[0, 0.42, 1]}
      style={[styles.bottomDeck, { paddingBottom: bottomPadding }]}
    >
      {zoomDial}

      {/* Guide Opacity Slider */}
      <View style={styles.sliderRow}>
        <View
          pointerEvents={isOverlayHidden ? 'none' : 'auto'}
          style={[styles.sliderPill, isOverlayHidden && styles.sliderDisabled]}
        >
          <OverlayOpacitySlider value={overlayOpacity} onChange={onChangeOpacity} />
        </View>
      </View>

      {/* Quick Pose Strip */}
      {showPoseStrip ? (
        <PoseCameraPoseStrip
          poses={collectionPoses}
          selectedPoseId={pose.id}
          onSelectPose={onSelectPose}
          iconRotateStyle={iconRotateStyle}
          isPoseLocked={isPoseLocked}
        />
      ) : null}

      {/* Primary Shutter Row */}
      <View style={styles.shutterBar}>
        <View style={styles.deckSquareSpacer} />

        <Pressable
          disabled={isCapturing}
          onPress={onCapture}
          style={({ pressed }) => [
            styles.shutterOuter,
            { borderColor: tokens.accent },
            (pressed || isCapturing) && styles.shutterPressed
          ]}
          accessibilityLabel="Capture photo"
          accessibilityRole="button"
        >
          <View style={styles.shutterInnerWhite}>
            <View
              style={[
                styles.shutterCenterDot,
                { backgroundColor: tokens.accent }
              ]}
            />
          </View>
        </Pressable>

        {onOpenPoseCollections ? (
          <Pressable
            onPress={onOpenPoseCollections}
            style={({ pressed }) => [styles.deckSquareBtn, pressed && styles.pressed]}
            accessibilityLabel="Pose Collections"
            accessibilityRole="button"
          >
            <Animated.View style={iconRotateStyle}>
              <UserFocus size={21} color="#FFFFFF" weight="bold" />
            </Animated.View>
          </Pressable>
        ) : (
          <View style={styles.deckSquareSpacer} />
        )}
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  overlayLayer: {
    alignItems: 'center',
    justifyContent: 'center',
    left: OVERLAY_SIDE_INSET,
    position: 'absolute',
    right: OVERLAY_SIDE_INSET
  },
  overlayPlacement: {
    alignItems: 'center',
    height: '100%',
    justifyContent: 'center',
    width: '100%'
  },
  guidePill: {
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.64)',
    borderColor: 'rgba(255, 255, 255, 0.18)',
    borderRadius: 999,
    borderWidth: 1,
    bottom: 8,
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    position: 'absolute'
  },
  guidePillText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700'
  },
  overlayFrameFull: {
    height: '100%',
    width: '100%'
  },
  overlayImage: {
    height: '100%',
    width: '100%'
  },
  bottomDeck: {
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 22,
    zIndex: 20
  },
  sliderRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8
  },
  sliderPill: {
    backgroundColor: 'rgba(255,255,255,0.10)',
    borderColor: 'rgba(255,255,255,0.16)',
    borderRadius: 999,
    borderWidth: 1,
    flex: 1,
    paddingHorizontal: 16,
    paddingVertical: 4
  },
  sliderDisabled: {
    opacity: 0.42
  },
  shutterBar: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingTop: 2
  },
  deckSquareBtn: {
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.10)',
    borderColor: 'rgba(255,255,255,0.22)',
    borderCurve: 'continuous',
    borderRadius: 16,
    borderWidth: 1,
    height: 48,
    justifyContent: 'center',
    width: 48
  },
  deckSquareSpacer: {
    height: 48,
    width: 48
  },
  shutterOuter: {
    alignItems: 'center',
    borderRadius: 36,
    borderWidth: 3,
    height: 72,
    justifyContent: 'center',
    padding: 4,
    width: 72
  },
  shutterInnerWhite: {
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 30,
    height: '100%',
    justifyContent: 'center',
    width: '100%'
  },
  shutterCenterDot: {
    borderRadius: 10,
    height: 20,
    width: 20
  },
  pressed: {
    opacity: 0.74
  },
  shutterPressed: {
    opacity: 0.85,
    transform: [{ scale: 0.95 }]
  }
});
