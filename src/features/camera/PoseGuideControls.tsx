import { LinearGradient } from 'expo-linear-gradient';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import {
  Eye,
  EyeSlash,
  FlipHorizontal,
  UserFocus
} from 'phosphor-react-native';

import { useV3Theme } from '../../core/store/studioThemeStore';
import { Pose } from '../../models/pose';
import { OverlayOpacitySlider } from '../pose-collection/components/OverlayOpacitySlider';
import { PoseAssetImage } from '../pose-collection/components/PoseAssetImage';
import { PoseCameraPoseStrip } from '../pose-collection/components/PoseCameraPoseStrip';
import { IconRotateStyle } from './useCameraIconRotation';

interface PoseSilhouetteOverlayProps {
  pose: Pose;
  top: number;
  bottom: number;
  opacity: number;
  mirrored: boolean;
}

/**
 * Renders the semi-transparent pose guide silhouette centered inside the viewfinder frame.
 */
export function PoseSilhouetteOverlay({
  pose,
  top,
  bottom,
  opacity,
  mirrored
}: PoseSilhouetteOverlayProps) {
  if (!pose.overlayImage) {
    return null;
  }

  return (
    <View
      pointerEvents="none"
      style={[
        styles.overlayLayer,
        {
          top,
          bottom
        }
      ]}
    >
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
    </View>
  );
}

interface PoseGuideBottomDeckProps {
  pose: Pose;
  collectionPoses: Pose[];
  overlayOpacity: number;
  isOverlayHidden: boolean;
  isOverlayMirrored: boolean;
  isCapturing: boolean;
  bottomPadding: number;
  iconRotateStyle?: IconRotateStyle;
  onChangeOpacity: (value: number) => void;
  onToggleHidden: () => void;
  onToggleMirrored: () => void;
  onSelectPose: (pose: Pose) => void;
  onOpenPoseCollections?: () => void;
  onCapture: () => void;
}

/**
 * Renders the Pose Guide bottom controls (opacity slider, pose strip, and shutter bar).
 */
export function PoseGuideBottomDeck({
  pose,
  collectionPoses,
  overlayOpacity,
  isOverlayHidden,
  isOverlayMirrored,
  isCapturing,
  bottomPadding,
  iconRotateStyle,
  onChangeOpacity,
  onToggleHidden,
  onToggleMirrored,
  onSelectPose,
  onOpenPoseCollections,
  onCapture
}: PoseGuideBottomDeckProps) {
  const { tokens } = useV3Theme();
  const showPoseStrip = collectionPoses.length > 1;

  return (
    <LinearGradient
      colors={['transparent', 'rgba(6,8,12,0.88)', '#06080C']}
      locations={[0, 0.35, 1]}
      style={[styles.bottomDeck, { paddingBottom: bottomPadding }]}
    >
      {/* Guide Opacity Slider + Mirror & Hide Overlay Buttons */}
      <View style={styles.sliderRow}>
        <View style={styles.sliderPill}>
          <OverlayOpacitySlider value={overlayOpacity} onChange={onChangeOpacity} />
        </View>

        <Pressable
          onPress={onToggleMirrored}
          style={({ pressed }) => [
            styles.eyeBtn,
            isOverlayMirrored && {
              backgroundColor: tokens.accentSoft,
              borderColor: tokens.accent
            },
            pressed && styles.pressed
          ]}
          accessibilityLabel="Mirror Guide"
          accessibilityRole="button"
        >
          <Animated.View style={iconRotateStyle}>
            <FlipHorizontal
              size={18}
              color={isOverlayMirrored ? tokens.accent : '#FFFFFF'}
              weight="bold"
            />
          </Animated.View>
        </Pressable>

        <Pressable
          onPress={onToggleHidden}
          style={({ pressed }) => [
            styles.eyeBtn,
            isOverlayHidden && {
              backgroundColor: tokens.accentSoft,
              borderColor: tokens.accent
            },
            pressed && styles.pressed
          ]}
          accessibilityLabel={isOverlayHidden ? 'Show overlay' : 'Hide overlay'}
          accessibilityRole="button"
        >
          <Animated.View style={iconRotateStyle}>
            {isOverlayHidden ? (
              <EyeSlash size={18} color={tokens.accent} weight="bold" />
            ) : (
              <Eye size={18} color="#FFFFFF" weight="bold" />
            )}
          </Animated.View>
        </Pressable>
      </View>

      {/* Quick Pose Strip */}
      {showPoseStrip ? (
        <PoseCameraPoseStrip
          poses={collectionPoses}
          selectedPoseId={pose.id}
          onSelectPose={onSelectPose}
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
    left: 16,
    overflow: 'hidden',
    position: 'absolute',
    right: 16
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
  eyeBtn: {
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.10)',
    borderColor: 'rgba(255,255,255,0.16)',
    borderRadius: 20,
    borderWidth: 1,
    height: 40,
    justifyContent: 'center',
    width: 40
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
