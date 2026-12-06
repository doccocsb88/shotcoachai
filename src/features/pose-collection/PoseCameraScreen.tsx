import { CameraView } from 'expo-camera';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  CameraRotate,
  CaretLeft,
  Eye,
  EyeSlash,
  FlipHorizontal,
  Lightning,
  LightningSlash,
  UserFocus
} from 'phosphor-react-native';

import { Screen } from '../../components/common/Screen';
import { useNavBarTopInset } from '../../constants/layout';
import { monoFont, radius } from '../../constants/theme';
import { useV3Theme } from '../../core/store/studioThemeStore';
import { Pose } from '../../models/pose';
import { useDeviceCamera } from '../camera/useDeviceCamera';
import { OverlayOpacitySlider } from './components/OverlayOpacitySlider';
import { PoseCameraPoseStrip } from './components/PoseCameraPoseStrip';
import { getPosesForCollection } from './poseCollectionCatalog';

interface Props {
  pose: Pose;
  onBack: () => void;
  onCaptured: (photoUri: string) => void;
  onPoseChange?: (pose: Pose) => void;
  onSwitchToCoach?: () => void;
  onOpenCollections?: () => void;
}

const DEFAULT_OVERLAY_OPACITY = 0.8;
const CAMERA_SENSOR_BG = '#06080C';

export function PoseCameraScreen({
  pose,
  onBack,
  onCaptured,
  onPoseChange,
  onSwitchToCoach,
  onOpenCollections
}: Props) {
  const topInset = useNavBarTopInset();
  const insets = useSafeAreaInsets();
  const { tokens, prefGrid } = useV3Theme();

  const {
    cameraRef,
    cameraPermission,
    isAppActive,
    cameraSessionKey,
    isCapturing,
    cameraFacing,
    flashMode,
    openSettings,
    swapCamera,
    toggleFlash,
    takeStillPhoto,
    handleMountError,
    handleCameraReady,
    logPreviewBranch
  } = useDeviceCamera({ scope: 'pose', poseId: pose.id });

  const [overlayOpacity, setOverlayOpacity] = useState(DEFAULT_OVERLAY_OPACITY);
  const [isOverlayHidden, setIsOverlayHidden] = useState(false);
  const [isOverlayMirrored, setIsOverlayMirrored] = useState(false);

  const collectionPoses = useMemo(() => {
    if (!pose.collectionId) return [pose];
    return getPosesForCollection(pose.collectionId).filter(entry => entry.overlayImage);
  }, [pose.collectionId, pose.id]);

  const showPoseStrip = collectionPoses.length > 1;

  useEffect(() => {
    setIsOverlayMirrored(cameraFacing === 'front');
  }, [cameraFacing]);

  const handleCapture = async () => {
    const still = await takeStillPhoto();
    if (!still) return;
    onCaptured(still.uri);
  };

  const handleSelectPose = (nextPose: Pose) => {
    if (nextPose.id === pose.id) return;
    onPoseChange?.(nextPose);
  };

  const renderPreview = () => {
    if (!cameraPermission) {
      logPreviewBranch('preparing-permission');
      return (
        <View style={styles.fallback}>
          <Text style={styles.fallbackBody}>Preparing optical sensor…</Text>
        </View>
      );
    }

    if (!cameraPermission.granted) {
      logPreviewBranch('no-permission');
      return (
        <View style={styles.fallback}>
          <Text style={styles.fallbackTitle}>Camera Permission Required</Text>
          <Text style={styles.fallbackBody}>Allow camera access to match this pose guide.</Text>
          <Pressable
            onPress={openSettings}
            style={[styles.settingsButton, { backgroundColor: tokens.accent }]}
          >
            <Text style={[styles.settingsButtonText, { color: tokens.onAccent }]}>
              Open Settings
            </Text>
          </Pressable>
        </View>
      );
    }

    if (!isAppActive) {
      logPreviewBranch('inactive');
      return (
        <View style={styles.fallback}>
          <Text style={styles.fallbackBody}>Resuming optical sensor…</Text>
        </View>
      );
    }

    logPreviewBranch('camera-view');

    return (
      <CameraView
        key={cameraSessionKey}
        ref={cameraRef}
        active={isAppActive}
        facing={cameraFacing}
        flash={flashMode}
        style={StyleSheet.absoluteFill}
        mode="picture"
        onCameraReady={handleCameraReady}
        onMountError={handleMountError}
      />
    );
  };

  const bottomPadding = Math.max(insets.bottom, 18);
  const cueText = pose.howToPose || pose.cameraGuidance || pose.title;

  return (
    <Screen scroll={false} darkSurface>
      <StatusBar style="light" />
      <View style={styles.root}>
        {renderPreview()}

        <LinearGradient
          colors={['rgba(6,8,12,0.62)', 'transparent', 'rgba(6,8,12,0.90)']}
          locations={[0, 0.45, 1]}
          pointerEvents="none"
          style={StyleSheet.absoluteFill}
        />

        {/* Rule-of-Thirds Optical Grid */}
        {prefGrid ? (
          <View
            pointerEvents="none"
            style={[
              styles.gridBox,
              {
                top: topInset + 98,
                bottom: bottomPadding + (showPoseStrip ? 216 : 168)
              }
            ]}
          >
            <View style={[styles.gridVLine, { left: '33.33%' }]} />
            <View style={[styles.gridVLine, { left: '66.66%' }]} />
            <View style={[styles.gridHLine, { top: '33.33%' }]} />
            <View style={[styles.gridHLine, { top: '66.66%' }]} />

            <View
              style={[styles.cornerMark, styles.cornerTL, { borderColor: tokens.accent }]}
            />
            <View
              style={[styles.cornerMark, styles.cornerTR, { borderColor: tokens.accent }]}
            />
            <View
              style={[styles.cornerMark, styles.cornerBL, { borderColor: tokens.accent }]}
            />
            <View
              style={[styles.cornerMark, styles.cornerBR, { borderColor: tokens.accent }]}
            />
          </View>
        ) : null}

        {/* Live Pose Silhouette Overlay */}
        {!isOverlayHidden && pose.overlayImage ? (
          <View
            pointerEvents="none"
            style={[
              styles.overlayLayer,
              {
                top: topInset + 98,
                bottom: bottomPadding + (showPoseStrip ? 216 : 168)
              }
            ]}
          >
            <Image
              key={pose.overlayImage.assetKey}
              source={pose.overlayImage.source}
              resizeMode="contain"
              style={[
                styles.overlayImage,
                {
                  opacity: overlayOpacity,
                  transform: [{ scaleX: isOverlayMirrored ? -1 : 1 }]
                }
              ]}
            />
          </View>
        ) : null}

        {/* Top Optical Controls */}
        <View style={[styles.topControlsWrap, { paddingTop: topInset + 4 }]}>
          <View style={styles.topRow}>
            <Pressable
              onPress={onBack}
              style={({ pressed }) => [styles.glassCircleBtn, pressed && styles.pressed]}
              accessibilityLabel="Go back"
            >
              <CaretLeft size={20} color="#FFFFFF" weight="bold" />
            </Pressable>

            {onSwitchToCoach ? (
              <View style={styles.modeSwitcherPill}>
                <Pressable
                  accessibilityRole="button"
                  onPress={onSwitchToCoach}
                  style={({ pressed }) => [styles.modeOption, pressed && styles.pressed]}
                >
                  <Text style={styles.modeOptionInactiveText}>AI Coach</Text>
                </Pressable>
                <View style={[styles.modeOption, { backgroundColor: tokens.accent }]}>
                  <Text style={[styles.modeOptionText, { color: tokens.onAccent }]}>
                    Pose Guide
                  </Text>
                </View>
              </View>
            ) : (
              <View style={styles.titlePill}>
                <Text style={styles.titlePillText} numberOfLines={1}>
                  {pose.title}
                </Text>
              </View>
            )}

            <View style={styles.topRightActions}>
              <Pressable
                onPress={toggleFlash}
                style={({ pressed }) => [
                  styles.smallGlassCircleBtn,
                  flashMode === 'on' && {
                    backgroundColor: tokens.accent,
                    borderColor: tokens.accent
                  },
                  pressed && styles.pressed
                ]}
                accessibilityLabel="Toggle flash"
              >
                {flashMode === 'on' ? (
                  <Lightning size={16} color={tokens.onAccent} weight="fill" />
                ) : (
                  <LightningSlash size={16} color="#FFFFFF" weight="bold" />
                )}
              </Pressable>

              <Pressable
                onPress={() => setIsOverlayMirrored(current => !current)}
                style={({ pressed }) => [
                  styles.smallGlassCircleBtn,
                  isOverlayMirrored && {
                    backgroundColor: tokens.accentSoft,
                    borderColor: tokens.accent
                  },
                  pressed && styles.pressed
                ]}
                accessibilityLabel="Mirror Guide"
              >
                <FlipHorizontal
                  size={16}
                  color={isOverlayMirrored ? tokens.accent : '#FFFFFF'}
                  weight="bold"
                />
              </Pressable>
            </View>
          </View>

          {/* Live Telemetry Cue */}
          <View style={styles.telemetryRow}>
            <View style={styles.telemetryPill}>
              <View style={styles.emeraldPulseDot} />
              <Text numberOfLines={1} style={styles.telemetryText}>
                {cueText}
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.spacer} pointerEvents="none" />

        {/* Bottom Camera Deck */}
        <LinearGradient
          colors={['transparent', 'rgba(6,8,12,0.88)', '#06080C']}
          locations={[0, 0.35, 1]}
          style={[styles.bottomDeck, { paddingBottom: bottomPadding }]}
        >
          {/* Guide Opacity Slider + Hide Eye Button */}
          <View style={styles.sliderRow}>
            <View style={styles.sliderPill}>
              <OverlayOpacitySlider value={overlayOpacity} onChange={setOverlayOpacity} />
            </View>

            <Pressable
              onPress={() => setIsOverlayHidden(current => !current)}
              style={({ pressed }) => [
                styles.eyeBtn,
                isOverlayHidden && {
                  backgroundColor: tokens.accentSoft,
                  borderColor: tokens.accent
                },
                pressed && styles.pressed
              ]}
              accessibilityLabel={isOverlayHidden ? 'Show overlay' : 'Hide overlay'}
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
              onSelectPose={handleSelectPose}
            />
          ) : null}

          {/* Primary Shutter Row */}
          <View style={styles.shutterBar}>
            {onOpenCollections ? (
              <Pressable
                onPress={onOpenCollections}
                style={({ pressed }) => [styles.deckSquareBtn, pressed && styles.pressed]}
                accessibilityLabel="Pose Collections"
              >
                <UserFocus size={21} color="#FFFFFF" weight="bold" />
              </Pressable>
            ) : (
              <View style={styles.deckSquareSpacer} />
            )}

            <Pressable
              disabled={isCapturing}
              onPress={() => void handleCapture()}
              style={({ pressed }) => [
                styles.shutterOuter,
                { borderColor: tokens.accent },
                (pressed || isCapturing) && styles.shutterPressed
              ]}
              accessibilityLabel="Capture photo"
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

            <Pressable
              onPress={swapCamera}
              style={({ pressed }) => [styles.deckSquareBtn, pressed && styles.pressed]}
              accessibilityLabel="Flip camera"
            >
              <CameraRotate size={21} color="#FFFFFF" weight="bold" />
            </Pressable>
          </View>
        </LinearGradient>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  root: {
    backgroundColor: CAMERA_SENSOR_BG,
    flex: 1,
    justifyContent: 'space-between',
    overflow: 'hidden'
  },
  fallback: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    backgroundColor: CAMERA_SENSOR_BG,
    justifyContent: 'center',
    paddingHorizontal: 28
  },
  fallbackTitle: {
    color: '#FFFFFF',
    fontSize: 19,
    fontWeight: '800',
    marginBottom: 8
  },
  fallbackBody: {
    color: 'rgba(255,255,255,0.78)',
    fontFamily: monoFont,
    fontSize: 13,
    textAlign: 'center'
  },
  settingsButton: {
    borderRadius: radius.pill,
    marginTop: 18,
    paddingHorizontal: 20,
    paddingVertical: 11
  },
  settingsButtonText: {
    fontSize: 14,
    fontWeight: '800'
  },
  gridBox: {
    borderColor: 'rgba(255,255,255,0.16)',
    borderCurve: 'continuous',
    borderRadius: 20,
    borderWidth: 1,
    left: 16,
    position: 'absolute',
    right: 16
  },
  gridVLine: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    bottom: 0,
    position: 'absolute',
    top: 0,
    width: 1
  },
  gridHLine: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    height: 1,
    left: 0,
    position: 'absolute',
    right: 0
  },
  cornerMark: {
    height: 16,
    position: 'absolute',
    width: 16
  },
  cornerTL: {
    borderLeftWidth: 2,
    borderTopLeftRadius: 4,
    borderTopWidth: 2,
    left: 10,
    top: 10
  },
  cornerTR: {
    borderRightWidth: 2,
    borderTopRightRadius: 4,
    borderTopWidth: 2,
    right: 10,
    top: 10
  },
  cornerBL: {
    borderBottomLeftRadius: 4,
    borderBottomWidth: 2,
    borderLeftWidth: 2,
    bottom: 10,
    left: 10
  },
  cornerBR: {
    borderBottomRightRadius: 4,
    borderBottomWidth: 2,
    borderRightWidth: 2,
    bottom: 10,
    right: 10
  },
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
  topControlsWrap: {
    gap: 10,
    paddingHorizontal: 16,
    zIndex: 20
  },
  topRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between'
  },
  glassCircleBtn: {
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.56)',
    borderColor: 'rgba(255, 255, 255, 0.16)',
    borderRadius: 22,
    borderWidth: 1,
    height: 44,
    justifyContent: 'center',
    width: 44
  },
  topRightActions: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 6
  },
  smallGlassCircleBtn: {
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.56)',
    borderColor: 'rgba(255, 255, 255, 0.16)',
    borderRadius: 20,
    borderWidth: 1,
    height: 40,
    justifyContent: 'center',
    width: 40
  },
  modeSwitcherPill: {
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.62)',
    borderColor: 'rgba(255, 255, 255, 0.16)',
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 4,
    padding: 4
  },
  modeOption: {
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6
  },
  modeOptionText: {
    fontSize: 12,
    fontWeight: '800'
  },
  modeOptionInactiveText: {
    color: 'rgba(255,255,255,0.78)',
    fontSize: 12,
    fontWeight: '700'
  },
  titlePill: {
    backgroundColor: 'rgba(0, 0, 0, 0.62)',
    borderColor: 'rgba(255, 255, 255, 0.16)',
    borderRadius: 999,
    borderWidth: 1,
    maxWidth: '54%',
    paddingHorizontal: 14,
    paddingVertical: 7
  },
  titlePillText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '800',
    textAlign: 'center'
  },
  telemetryRow: {
    alignItems: 'center',
    justifyContent: 'center'
  },
  telemetryPill: {
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.70)',
    borderColor: 'rgba(255, 255, 255, 0.15)',
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 8,
    maxWidth: '94%',
    paddingHorizontal: 14,
    paddingVertical: 6
  },
  emeraldPulseDot: {
    backgroundColor: '#34D399',
    borderRadius: 4,
    height: 7,
    width: 7
  },
  telemetryText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600'
  },
  spacer: {
    flex: 1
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
    paddingHorizontal: 14,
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
