import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  CaretDown,
  CaretUp,
  Eye,
  EyeSlash,
  FlipHorizontal,
  UserFocus
} from 'phosphor-react-native';

import { monoFont } from '../../constants/theme';
import { useV3Theme } from '../../core/store/studioThemeStore';
import { Pose } from '../../models/pose';
import { OverlayOpacitySlider } from '../pose-collection/components/OverlayOpacitySlider';
import { PoseAssetImage } from '../pose-collection/components/PoseAssetImage';
import { PoseCameraPoseStrip } from '../pose-collection/components/PoseCameraPoseStrip';

interface PoseSilhouetteOverlayProps {
  pose: Pose;
  top: number;
  bottom: number;
  left?: number;
  right?: number;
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
  left = 16,
  right = 16,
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
          bottom,
          left,
          right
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

interface PoseGuideVerticalOpacityRailProps {
  value: number;
  onChange: (value: number) => void;
}

/**
 * Left-edge vertical opacity slider rail for Landscape Pose Guide mode.
 */
export function PoseGuideVerticalOpacityRail({
  value,
  onChange
}: PoseGuideVerticalOpacityRailProps) {
  return (
    <View style={styles.landscapeOpacityRail}>
      <OverlayOpacitySlider value={value} onChange={onChange} orientation="vertical" />
    </View>
  );
}

interface PoseGuideLandscapeDockProps {
  pose: Pose;
  collectionPoses: Pose[];
  isOverlayHidden: boolean;
  isOverlayMirrored: boolean;
  isCollapsed: boolean;
  maxStripWidth: number;
  onToggleHidden: () => void;
  onToggleMirrored: () => void;
  onToggleCollapsed: () => void;
  onSelectPose: (pose: Pose) => void;
}

/**
 * Compact floating glass bottom dock for Landscape Pose Guide mode.
 * Combines quick pose strip, mirror, hide/show overlay, and 1-tap collapse.
 */
export function PoseGuideLandscapeDock({
  pose,
  collectionPoses,
  isOverlayHidden,
  isOverlayMirrored,
  isCollapsed,
  maxStripWidth,
  onToggleHidden,
  onToggleMirrored,
  onToggleCollapsed,
  onSelectPose
}: PoseGuideLandscapeDockProps) {
  const { tokens } = useV3Theme();
  const showPoseStrip = collectionPoses.length > 1;
  const activeIdx = Math.max(
    0,
    collectionPoses.findIndex(entry => entry.id === pose.id)
  );
  const poseCounterText = showPoseStrip
    ? `Poses (${activeIdx + 1}/${collectionPoses.length})`
    : 'Pose Tools';

  if (isCollapsed) {
    return (
      <Pressable
        onPress={onToggleCollapsed}
        accessibilityRole="button"
        accessibilityLabel="Expand pose controls"
        style={({ pressed }) => [
          styles.landscapeDockCollapsed,
          pressed && styles.pressed
        ]}
      >
        <CaretUp size={14} color="#FFFFFF" weight="bold" />
        <Text style={styles.landscapeCollapsedText}>{poseCounterText}</Text>
      </Pressable>
    );
  }

  return (
    <View style={styles.landscapeDock}>
      {showPoseStrip ? (
        <>
          <View style={[styles.landscapeStripWrap, { maxWidth: maxStripWidth }]}>
            <PoseCameraPoseStrip
              poses={collectionPoses}
              selectedPoseId={pose.id}
              onSelectPose={onSelectPose}
              compact
            />
          </View>
          <View style={styles.landscapeDockDivider} />
        </>
      ) : null}

      <View style={styles.landscapeDockActions}>
        <Pressable
          onPress={onToggleMirrored}
          style={({ pressed }) => [
            styles.landscapeDockIconBtn,
            isOverlayMirrored && {
              backgroundColor: tokens.accentSoft,
              borderColor: tokens.accent
            },
            pressed && styles.pressed
          ]}
          accessibilityLabel="Mirror Guide"
          accessibilityRole="button"
        >
          <FlipHorizontal
            size={17}
            color={isOverlayMirrored ? tokens.accent : '#FFFFFF'}
            weight="bold"
          />
        </Pressable>

        <Pressable
          onPress={onToggleHidden}
          style={({ pressed }) => [
            styles.landscapeDockIconBtn,
            isOverlayHidden && {
              backgroundColor: tokens.accentSoft,
              borderColor: tokens.accent
            },
            pressed && styles.pressed
          ]}
          accessibilityLabel={isOverlayHidden ? 'Show overlay' : 'Hide overlay'}
          accessibilityRole="button"
        >
          {isOverlayHidden ? (
            <EyeSlash size={17} color={tokens.accent} weight="bold" />
          ) : (
            <Eye size={17} color="#FFFFFF" weight="bold" />
          )}
        </Pressable>

        <Pressable
          onPress={onToggleCollapsed}
          style={({ pressed }) => [styles.landscapeDockCollapseBtn, pressed && styles.pressed]}
          accessibilityLabel="Collapse pose controls"
          accessibilityRole="button"
        >
          <CaretDown size={14} color="rgba(255,255,255,0.78)" weight="bold" />
        </Pressable>
      </View>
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
          <FlipHorizontal
            size={18}
            color={isOverlayMirrored ? tokens.accent : '#FFFFFF'}
            weight="bold"
          />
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
          {isOverlayHidden ? (
            <EyeSlash size={18} color={tokens.accent} weight="bold" />
          ) : (
            <Eye size={18} color="#FFFFFF" weight="bold" />
          )}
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
            <UserFocus size={21} color="#FFFFFF" weight="bold" />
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
  },
  landscapeOpacityRail: {
    alignItems: 'center',
    backgroundColor: 'rgba(10, 12, 18, 0.72)',
    borderColor: 'rgba(255, 255, 255, 0.14)',
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 5,
    paddingVertical: 10
  },
  landscapeDock: {
    alignItems: 'center',
    backgroundColor: 'rgba(10, 12, 18, 0.82)',
    borderColor: 'rgba(255, 255, 255, 0.14)',
    borderCurve: 'continuous',
    borderRadius: 18,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 8,
    paddingVertical: 6
  },
  landscapeDockCollapsed: {
    alignItems: 'center',
    backgroundColor: 'rgba(10, 12, 18, 0.82)',
    borderColor: 'rgba(255, 255, 255, 0.16)',
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 7
  },
  landscapeCollapsedText: {
    color: '#FFFFFF',
    fontFamily: monoFont,
    fontSize: 11,
    fontWeight: '700'
  },
  landscapeStripWrap: {
    flexShrink: 1
  },
  landscapeDockDivider: {
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    height: 26,
    width: 1
  },
  landscapeDockActions: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 6
  },
  landscapeDockIconBtn: {
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderColor: 'rgba(255, 255, 255, 0.14)',
    borderCurve: 'continuous',
    borderRadius: 10,
    borderWidth: 1,
    height: 36,
    justifyContent: 'center',
    width: 36
  },
  landscapeDockCollapseBtn: {
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderCurve: 'continuous',
    borderRadius: 10,
    height: 36,
    justifyContent: 'center',
    width: 28
  }
});
