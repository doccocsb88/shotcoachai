import { CameraType, CameraView, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  CameraRotate,
  CameraSlash,
  CaretRight,
  Crown,
  Images,
  Lightning,
  LightningSlash,
  Sparkle,
  X
} from 'phosphor-react-native';

import { Screen } from '../../components/common/Screen';
import { useNavBarTopInset } from '../../constants/layout';
import { monoFont, radius } from '../../constants/theme';
import { useV3Theme } from '../../core/store/studioThemeStore';
import { analyzePoseSceneWithBackend } from '../../services/api/shotCoachBackendService';
import { toGuideImageMessage } from '../../services/errors/appError';
import {
  getAiProcessingConsent,
  setAiProcessingConsent
} from '../../services/storage/aiProcessingConsentStorage';
import { TrackingManager } from '../../services/tracking/TrackingManager';
import {
  getFreePoseMatchLimit,
  isDebugUsageEnvironment
} from '../../services/user/usageLimits';
import { UserAccessState, UserManager } from '../../services/user/UserManager';
import { logCameraLifecycle, logCameraLifecycleError } from '../camera/cameraLifecycleLog';
import { triggerControlHaptic, triggerShutterHaptic } from '../camera/cameraHaptics';
import {
  OpticalApertureLoadingHud,
  OpticalApertureStepSpec
} from '../camera/OpticalApertureLoadingHud';
import { useCameraAppLifecycle } from '../camera/useCameraAppLifecycle';
import { useCameraIconRotation } from '../camera/useCameraIconRotation';
import { useCameraReadyWatchdog } from '../camera/useCameraReadyWatchdog';
import { getAllPoses } from '../pose-collection/poseCollectionCatalog';
import { matchPosesForScene } from './poseReferenceMatcher';
import { PoseReferenceSession, PoseSubjectOverride } from './poseSceneTypes';

const CAMERA_SENSOR_BG = '#06080C';

const POSE_MATCH_LOADING_STEPS: readonly OpticalApertureStepSpec[] = [
  { id: 1, label: 'Scene & Lighting', activeTag: 'SCAN' },
  { id: 2, label: 'Subject & Posture', activeTag: 'POSE' },
  { id: 3, label: 'Matching Guides', activeTag: 'MATCH' }
];

const SUBJECT_OPTIONS: Array<{ id: PoseSubjectOverride; label: string }> = [
  { id: 'auto', label: 'Auto' },
  { id: 1, label: 'Solo (1)' },
  { id: 2, label: 'Couple (2)' }
];

interface Props {
  onBack: () => void;
  onAnalysisComplete: (session: PoseReferenceSession) => void;
  onOpenPaywall: () => void;
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && (error.name === 'AbortError' || /aborted/i.test(error.message));
}

export function PoseReferenceCameraScreen({
  onBack,
  onAnalysisComplete,
  onOpenPaywall
}: Props) {
  const cameraRef = useRef<CameraView>(null);
  const topInset = useNavBarTopInset();
  const insets = useSafeAreaInsets();
  const { tokens, prefGrid, prefHaptic } = useV3Theme();

  const [cameraPermission, requestCameraPermission, getCameraPermission] = useCameraPermissions();
  const { isCameraRuntimeActive, cameraSessionKey, bumpCameraSession } = useCameraAppLifecycle({
    scope: 'pose',
    intentType: 'pose_reference'
  });

  const [cameraFacing, setCameraFacing] = useState<CameraType>('back');
  const [flashMode, setFlashMode] = useState<'off' | 'on'>('off');
  const [subjectOverride, setSubjectOverride] = useState<PoseSubjectOverride>('auto');
  const [isCapturing, setIsCapturing] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [accessState, setAccessState] = useState<UserAccessState>(UserManager.getState());

  const mountErrorRetryCountRef = useRef(0);
  const analyzeAbortRef = useRef<AbortController | null>(null);
  const isMountedRef = useRef(true);
  const cameraPreviewEnabled = Boolean(cameraPermission?.granted && isCameraRuntimeActive);
  const { iconRotateStyle } = useCameraIconRotation({ enabled: isCameraRuntimeActive });

  useEffect(() => {
    isMountedRef.current = true;
    const unsubscribe = UserManager.subscribe(setAccessState);
    void UserManager.refresh();
    return () => {
      isMountedRef.current = false;
      analyzeAbortRef.current?.abort();
      analyzeAbortRef.current = null;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    void (async () => {
      const current = await getCameraPermission();
      if (!current.granted && current.canAskAgain) {
        await requestCameraPermission();
      }
    })();
  }, [getCameraPermission, requestCameraPermission]);

  const retryCameraSession = useCallback(
    (reason: string) => {
      if (mountErrorRetryCountRef.current >= 1) {
        logCameraLifecycle('pose', 'session-retry-skipped', {
          reason,
          cameraSessionKey,
          intentType: 'pose_reference'
        });
        return;
      }
      mountErrorRetryCountRef.current += 1;
      bumpCameraSession(reason);
    },
    [bumpCameraSession, cameraSessionKey]
  );

  const { markCameraReady } = useCameraReadyWatchdog({
    scope: 'pose',
    enabled: cameraPreviewEnabled,
    cameraSessionKey,
    intentType: 'pose_reference',
    onTimeout: () => retryCameraSession('ready-timeout')
  });

  const openCameraSettings = async () => {
    const latest = await getCameraPermission();
    if (!latest.granted && latest.canAskAgain) {
      const requested = await requestCameraPermission();
      if (requested.granted) return;
    }
    void Linking.openSettings();
  };

  const analyzeCapturedScene = useCallback(
    async (
      photoUri: string,
      hintOverride: PoseSubjectOverride,
      mimeType = 'image/jpeg'
    ) => {
      analyzeAbortRef.current?.abort();
      const abortController = new AbortController();
      analyzeAbortRef.current = abortController;

      setIsAnalyzing(true);
      const startedAt = Date.now();

      try {
        const analysis = await analyzePoseSceneWithBackend({
          imageUri: photoUri,
          mimeType,
          subjectCountHint: hintOverride === 'auto' ? undefined : hintOverride,
          signal: abortController.signal
        });

        if (!isMountedRef.current || abortController.signal.aborted) {
          return;
        }

        await UserManager.trackPoseMatchUsed();
        const evaluation = matchPosesForScene(analysis, getAllPoses(), {
          subjectOverride: hintOverride
        });

        void TrackingManager.studio.poseReferenceMatchSuccess(
          evaluation.items.length,
          Date.now() - startedAt,
          analysis.subjectCount
        );

        setIsAnalyzing(false);
        onAnalysisComplete({
          capturedPhotoUri: photoUri,
          analysis,
          initialSubjectOverride: hintOverride
        });
      } catch (error) {
        if (!isMountedRef.current || abortController.signal.aborted || isAbortError(error)) {
          return;
        }

        setIsAnalyzing(false);
        void TrackingManager.studio.poseReferenceMatchFail(error, Date.now() - startedAt);
        Alert.alert('Scene Analysis Failed', toGuideImageMessage(error), [
          { text: 'Dismiss', style: 'cancel' },
          {
            text: 'Retry',
            onPress: () => {
              void analyzeCapturedScene(photoUri, hintOverride, mimeType);
            }
          }
        ]);
      }
    },
    [onAnalysisComplete]
  );

  const performCapture = useCallback(async () => {
    if (!cameraRef.current || isCapturing || isAnalyzing) {
      return;
    }

    setIsCapturing(true);
    triggerShutterHaptic(prefHaptic);

    try {
      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.85,
        skipProcessing: false
      });

      if (!isMountedRef.current) {
        return;
      }

      if (!photo?.uri) {
        void TrackingManager.studio.photoRejected('capture_failed', 'pose_reference');
        Alert.alert('Capture failed', 'Could not capture scene photo. Please try again.');
        return;
      }

      void TrackingManager.studio.photoAcquired('camera', {
        flowType: 'pose_reference',
        facing: cameraFacing
      });

      setIsCapturing(false);
      await analyzeCapturedScene(photo.uri, subjectOverride);
    } catch (error) {
      logCameraLifecycleError('pose', 'reference-capture-failed', {
        message: error instanceof Error ? error.message : String(error)
      });
      void TrackingManager.studio.photoRejected('capture_failed', 'pose_reference');
      Alert.alert('Capture failed', 'Could not capture scene photo. Please try again.');
    } finally {
      if (isMountedRef.current) {
        setIsCapturing(false);
      }
    }
  }, [
    analyzeCapturedScene,
    cameraFacing,
    isAnalyzing,
    isCapturing,
    prefHaptic,
    subjectOverride
  ]);

  const performPickTestImage = useCallback(async () => {
    if (isCapturing || isAnalyzing) {
      return;
    }

    triggerControlHaptic(prefHaptic);

    if (Platform.OS !== 'android') {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        void TrackingManager.studio.photoRejected('permission_denied', 'pose_reference');
        Alert.alert('Permission needed', 'Please allow photo access to choose a test image.');
        return;
      }
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      allowsEditing: false,
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.85
    });

    if (result.canceled || !result.assets?.[0]?.uri || !isMountedRef.current) {
      return;
    }

    const asset = result.assets[0];
    void TrackingManager.studio.photoAcquired('gallery', {
      flowType: 'pose_reference'
    });

    await analyzeCapturedScene(asset.uri, subjectOverride, asset.mimeType ?? 'image/jpeg');
  }, [analyzeCapturedScene, isAnalyzing, isCapturing, prefHaptic, subjectOverride]);

  const runWithPoseMatchGate = useCallback(
    async (action: () => Promise<void>) => {
      if (isCapturing || isAnalyzing) {
        return;
      }

      await UserManager.ensureReady();
      if (!UserManager.canStartPoseMatch()) {
        const limit = getFreePoseMatchLimit();
        void TrackingManager.gate.hit(
          'pose_match_limit',
          'pose_reference_camera',
          undefined,
          UserManager.getState().freePoseMatchCount
        );
        Alert.alert(
          'Unlock unlimited AI Pose Match',
          `Free users get up to ${limit} AI scene scans. Upgrade to ShotCoach PRO for unlimited smart pose matching.`,
          [
            {
              text: 'Not now',
              style: 'cancel',
              onPress: () => {
                void TrackingManager.gate.action('pose_match_limit', 'dismiss');
              }
            },
            {
              text: 'Upgrade',
              onPress: () => {
                void TrackingManager.gate.action('pose_match_limit', 'upgrade');
                onOpenPaywall();
              }
            }
          ]
        );
        return;
      }

      const hasConsent = await getAiProcessingConsent();
      if (!hasConsent) {
        void TrackingManager.studio.consentPrompt('pose_reference');
        Alert.alert(
          'AI Processing Notice',
          'To recommend matching poses, your captured scene photo will be securely sent to our AI service for analysis.',
          [
            {
              text: 'Cancel',
              style: 'cancel',
              onPress: () => {
                void TrackingManager.studio.consentDecision('pose_reference', 'declined');
              }
            },
            {
              text: 'Continue',
              onPress: () => {
                void TrackingManager.studio.consentDecision('pose_reference', 'accepted');
                void setAiProcessingConsent().then(() => action());
              }
            }
          ]
        );
        return;
      }

      await action();
    },
    [isAnalyzing, isCapturing, onOpenPaywall]
  );

  const handleCapturePress = useCallback(
    () => runWithPoseMatchGate(performCapture),
    [performCapture, runWithPoseMatchGate]
  );

  const handlePickImagePress = useCallback(
    () => runWithPoseMatchGate(performPickTestImage),
    [performPickTestImage, runWithPoseMatchGate]
  );

  const handleOpenUnlockPaywall = useCallback(() => {
    triggerControlHaptic(prefHaptic);
    void TrackingManager.gate.hit(
      'pose_match_limit',
      'pose_reference_camera',
      undefined,
      UserManager.getState().freePoseMatchCount
    );
    void TrackingManager.gate.action('pose_match_limit', 'upgrade');
    onOpenPaywall();
  }, [onOpenPaywall, prefHaptic]);

  const handleCancelAnalyzing = () => {
    analyzeAbortRef.current?.abort();
    analyzeAbortRef.current = null;
    setIsAnalyzing(false);
  };

  const showTestImagePicker = isDebugUsageEnvironment();
  const remainingScans = accessState.isPremium
    ? Number.POSITIVE_INFINITY
    : Math.max(0, accessState.freePoseMatchLimit - accessState.freePoseMatchCount);
  const isQuotaLocked = !accessState.isPremium && remainingScans <= 0;
  const bottomPadding = Math.max(insets.bottom, 18);
  const gridBottomInset = bottomPadding + 166;

  return (
    <Screen scroll={false} darkSurface>
      <StatusBar style="light" />
      <View style={styles.root}>
        {/* Camera Feed */}
        <View style={styles.previewLayer}>
          {!cameraPermission?.granted ? (
            <View style={styles.permissionWrap}>
              <View style={styles.permissionCard}>
                <View
                  style={[
                    styles.permissionIcon,
                    { backgroundColor: tokens.accentSoft, borderColor: tokens.accentBorder }
                  ]}
                >
                  <CameraSlash size={28} color={tokens.accent} weight="bold" />
                </View>
                <Text style={styles.permissionTitle}>Camera Permission Required</Text>
                <Text style={styles.permissionSubtitle}>
                  Allow camera access to scan your scene and match the best pose guides.
                </Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    void openCameraSettings();
                  }}
                  style={({ pressed }) => [
                    styles.permissionButton,
                    { backgroundColor: tokens.accent },
                    pressed && styles.pressed
                  ]}
                >
                  <Text style={[styles.permissionButtonText, { color: tokens.onAccent }]}>
                    Open Settings
                  </Text>
                </Pressable>
              </View>
            </View>
          ) : !isCameraRuntimeActive ? (
            <View style={styles.cameraFallback}>
              <Text style={styles.cameraFallbackText}>Resuming optical sensor…</Text>
            </View>
          ) : (
            <CameraView
              key={cameraSessionKey}
              ref={cameraRef}
              active={isCameraRuntimeActive}
              facing={cameraFacing}
              flash={flashMode}
              style={StyleSheet.absoluteFill}
              mode="picture"
              responsiveOrientationWhenOrientationLocked
              onCameraReady={() => {
                mountErrorRetryCountRef.current = 0;
                markCameraReady({ facing: cameraFacing, flashMode });
              }}
              onMountError={() => {
                retryCameraSession('mount-error');
              }}
            />
          )}

          <LinearGradient
            colors={['rgba(6,8,12,0.68)', 'transparent', 'rgba(6,8,12,0.90)']}
            locations={[0, 0.45, 1]}
            pointerEvents="none"
            style={StyleSheet.absoluteFill}
          />

          {/* Framing Box + Corner Reticles */}
          {prefGrid ? (
            <View
              pointerEvents="none"
              style={[
                styles.gridBox,
                {
                  top: topInset + 92,
                  bottom: gridBottomInset
                }
              ]}
            >
              <View style={[styles.cornerMark, styles.cornerTL, { borderColor: tokens.accent }]} />
              <View style={[styles.cornerMark, styles.cornerTR, { borderColor: tokens.accent }]} />
              <View style={[styles.cornerMark, styles.cornerBL, { borderColor: tokens.accent }]} />
              <View style={[styles.cornerMark, styles.cornerBR, { borderColor: tokens.accent }]} />
            </View>
          ) : null}

          {/* Optical Aperture Loading HUD (matches AI Coach) */}
          <OpticalApertureLoadingHud
            visible={isAnalyzing}
            isAnalyzing={isAnalyzing}
            isGeneratingImage={false}
            autoAdvanceAllSteps
            steps={POSE_MATCH_LOADING_STEPS}
            analyzingHeadline="Analyzing scene…"
            generatingHeadline="Matching pose guides…"
            readyHeadline="Pose guides ready"
            cancelAccessibilityLabel="Cancel scene analysis"
            accentColor={tokens.accent}
            accentSoft={tokens.accentSoft}
            accentBorder={tokens.accentBorder}
            successColor={tokens.success}
            onCancel={handleCancelAnalyzing}
          />
        </View>

        {/* Top Bar */}
        <View style={[styles.topControlsWrap, { paddingTop: topInset + 4 }]}>
          <View style={styles.topRow}>
            <Pressable
              accessibilityLabel="Close Reference Camera"
              accessibilityRole="button"
              onPress={onBack}
              style={({ pressed }) => [styles.glassCircleBtn, pressed && styles.pressed]}
            >
              <Animated.View style={iconRotateStyle}>
                <X size={20} color="#FFFFFF" weight="bold" />
              </Animated.View>
            </Pressable>

            <View style={styles.modeBadgePill}>
              <Sparkle size={14} color={tokens.accent} weight="fill" />
              <Text style={styles.modeBadgeText}>AI POSE MATCH</Text>
            </View>

            <View style={styles.topRightActions}>
              <Pressable
                accessibilityLabel={flashMode === 'on' ? 'Turn flash off' : 'Turn flash on'}
                accessibilityRole="button"
                disabled={isCapturing || isAnalyzing}
                onPress={() => {
                  triggerControlHaptic(prefHaptic);
                  setFlashMode(current => (current === 'off' ? 'on' : 'off'));
                }}
                style={({ pressed }) => [
                  styles.smallGlassCircleBtn,
                  flashMode === 'on' && {
                    backgroundColor: tokens.accent,
                    borderColor: tokens.accent
                  },
                  pressed && styles.pressed
                ]}
              >
                <Animated.View style={iconRotateStyle}>
                  {flashMode === 'on' ? (
                    <Lightning size={16} color={tokens.onAccent} weight="fill" />
                  ) : (
                    <LightningSlash size={16} color="#FFFFFF" weight="bold" />
                  )}
                </Animated.View>
              </Pressable>

              <Pressable
                accessibilityLabel="Flip camera"
                accessibilityRole="button"
                disabled={isCapturing || isAnalyzing}
                onPress={() => {
                  triggerControlHaptic(prefHaptic);
                  setCameraFacing(current => (current === 'back' ? 'front' : 'back'));
                }}
                style={({ pressed }) => [styles.smallGlassCircleBtn, pressed && styles.pressed]}
              >
                <Animated.View style={iconRotateStyle}>
                  <CameraRotate size={16} color="#FFFFFF" weight="bold" />
                </Animated.View>
              </Pressable>
            </View>
          </View>

          <View style={styles.hintRow}>
            {!isAnalyzing && isQuotaLocked ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Free scans used. Unlock ShotCoach PRO"
                hitSlop={6}
                onPress={handleOpenUnlockPaywall}
                style={({ pressed }) => [
                  styles.hintPill,
                  styles.hintPillLocked,
                  { borderColor: tokens.reticle },
                  pressed && styles.pressed
                ]}
              >
                <Crown size={13} color={tokens.reticle} weight="fill" />
                <Text style={styles.hintText} numberOfLines={1}>
                  Free scans used ·{' '}
                  <Text style={[styles.hintUnlockAccent, { color: tokens.reticle }]}>
                    Unlock PRO
                  </Text>
                </Text>
                <CaretRight size={12} color={tokens.reticle} weight="bold" />
              </Pressable>
            ) : (
              <View style={styles.hintPill}>
                {isAnalyzing ? <View style={styles.hintStatusDot} /> : null}
                <Text style={styles.hintText} numberOfLines={1}>
                  {isAnalyzing
                    ? 'Analyzing scene & matching poses…'
                    : accessState.isPremium
                      ? 'Snap your scene or subject to match poses'
                      : `Snap scene to match · ${remainingScans} free scan${remainingScans === 1 ? '' : 's'} left`}
                </Text>
              </View>
            )}
          </View>
        </View>

        <View style={styles.spacer} pointerEvents="none" />

        {/* Bottom Deck (Camera-Only Shutter + Subject Count Selector) */}
        <LinearGradient
          colors={['transparent', 'rgba(6,8,12,0.88)', CAMERA_SENSOR_BG]}
          locations={[0, 0.35, 1]}
          style={[styles.bottomDeck, { paddingBottom: bottomPadding }]}
        >
          <View
            style={[styles.subjectRow, isQuotaLocked && styles.lockedRowDimmed]}
            accessibilityRole="tablist"
          >
            {SUBJECT_OPTIONS.map(option => {
              const selected = option.id === subjectOverride;
              return (
                <Pressable
                  key={String(option.id)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected }}
                  disabled={isCapturing || isAnalyzing || isQuotaLocked}
                  onPress={() => {
                    if (option.id !== subjectOverride) {
                      triggerControlHaptic(prefHaptic);
                      setSubjectOverride(option.id);
                    }
                  }}
                  style={({ pressed }) => [
                    styles.subjectPill,
                    selected && {
                      backgroundColor: tokens.accent,
                      borderColor: tokens.accent
                    },
                    pressed && styles.pressed
                  ]}
                >
                  <Text
                    style={[
                      styles.subjectPillText,
                      { color: selected ? tokens.onAccent : 'rgba(255,255,255,0.82)' }
                    ]}
                  >
                    {option.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.shutterBar}>
            {isQuotaLocked && !isAnalyzing ? (
              <View style={styles.unlockCtaWrap}>
                <Pressable
                  accessibilityLabel="Unlock ShotCoach PRO for unlimited AI Pose Match"
                  accessibilityRole="button"
                  disabled={isCapturing || isAnalyzing}
                  onPress={handleOpenUnlockPaywall}
                  style={({ pressed }) => [
                    styles.unlockShutterBtn,
                    { backgroundColor: tokens.accent },
                    pressed && styles.pressed
                  ]}
                >
                  <Crown size={18} color={tokens.onAccent} weight="fill" />
                  <Text style={[styles.unlockShutterText, { color: tokens.onAccent }]}>
                    Unlock PRO
                  </Text>
                </Pressable>
                <Text style={styles.unlockShutterSub}>Unlimited AI scene scans</Text>
              </View>
            ) : (
              <>
                {showTestImagePicker ? (
                  <Pressable
                    accessibilityLabel="Pick test photo from library"
                    accessibilityRole="button"
                    disabled={isCapturing || isAnalyzing}
                    onPress={() => {
                      void handlePickImagePress();
                    }}
                    style={({ pressed }) => [
                      styles.deckSquareBtn,
                      (isCapturing || isAnalyzing) && styles.disabledBtn,
                      pressed && styles.pressed
                    ]}
                  >
                    <Animated.View style={iconRotateStyle}>
                      <Images size={21} color="#FFFFFF" weight="bold" />
                    </Animated.View>
                  </Pressable>
                ) : null}

                <Pressable
                  accessibilityLabel="Capture scene for AI pose matching"
                  accessibilityRole="button"
                  disabled={!cameraPermission?.granted || isCapturing || isAnalyzing}
                  onPress={() => {
                    void handleCapturePress();
                  }}
                  style={({ pressed }) => [
                    styles.shutterOuter,
                    { borderColor: tokens.accent },
                    (pressed || isCapturing || isAnalyzing || !cameraPermission?.granted) &&
                      styles.shutterPressed
                  ]}
                >
                  <View style={styles.shutterInnerWhite}>
                    <View style={[styles.shutterCenterDot, { backgroundColor: tokens.accent }]} />
                  </View>
                </Pressable>

                {showTestImagePicker ? <View style={styles.deckSpacer} pointerEvents="none" /> : null}
              </>
            )}
          </View>
        </LinearGradient>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  root: {
    backgroundColor: CAMERA_SENSOR_BG,
    flex: 1
  },
  previewLayer: {
    ...StyleSheet.absoluteFillObject
  },
  cameraFallback: {
    alignItems: 'center',
    backgroundColor: CAMERA_SENSOR_BG,
    flex: 1,
    justifyContent: 'center'
  },
  cameraFallbackText: {
    color: 'rgba(255,255,255,0.72)',
    fontSize: 13,
    fontWeight: '600'
  },
  permissionWrap: {
    alignItems: 'center',
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 28
  },
  permissionCard: {
    alignItems: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.85)',
    borderColor: 'rgba(255,255,255,0.14)',
    borderCurve: 'continuous',
    borderRadius: 24,
    borderWidth: 1,
    maxWidth: 320,
    padding: 24
  },
  permissionIcon: {
    alignItems: 'center',
    borderRadius: 18,
    borderWidth: 1,
    height: 56,
    justifyContent: 'center',
    marginBottom: 14,
    width: 56
  },
  permissionTitle: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '800',
    marginBottom: 8,
    textAlign: 'center'
  },
  permissionSubtitle: {
    color: 'rgba(255,255,255,0.72)',
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 18,
    textAlign: 'center'
  },
  permissionButton: {
    borderRadius: radius.pill,
    paddingHorizontal: 20,
    paddingVertical: 11
  },
  permissionButtonText: {
    fontSize: 13.5,
    fontWeight: '800'
  },
  gridBox: {
    borderColor: 'rgba(255,255,255,0.14)',
    borderCurve: 'continuous',
    borderRadius: 20,
    borderWidth: 1,
    left: 16,
    position: 'absolute',
    right: 16
  },
  cornerMark: {
    height: 18,
    position: 'absolute',
    width: 18
  },
  cornerTL: {
    borderLeftWidth: 2,
    borderTopLeftRadius: 6,
    borderTopWidth: 2,
    left: 10,
    top: 10
  },
  cornerTR: {
    borderRightWidth: 2,
    borderTopRightRadius: 6,
    borderTopWidth: 2,
    right: 10,
    top: 10
  },
  cornerBL: {
    borderBottomLeftRadius: 6,
    borderBottomWidth: 2,
    borderLeftWidth: 2,
    bottom: 10,
    left: 10
  },
  cornerBR: {
    borderBottomRightRadius: 6,
    borderBottomWidth: 2,
    borderRightWidth: 2,
    bottom: 10,
    right: 10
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
  modeBadgePill: {
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.64)',
    borderColor: 'rgba(255, 255, 255, 0.18)',
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8
  },
  modeBadgeText: {
    color: '#FFFFFF',
    fontFamily: monoFont,
    fontSize: 11.5,
    fontWeight: '800',
    letterSpacing: 0.6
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
    borderRadius: 18,
    borderWidth: 1,
    height: 36,
    justifyContent: 'center',
    width: 36
  },
  hintRow: {
    alignItems: 'center'
  },
  hintPill: {
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.68)',
    borderColor: 'rgba(255, 255, 255, 0.15)',
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 6,
    maxWidth: '94%',
    paddingHorizontal: 14,
    paddingVertical: 6
  },
  hintPillLocked: {
    backgroundColor: 'rgba(6, 8, 12, 0.82)',
    paddingVertical: 7
  },
  hintStatusDot: {
    backgroundColor: '#4ADE80',
    borderRadius: 3.5,
    height: 7,
    width: 7
  },
  hintText: {
    color: '#FFFFFF',
    flexShrink: 1,
    fontSize: 12,
    fontWeight: '600'
  },
  hintUnlockAccent: {
    fontWeight: '800'
  },
  spacer: {
    flex: 1
  },
  bottomDeck: {
    gap: 16,
    paddingHorizontal: 16,
    paddingTop: 22,
    zIndex: 20
  },
  subjectRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'center'
  },
  lockedRowDimmed: {
    opacity: 0.48
  },
  subjectPill: {
    backgroundColor: 'rgba(255, 255, 255, 0.10)',
    borderColor: 'rgba(255, 255, 255, 0.18)',
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 7
  },
  subjectPillText: {
    fontSize: 12.5,
    fontWeight: '700'
  },
  shutterBar: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-around',
    width: '100%'
  },
  unlockCtaWrap: {
    alignItems: 'center',
    gap: 6,
    justifyContent: 'center',
    minHeight: 76,
    width: '100%'
  },
  unlockShutterBtn: {
    alignItems: 'center',
    borderRadius: radius.pill,
    flexDirection: 'row',
    gap: 8,
    height: 54,
    justifyContent: 'center',
    minWidth: 224,
    paddingHorizontal: 26
  },
  unlockShutterText: {
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 0.2
  },
  unlockShutterSub: {
    color: 'rgba(255, 255, 255, 0.72)',
    fontSize: 12,
    fontWeight: '600'
  },
  deckSquareBtn: {
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.10)',
    borderColor: 'rgba(255, 255, 255, 0.22)',
    borderCurve: 'continuous',
    borderRadius: 16,
    borderWidth: 1,
    height: 48,
    justifyContent: 'center',
    width: 48
  },
  deckSpacer: {
    height: 48,
    width: 48
  },
  disabledBtn: {
    opacity: 0.45
  },
  shutterOuter: {
    alignItems: 'center',
    borderRadius: 38,
    borderWidth: 3,
    height: 76,
    justifyContent: 'center',
    padding: 4,
    width: 76
  },
  shutterInnerWhite: {
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 32,
    height: '100%',
    justifyContent: 'center',
    width: '100%'
  },
  shutterCenterDot: {
    borderRadius: 11,
    height: 22,
    width: 22
  },
  pressed: {
    opacity: 0.74
  },
  shutterPressed: {
    opacity: 0.65,
    transform: [{ scale: 0.95 }]
  }
});
