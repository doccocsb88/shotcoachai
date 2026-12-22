import { CameraType, CameraView, useCameraPermissions } from 'expo-camera';
import * as FileSystem from 'expo-file-system/legacy';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import * as MediaLibrary from 'expo-media-library';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  AppState,
  Image,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  CameraRotate,
  CameraSlash,
  CaretLeft,
  Compass,
  CornersIn,
  CornersOut,
  Images,
  Lightning,
  LightningSlash,
  Trash,
  UserFocus
} from 'phosphor-react-native';

import { Screen } from '../../components/common/Screen';
import { useNavBarTopInset } from '../../constants/layout';
import { monoFont, radius } from '../../constants/theme';
import { CameraIntent, CameraViewMode } from '../../core/navigation/navigationTypes';
import { DEFAULT_COACH_MODE, useAnalysisStore } from '../../core/store/analysisStore';
import { useV3Theme } from '../../core/store/studioThemeStore';
import {
  AnalysisResult,
  createGeneratedHistoryResult,
  PickedPhoto
} from '../../models/analysis';
import { getPhotoAiTool } from '../../models/photoAiTool';
import { Pose } from '../../models/pose';
import { AdsManager } from '../../services/ads/AdsManager';
import { DirectCoachService } from '../../services/coach/DirectCoachService';
import { toGuideImageMessage, toSafeActionMessage } from '../../services/errors/appError';
import { persistImageFile } from '../../services/image/persistentImage';
import { generateEditedImage } from '../../services/openai/generateImage';
import { shouldUseLocalFilmEngine } from '../../services/photo-recipes/localFilmRecipeService';
import { getPhotoRecipe } from '../../services/photo-recipes/photoRecipeLibrary';
import { RatingManager } from '../../services/rating/RatingManager';
import { saveImageToLibrary } from '../../services/share/shareGuide';
import { type PaywallSource, TrackingManager } from '../../services/tracking/TrackingManager';
import { getAiCreditLimit } from '../../services/user/usageLimits';
import { UserAccessState, UserManager } from '../../services/user/UserManager';
import { useAnalyzePhoto } from '../analysis/useAnalyzePhoto';
import { OverlayOpacitySlider } from '../pose-collection/components/OverlayOpacitySlider';
import { getPosesForCollection } from '../pose-collection/poseCollectionCatalog';
import { prefetchCollectionPoses } from '../pose-collection/poseImageCache';
import { logCameraLifecycle, logCameraLifecycleError } from './cameraLifecycleLog';
import { CameraAngleCoachHud } from './CameraAngleCoachHud';
import { triggerControlHaptic, triggerShutterHaptic } from './cameraHaptics';
import { OpticalApertureLoadingHud } from './OpticalApertureLoadingHud';
import {
  PoseGuideBottomDeck,
  PoseSilhouetteOverlay
} from './PoseGuideControls';
import { useCameraAppLifecycle } from './useCameraAppLifecycle';
import { useCameraIconRotation } from './useCameraIconRotation';
import { useCameraOrientationCoach } from './useCameraOrientationCoach';
import { useCameraReadyWatchdog } from './useCameraReadyWatchdog';

const USE_DIRECT_COACH_FLOW = true;
const DEFAULT_OVERLAY_OPACITY = 0.8;
const DEFAULT_COACH_GHOST_OPACITY = 0.4;
const CAMERA_SENSOR_BG = '#06080C';
const SAFE_MEDIA_ERROR_MESSAGES = ['Photo library permission was denied.'] as const;
const supportsNativeLensSelection = Platform.OS === 'android';

function deleteFileQuietly(uri: string | null | undefined): void {
  if (!uri || !uri.startsWith('file://')) return;
  void FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => undefined);
}

interface Props {
  onBack: () => void;
  onPhotoSelected: () => void;
  onCoachReferenceCreated?: (uri: string) => void;
  onClearCoachReference?: () => void;
  onCoachGalleryResultReady?: (result: AnalysisResult) => void;
  onOpenPaywall: (source?: PaywallSource, itemId?: string) => void;
  viewMode?: CameraViewMode;
  pose?: Pose | null;
  poseList?: Pose[] | null;
  onSelectViewMode?: (mode: CameraViewMode) => void;
  onPoseChange?: (pose: Pose) => void;
  onOpenPoseCollections?: () => void;
  referenceImageUri?: string | null;
  intent?: CameraIntent;
}

function logCoachCamera(event: string, payload?: Record<string, unknown>) {
  logCameraLifecycle('coach', event, payload);
}

export function CameraScreen({
  onBack,
  onPhotoSelected,
  onCoachReferenceCreated,
  onClearCoachReference,
  onCoachGalleryResultReady,
  onOpenPaywall,
  viewMode = 'coach',
  pose,
  poseList,
  onSelectViewMode,
  onPoseChange,
  onOpenPoseCollections,
  referenceImageUri,
  intent
}: Props) {
  const cameraRef = useRef<CameraView>(null);
  const { width, height } = useWindowDimensions();
  const topInset = useNavBarTopInset();
  const insets = useSafeAreaInsets();
  const { tokens, prefGrid, prefHaptic, showToast } = useV3Theme();

  const setCurrentPhoto = useAnalysisStore(state => state.setCurrentPhoto);
  const cameraMode = useAnalysisStore(state => state.cameraMode);
  const setPoseAiSelectedTemplateId = useAnalysisStore(state => state.setPoseAiSelectedTemplateId);
  const setCurrentResult = useAnalysisStore(state => state.setCurrentResult);
  const addRecentResult = useAnalysisStore(state => state.addRecentResult);
  const coachPreferences = useAnalysisStore(state => state.coachPreferences);
  const isAnalyzing = useAnalysisStore(state => state.isAnalyzing);
  const { analyze } = useAnalyzePhoto();

  const [cameraPermission, requestCameraPermission, getCameraPermission] = useCameraPermissions();
  const intentType = intent?.type;
  const recipeId = intent?.type === 'recipe' ? intent.recipeId : undefined;
  const toolId = intent?.type === 'tool' ? intent.toolId : undefined;

  const { isCameraRuntimeActive, cameraSessionKey, bumpCameraSession } = useCameraAppLifecycle({
    scope: 'coach',
    intentType,
    recipeId,
    toolId
  });

  const [isCapturing, setIsCapturing] = useState(false);
  const [cameraFacing, setCameraFacing] = useState<CameraType>('back');
  const [lens, setLens] = useState<string | undefined>(undefined);
  const [zoom, setZoom] = useState(0);
  const [activeZoomLevel, setActiveZoomLevel] = useState<'0.5' | '1' | '2'>('1');
  const [flashMode, setFlashMode] = useState<'off' | 'on'>('off');
  const [availableLenses, setAvailableLenses] = useState<string[]>([]);
  const [accessState, setAccessState] = useState<UserAccessState>(UserManager.getState());
  const [isGeneratingImage, setIsGeneratingImage] = useState(false);
  const [realtimeGeneratedImageUri, setRealtimeGeneratedImageUri] = useState<string | null>(null);
  const [overlayOpacity, setOverlayOpacity] = useState(DEFAULT_OVERLAY_OPACITY);
  const [isOverlayHidden, setIsOverlayHidden] = useState(false);
  const [isOverlayMirrored, setIsOverlayMirrored] = useState(false);
  const [isAngleCoachEnabled, setIsAngleCoachEnabled] = useState(true);
  const [isCoachGhostOverlay, setIsCoachGhostOverlay] = useState(false);
  const [coachGhostOpacity, setCoachGhostOpacity] = useState(DEFAULT_COACH_GHOST_OPACITY);

  const referenceWidth = Math.min(220, Math.round((Math.min(width, height) * 2) / 5));
  const mountErrorRetryCountRef = useRef(0);
  const coachFlowRunIdRef = useRef(0);
  const coachFlowAbortRef = useRef<AbortController | null>(null);
  const coachCaptureLockRef = useRef(false);
  const poseCaptureLockRef = useRef(false);
  const isMountedRef = useRef(true);
  const shutterFlashAnim = useRef(new Animated.Value(0)).current;
  const cameraPreviewEnabled = Boolean(cameraPermission?.granted && isCameraRuntimeActive);

  const triggerShutterFlash = useCallback(() => {
    shutterFlashAnim.stopAnimation();
    shutterFlashAnim.setValue(0.55);
    Animated.timing(shutterFlashAnim, {
      toValue: 0,
      duration: 220,
      useNativeDriver: true
    }).start();
  }, [shutterFlashAnim]);
  const { orientation: physicalOrientation, iconRotateStyle } = useCameraIconRotation({
    enabled: isCameraRuntimeActive
  });

  const findLensByKeywords = useCallback(
    (keywords: string[]) => {
      return availableLenses.find(item => {
        const normalized = item.toLowerCase();
        return keywords.some(keyword => normalized.includes(keyword));
      });
    },
    [availableLenses]
  );

  const applyZoomPreset = useCallback((level: '0.5' | '1' | '2') => {
    if (level === '0.5') {
      setZoom(0);
      return;
    }
    if (level === '1') {
      setZoom(0.02);
      return;
    }
    setZoom(0.08);
  }, []);

  const handleZoomSelect = (level: '0.5' | '1' | '2') => {
    if (level !== activeZoomLevel) {
      triggerControlHaptic(prefHaptic);
    }
    setActiveZoomLevel(level);

    if (!supportsNativeLensSelection) {
      setLens(undefined);
      applyZoomPreset(level);
      return;
    }

    if (level === '0.5') {
      const ultraWideLens = findLensByKeywords(['ultra wide', 'ultrawide']);
      setLens(ultraWideLens ?? undefined);
      setZoom(0);
    } else if (level === '1') {
      const wideLens = findLensByKeywords(['back camera', 'wide']);
      setLens(wideLens);
      setZoom(0);
    } else if (level === '2') {
      const telephotoLens = findLensByKeywords(['telephoto']);
      if (telephotoLens) {
        setLens(telephotoLens);
        setZoom(0);
      } else {
        const wideLens = findLensByKeywords(['back camera', 'wide']);
        setLens(wideLens);
        setZoom(0.05);
      }
    }
    void TrackingManager.studio.cameraAction('zoom_select', level);
  };

  const retryCameraSession = useCallback(
    (reason: string) => {
      if (mountErrorRetryCountRef.current >= 1) {
        logCoachCamera('session-retry-skipped', {
          reason,
          cameraSessionKey,
          intentType,
          recipeId,
          toolId,
          retryCount: mountErrorRetryCountRef.current
        });
        return;
      }

      mountErrorRetryCountRef.current += 1;
      logCoachCamera('session-retry', {
        reason,
        cameraSessionKey,
        intentType,
        recipeId,
        toolId,
        retryCount: mountErrorRetryCountRef.current
      });
      bumpCameraSession(reason);
    },
    [bumpCameraSession, cameraSessionKey, intentType, recipeId, toolId]
  );

  const { markCameraReady } = useCameraReadyWatchdog({
    scope: 'coach',
    enabled: cameraPreviewEnabled,
    cameraSessionKey,
    intentType,
    recipeId,
    toolId,
    onTimeout: () => {
      retryCameraSession('ready-timeout');
    }
  });

  useEffect(() => {
    const unsubscribe = UserManager.subscribe(setAccessState);
    void UserManager.refresh();
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (intent?.type !== 'coach') {
      setRealtimeGeneratedImageUri(null);
    }
  }, [intent?.type]);

  useEffect(() => {
    if (intent?.type === 'coach' && !referenceImageUri) {
      setRealtimeGeneratedImageUri(null);
    }
  }, [intent?.type, referenceImageUri]);

  const coachReferencePreviewUri = referenceImageUri ?? realtimeGeneratedImageUri;
  const isCoachIntent = !intent || intent.type === 'coach';
  const hasCoachReference = Boolean(coachReferencePreviewUri);
  const isPoseMode = isCoachIntent && viewMode === 'pose' && Boolean(pose);
  const showCoachGhostOverlay =
    !isPoseMode && isCoachIntent && Boolean(coachReferencePreviewUri) && isCoachGhostOverlay;

  useEffect(() => {
    if (!coachReferencePreviewUri) {
      setIsCoachGhostOverlay(false);
    }
  }, [coachReferencePreviewUri]);

  const orientationCoach = useCameraOrientationCoach({
    enabled: isAngleCoachEnabled && cameraPreviewEnabled && !isAnalyzing && !isGeneratingImage,
    targetAngle: isPoseMode && pose ? pose.cameraAngle : null,
    cameraFacing: cameraFacing === 'front' ? 'front' : 'back',
    physicalOrientation,
    hapticsEnabled: prefHaptic
  });

  const collectionPoses = useMemo(() => {
    if (poseList && poseList.length > 0) {
      return poseList.filter(entry => entry.overlayImage);
    }
    if (!pose) return [];
    if (!pose.collectionId) return [pose];
    return getPosesForCollection(pose.collectionId).filter(entry => entry.overlayImage);
  }, [pose, poseList]);

  const showPoseStrip = isPoseMode && collectionPoses.length > 1;

  useEffect(() => {
    if (pose?.id) {
      setIsOverlayHidden(false);
    }
  }, [pose?.id]);

  useEffect(() => {
    if (!isPoseMode || collectionPoses.length === 0) return;
    void prefetchCollectionPoses(collectionPoses);
  }, [collectionPoses, isPoseMode]);

  useEffect(() => {
    logCoachCamera('view-mode-changed', {
      viewMode,
      isPoseMode,
      poseId: pose?.id
    });
  }, [isPoseMode, pose?.id, viewMode]);

  const clearRealtimeState = useCallback(() => {
    setRealtimeGeneratedImageUri(null);
  }, []);

  const handleDeleteCoachReference = useCallback(() => {
    triggerControlHaptic(prefHaptic);
    setRealtimeGeneratedImageUri(null);
    setIsCoachGhostOverlay(false);
    setCoachGhostOpacity(DEFAULT_COACH_GHOST_OPACITY);
    onClearCoachReference?.();
    void TrackingManager.studio.cameraAction('coach_ref_delete');
  }, [onClearCoachReference, prefHaptic]);

  const handleToggleCoachGhostOverlay = useCallback(() => {
    setIsCoachGhostOverlay(current => {
      const next = !current;
      triggerControlHaptic(prefHaptic);
      void TrackingManager.studio.cameraAction('coach_ref_ghost_toggle', next ? 'on' : 'off');
      return next;
    });
  }, [prefHaptic]);

  const handleCancelCoachFlow = useCallback(() => {
    coachFlowRunIdRef.current += 1;
    coachFlowAbortRef.current?.abort();
    coachFlowAbortRef.current = null;
    setIsGeneratingImage(false);
    useAnalysisStore.getState().setAnalyzing(false);
    void TrackingManager.studio.cameraAction('cancel_coach');
    logCoachCamera('coach-flow-cancelled', {
      useDirectCoachFlow: USE_DIRECT_COACH_FLOW
    });
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      coachFlowRunIdRef.current += 1;
      coachFlowAbortRef.current?.abort();
      coachFlowAbortRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (cameraPermission && !cameraPermission.granted && cameraPermission.canAskAgain) {
      logCoachCamera('request-permission-auto', {
        granted: cameraPermission.granted,
        canAskAgain: cameraPermission.canAskAgain,
        status: cameraPermission.status
      });
      void requestCameraPermission();
    }
  }, [cameraPermission, requestCameraPermission]);

  useEffect(() => {
    if (AppState.currentState === 'active') {
      void getCameraPermission();
    }
  }, [getCameraPermission]);

  useEffect(() => {
    if (!supportsNativeLensSelection || availableLenses.length === 0) {
      return;
    }
    setLens(currentLens => {
      if (currentLens && availableLenses.includes(currentLens)) {
        return currentLens;
      }
      return findLensByKeywords(['back camera', 'wide']) ?? undefined;
    });
  }, [availableLenses, findLensByKeywords]);

  const openCameraSettings = async () => {
    try {
      await Linking.openSettings();
    } catch {
      Alert.alert(
        'Settings unavailable',
        'Please open Settings and allow camera access for ShotCoach AI.'
      );
    }
  };

  const showAiCreditLimitPaywall = () => {
    const aiLimit = getAiCreditLimit();
    void TrackingManager.gate.hit(
      'ai_credit_limit',
      isPoseMode ? 'camera_pose' : 'camera_coach',
      undefined,
      accessState.aiCreditsUsed
    );
    Alert.alert(
      'Unlock unlimited AI studio',
      `Free users get ${aiLimit} AI studio credits. Upgrade to ShotCoach Pro for unlimited AI coaching & shooting.`,
      [
        {
          text: 'Not now',
          style: 'cancel',
          onPress: () => {
            void TrackingManager.gate.action('ai_credit_limit', 'dismiss');
          }
        },
        {
          text: 'Upgrade',
          onPress: () => {
            void TrackingManager.gate.action('ai_credit_limit', 'upgrade');
            onOpenPaywall('ai_credit_limit');
          }
        }
      ]
    );
  };

  const showNonAiFilmLimitPaywall = (targetRecipeId: string) => {
    const state = UserManager.getState();
    const isLockedMode = UserManager.isLocalFilmLockedForExport(targetRecipeId);
    const limit =
      state.nonAiPoolMode === 'separate' ? state.nonAiFilmCreditsLimit : state.nonAiCreditsLimit;
    const used =
      state.nonAiPoolMode === 'separate' ? state.nonAiFilmCreditsUsed : state.nonAiCreditsUsed;
    const gateType = isLockedMode ? 'locked_recipe' : 'non_ai_credit_limit';
    const periodLabel = state.nonAiResetPeriod === 'daily' ? ' today' : '';
    void TrackingManager.gate.hit(gateType, 'camera_coach', targetRecipeId, used);

    if (isLockedMode) {
      onOpenPaywall('locked_recipe', targetRecipeId);
      return;
    }

    Alert.alert(
      'Film credits used up',
      `You've used all ${limit} free studio captures${periodLabel}. Upgrade to ShotCoach Pro for unlimited Film Studio captures.`,
      [
        {
          text: 'Not now',
          style: 'cancel',
          onPress: () => {
            void TrackingManager.gate.action(gateType, 'dismiss');
          }
        },
        {
          text: 'Upgrade',
          onPress: () => {
            void TrackingManager.gate.action(gateType, 'upgrade');
            onOpenPaywall('film_capture_limit', targetRecipeId);
          }
        }
      ]
    );
  };

  const ensureCaptureAllowed = async (): Promise<boolean> => {
    await UserManager.ensureReady();
    if (intent?.type === 'recipe' && shouldUseLocalFilmEngine()) {
      const targetRecipeId = intent.recipeId;
      if (!UserManager.canUseNonAi('film', { recipeId: targetRecipeId })) {
        showNonAiFilmLimitPaywall(targetRecipeId);
        return false;
      }
      return true;
    }
    if (!UserManager.canUseAi()) {
      showAiCreditLimitPaywall();
      return false;
    }
    return true;
  };

  const choosePhoto = async () => {
    if (isCapturing || isGeneratingImage || isAnalyzing) return;
    if (!(await ensureCaptureAllowed())) return;

    if (Platform.OS !== 'android') {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        void TrackingManager.studio.photoRejected('permission_denied');
        Alert.alert('Permission needed', 'Please allow photo access to choose an image.');
        return;
      }
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      allowsEditing: false,
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 1
    });

    await handlePickerResult(result);
  };

  const takeCoachReshootPhoto = async () => {
    if (coachCaptureLockRef.current || isCapturing || isGeneratingImage || isAnalyzing) return;

    coachCaptureLockRef.current = true;
    let capturedUri: string | null = null;
    let savedOk = false;

    try {
      const permission = cameraPermission?.granted
        ? cameraPermission
        : await requestCameraPermission();
      if (!permission.granted) {
        void TrackingManager.studio.photoRejected('permission_denied', 'ai_coach_live');
        Alert.alert('Permission needed', 'Please allow camera access in Settings to take a photo.', [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Open Settings', onPress: openCameraSettings }
        ]);
        return;
      }

      const libraryPermission = await MediaLibrary.requestPermissionsAsync(true);
      if (!libraryPermission.granted) {
        void TrackingManager.studio.photoRejected('permission_denied', 'ai_coach_live');
        if (isMountedRef.current) {
          Alert.alert(
            'Photo Library Access Needed',
            'Allow photo library access so AI Coach can save photos directly to your library.',
            libraryPermission.canAskAgain
              ? [{ text: 'OK', style: 'cancel' }]
              : [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Open Settings', onPress: () => void openCameraSettings() }
                ]
          );
        }
        return;
      }

      if (!isMountedRef.current || !cameraRef.current) return;

      setIsCapturing(true);
      triggerShutterHaptic(prefHaptic);
      triggerShutterFlash();
      const photo = await cameraRef.current.takePictureAsync({ quality: 1 });
      if (!photo?.uri) return;
      capturedUri = photo.uri;
      await saveImageToLibrary(photo.uri);
      savedOk = true;
      try {
        const persistedUri = await persistImageFile(photo.uri, 'coach-shot');
        const historyResult: AnalysisResult = {
          analysisId: `direct_coach:shot:${Date.now()}`,
          sourceAnalysisId: 'direct_coach:shot',
          flowType: 'aiCoach',
          overallAssessment: 'Captured with AI Coach guidance.',
          suggestions: [
            {
              title: 'AI Coach Shot',
              concept: 'Captured following AI Coach reference',
              changes: [],
              image_prompt: ''
            }
          ],
          createdAt: new Date().toISOString(),
          originalImageUri: persistedUri,
          originalImageMimeType: 'image/jpeg'
        };
        await addRecentResult(historyResult);
      } catch (historyError) {
        logCameraLifecycleError('coach', 'coach-reshoot-history-save-failed', {
          message: historyError instanceof Error ? historyError.message : String(historyError)
        });
      }
      void TrackingManager.studio.photoAcquired('camera', {
        flowType: 'ai_coach_live',
        facing: cameraFacing,
        hasReference: true
      });
      void TrackingManager.studio.coachReshootCapture();
      void TrackingManager.studio.resultAction('save', 'ai_coach_live', 'direct_coach', false);
      if (isMountedRef.current) {
        showToast('Saved photo to Library ✓');
      }
    } catch (error) {
      if (!savedOk) {
        deleteFileQuietly(capturedUri);
      }
      logCameraLifecycleError('coach', 'coach-reshoot-save-failed', {
        message: error instanceof Error ? error.message : String(error)
      });
      if (!capturedUri) {
        void TrackingManager.studio.photoRejected('capture_failed', 'ai_coach_live');
        if (isMountedRef.current) {
          Alert.alert('Capture failed', 'Please try taking the photo again.');
        }
      } else if (isMountedRef.current) {
        Alert.alert(
          'Save failed',
          toSafeActionMessage(error, 'Could not save this photo.', SAFE_MEDIA_ERROR_MESSAGES)
        );
      }
    } finally {
      coachCaptureLockRef.current = false;
      if (isMountedRef.current) {
        setIsCapturing(false);
      }
    }

    if (savedOk && capturedUri && isMountedRef.current) {
      const showedRating = await RatingManager.tryPromptAfterDelight({
        trigger: 'result_save',
        photoUri: capturedUri,
        caption: 'AI Coach Shot',
        flowType: 'ai_coach_live',
        itemId: 'direct_coach',
        isRetry: false,
        hadGenerationError: false,
        openedFromHistory: false
      });
      if (!showedRating && isMountedRef.current) {
        await AdsManager.showInterstitialIfAppropriate('result_save', {
          flow_type: 'ai_coach_live',
          item_id: 'direct_coach'
        });
      }
    }
  };

  const takePhoto = async () => {
    if (isCapturing || isGeneratingImage || isAnalyzing) return;
    if (isCoachIntent && !isPoseMode && hasCoachReference) {
      await takeCoachReshootPhoto();
      return;
    }
    const requiresApiCall = !(isCoachIntent && hasCoachReference);
    if (requiresApiCall && !(await ensureCaptureAllowed())) return;

    const permission = cameraPermission?.granted
      ? cameraPermission
      : await requestCameraPermission();
    if (!permission.granted) {
      void TrackingManager.studio.photoRejected('permission_denied');
      Alert.alert('Permission needed', 'Please allow camera access in Settings to take a photo.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Open Settings', onPress: openCameraSettings }
      ]);
      return;
    }

    try {
      setIsCapturing(true);
      triggerShutterHaptic(prefHaptic);
      const isCoachDraftCapture = isCoachIntent && !isPoseMode && !hasCoachReference;
      const photo = await cameraRef.current?.takePictureAsync({
        quality: isCoachDraftCapture ? 0.75 : 1
      });
      if (!photo) return;
      if (__DEV__) {
        console.log('[ShotCoach][Camera][takePhoto]', {
          isCoachIntent,
          isPoseMode,
          hasCoachReference,
          isCoachDraftCapture,
          quality: isCoachDraftCapture ? 0.75 : 1,
          width: photo.width,
          height: photo.height
        });
      }
      await handleCapturedPhoto(photo);
    } catch {
      void TrackingManager.studio.photoRejected('capture_failed');
      Alert.alert('Capture failed', 'Please try taking the photo again.');
    } finally {
      setIsCapturing(false);
    }
  };

  const swapCamera = () => {
    if (isCapturing) return;
    triggerControlHaptic(prefHaptic);
    setCameraFacing(current => {
      const next = current === 'back' ? 'front' : 'back';
      void TrackingManager.studio.cameraAction('camera_flip', next);
      return next;
    });
  };

  const handleSelectMode = (nextMode: CameraViewMode) => {
    const activeMode: CameraViewMode = isPoseMode ? 'pose' : 'coach';
    if (nextMode === activeMode || isCapturing || isGeneratingImage || isAnalyzing) {
      return;
    }
    triggerControlHaptic(prefHaptic);
    void TrackingManager.studio.cameraAction('mode_switch', nextMode);
    onSelectViewMode?.(nextMode);
  };

  const handleSelectPose = (nextPose: Pose) => {
    if (!pose || nextPose.id === pose.id) return;
    triggerControlHaptic(prefHaptic);
    void TrackingManager.studio.cameraAction('pose_switch', nextPose.id);
    void AdsManager.showInterstitialIfAppropriate('pose_switch', { pose_id: nextPose.id });
    onPoseChange?.(nextPose);
  };

  const takePosePhoto = async () => {
    if (poseCaptureLockRef.current || isCapturing || isGeneratingImage) return;

    poseCaptureLockRef.current = true;
    const poseAtCapture = pose;
    let capturedUri: string | null = null;
    let savedOk = false;

    try {
      await UserManager.ensureReady();
      const rawPoseIndex = poseAtCapture
        ? collectionPoses.findIndex(entry => entry.id === poseAtCapture.id)
        : -1;
      const poseIndexInCollection = rawPoseIndex >= 0 ? rawPoseIndex : undefined;

      if (!UserManager.canUseNonAi('pose', { poseIndexInCollection })) {
        const state = UserManager.getState();
        const limit =
          state.nonAiPoolMode === 'separate' ? state.nonAiPoseCreditsLimit : state.nonAiCreditsLimit;
        const used =
          state.nonAiPoolMode === 'separate' ? state.nonAiPoseCreditsUsed : state.nonAiCreditsUsed;
        const periodLabel = state.nonAiResetPeriod === 'daily' ? ' today' : '';
        void TrackingManager.gate.hit('non_ai_credit_limit', 'camera_pose', poseAtCapture?.id, used);
        Alert.alert(
          'Pose credits used up',
          `You've used all ${limit} free studio captures${periodLabel}. Upgrade to ShotCoach Pro for unlimited Pose Guide captures.`,
          [
            {
              text: 'Not now',
              style: 'cancel',
              onPress: () => {
                void TrackingManager.gate.action('non_ai_credit_limit', 'dismiss');
              }
            },
            {
              text: 'Upgrade',
              onPress: () => {
                void TrackingManager.gate.action('non_ai_credit_limit', 'upgrade');
                onOpenPaywall('pose_capture_limit', poseAtCapture?.id);
              }
            }
          ]
        );
        return;
      }

      const permission = cameraPermission?.granted
        ? cameraPermission
        : await requestCameraPermission();
      if (!permission.granted) {
        void TrackingManager.studio.photoRejected('permission_denied', 'pose_guide');
        Alert.alert('Permission needed', 'Please allow camera access in Settings to take a photo.', [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Open Settings', onPress: openCameraSettings }
        ]);
        return;
      }

      const libraryPermission = await MediaLibrary.requestPermissionsAsync(true);
      if (!libraryPermission.granted) {
        void TrackingManager.studio.photoRejected('permission_denied', 'pose_guide');
        if (isMountedRef.current) {
          Alert.alert(
            'Photo Library Access Needed',
            'Allow photo library access so Pose Guide can save photos directly to your library.',
            libraryPermission.canAskAgain
              ? [{ text: 'OK', style: 'cancel' }]
              : [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Open Settings', onPress: () => void openCameraSettings() }
                ]
          );
        }
        return;
      }

      if (!isMountedRef.current || !cameraRef.current) return;

      setIsCapturing(true);
      triggerShutterHaptic(prefHaptic);
      triggerShutterFlash();
      const photo = await cameraRef.current.takePictureAsync({ quality: 1 });
      if (!photo?.uri) return;
      capturedUri = photo.uri;
      await saveImageToLibrary(photo.uri);
      savedOk = true;
      try {
        const poseId = poseAtCapture?.id ?? 'unknown';
        const poseTitle = poseAtCapture?.title?.trim() || 'Pose Guide';
        const persistedUri = await persistImageFile(photo.uri, 'pose-capture');
        const historyResult: AnalysisResult = {
          analysisId: `pose:${poseId}:${Date.now()}`,
          sourceAnalysisId: `pose:${poseId}`,
          flowType: 'poseGuide',
          overallAssessment: poseTitle,
          suggestions: [
            {
              title: poseTitle,
              concept: 'Captured with Pose Guide silhouette overlay',
              changes: [],
              image_prompt: ''
            }
          ],
          createdAt: new Date().toISOString(),
          originalImageUri: persistedUri,
          originalImageMimeType: 'image/jpeg'
        };
        await addRecentResult(historyResult);
      } catch (historyError) {
        logCameraLifecycleError('coach', 'pose-capture-history-save-failed', {
          message: historyError instanceof Error ? historyError.message : String(historyError)
        });
      }
      await UserManager.consumeNonAiCredit('pose', { poseIndexInCollection });
      void TrackingManager.studio.photoAcquired('camera', {
        flowType: 'pose_guide',
        itemId: poseAtCapture?.id,
        facing: cameraFacing
      });
      void TrackingManager.studio.resultAction('save', 'pose_guide', poseAtCapture?.id, false);
      if (isMountedRef.current) {
        showToast('Saved photo to Library ✓');
      }
    } catch (error) {
      if (!savedOk) {
        deleteFileQuietly(capturedUri);
      }
      logCameraLifecycleError('coach', 'pose-capture-save-failed', {
        message: error instanceof Error ? error.message : String(error)
      });
      if (!capturedUri) {
        void TrackingManager.studio.photoRejected('capture_failed', 'pose_guide');
        if (isMountedRef.current) {
          Alert.alert('Capture failed', 'Please try taking the photo again.');
        }
      } else if (isMountedRef.current) {
        Alert.alert(
          'Save failed',
          toSafeActionMessage(error, 'Could not save this photo.', SAFE_MEDIA_ERROR_MESSAGES)
        );
      }
    } finally {
      poseCaptureLockRef.current = false;
      if (isMountedRef.current) {
        setIsCapturing(false);
      }
    }

    if (savedOk && capturedUri && poseAtCapture && isMountedRef.current) {
      const showedRating = await RatingManager.tryPromptAfterDelight({
        trigger: 'pose_save',
        photoUri: capturedUri,
        caption: poseAtCapture.title,
        flowType: 'pose_guide',
        itemId: poseAtCapture.id
      });
      if (!showedRating && isMountedRef.current) {
        await AdsManager.showInterstitialIfAppropriate('pose_save', {
          pose_id: poseAtCapture.id
        });
      }
    }
  };

  const handleCoachPhotoFlow = async (
    picked: PickedPhoto,
    options?: { fromGallery?: boolean }
  ) => {
    const fromGallery = Boolean(options?.fromGallery);
    useAnalysisStore.getState().setSelectedPhotoAiTool('ai_coach');

    if (hasCoachReference && !fromGallery) {
      void TrackingManager.studio.coachReshootCapture();
      onPhotoSelected();
      return;
    }

    clearRealtimeState();
    coachFlowAbortRef.current?.abort();
    const abortController = new AbortController();
    coachFlowAbortRef.current = abortController;
    const runId = ++coachFlowRunIdRef.current;
    const flowStart = Date.now();
    console.log('[ShotCoach][Timing][CameraCoachFlow][start]', {
      useDirectCoachFlow: USE_DIRECT_COACH_FLOW,
      coachMode: DEFAULT_COACH_MODE,
      fromGallery
    });

    try {
      if (USE_DIRECT_COACH_FLOW) {
        setIsGeneratingImage(true);
        void TrackingManager.studio.genStart('ai_coach_live', 'direct_coach');
        const generatedUri = await DirectCoachService.generateCoachImage(
          picked.uri,
          picked.mimeType,
          DEFAULT_COACH_MODE,
          coachPreferences,
          abortController.signal
        );
        if (coachFlowRunIdRef.current !== runId || abortController.signal.aborted) return;
        await UserManager.consumeAiCredit();
        if (coachFlowRunIdRef.current !== runId || abortController.signal.aborted) return;
        const durationMs = Date.now() - flowStart;
        void TrackingManager.studio.genSuccess('ai_coach_live', 'direct_coach', durationMs);
        console.log('[ShotCoach][Timing][CameraCoachFlow][done]', {
          useDirectCoachFlow: true,
          coachMode: DEFAULT_COACH_MODE,
          fromGallery,
          totalMs: durationMs
        });

        const coachResult: AnalysisResult = {
          analysisId: `direct_coach:${DEFAULT_COACH_MODE}:${Date.now()}`,
          flowType: 'aiCoach',
          overallAssessment: 'Visual guidance generated by AI Coach.',
          suggestions: [
            {
              title: 'Direct Image Coach',
              concept: 'AI generated visual guidance overlay',
              composition: '',
              camera_angle: '',
              changes: ['Visual overlay applied'],
              image_prompt: ''
            }
          ],
          createdAt: new Date().toISOString(),
          originalImageUri: picked.uri,
          originalImageMimeType: picked.mimeType,
          suggestionGenerations: [{ suggestionIndex: 0, generatedImageUri: generatedUri }],
          generatedImageUri: generatedUri,
          selectedSuggestionIndex: 0
        };

        if (fromGallery) {
          clearRealtimeState();
          setCurrentResult(coachResult);
          void addRecentResult(createGeneratedHistoryResult(coachResult, 0, generatedUri));
          onCoachGalleryResultReady?.(coachResult);
        } else {
          setIsCoachGhostOverlay(false);
          setRealtimeGeneratedImageUri(generatedUri);
          onCoachReferenceCreated?.(generatedUri);
          setCurrentResult(coachResult);
          void (async () => {
            try {
              const [persistedOriginalUri, persistedGeneratedUri] = await Promise.all([
                persistImageFile(picked.uri, 'original-photo'),
                persistImageFile(generatedUri, 'coach-ref')
              ]);
              await addRecentResult(
                createGeneratedHistoryResult(
                  { ...coachResult, originalImageUri: persistedOriginalUri },
                  0,
                  persistedGeneratedUri
                )
              );
            } catch (historyError) {
              logCameraLifecycleError('coach', 'coach-ref-history-save-failed', {
                message: historyError instanceof Error ? historyError.message : String(historyError)
              });
            }
          })();
        }
      } else {
        const parsed = await analyze(picked.uri, picked.mimeType, abortController.signal);
        if (coachFlowRunIdRef.current !== runId || abortController.signal.aborted) return;
        const imagePrompt = parsed.suggestions[0]?.image_prompt;
        if (imagePrompt) {
          setIsGeneratingImage(true);
          void TrackingManager.studio.genStart('ai_coach_live', 'direct_coach');
          const generatedUri = await generateEditedImage(
            imagePrompt,
            picked.uri,
            picked.mimeType,
            'ai_coach',
            abortController.signal
          );
          if (coachFlowRunIdRef.current !== runId || abortController.signal.aborted) return;
          await UserManager.consumeAiCredit();
          if (coachFlowRunIdRef.current !== runId || abortController.signal.aborted) return;
          void TrackingManager.studio.genSuccess(
            'ai_coach_live',
            'direct_coach',
            Date.now() - flowStart
          );
          const historyResult = { ...parsed };
          if (historyResult.suggestions?.[0]) {
            (historyResult.suggestions[0] as unknown as Record<string, unknown>) = {
              ...historyResult.suggestions[0],
              result_image_url: generatedUri
            };
          }
          void addRecentResult(historyResult);
          if (fromGallery) {
            clearRealtimeState();
            setCurrentResult(historyResult);
            onCoachGalleryResultReady?.(historyResult);
          } else {
            setIsCoachGhostOverlay(false);
            setRealtimeGeneratedImageUri(generatedUri);
          }
          console.log('[ShotCoach][Timing][CameraCoachFlow][done]', {
            useDirectCoachFlow: false,
            coachMode: DEFAULT_COACH_MODE,
            fromGallery,
            totalMs: Date.now() - flowStart
          });
        } else {
          await UserManager.consumeAiCredit();
        }
      }
    } catch (error) {
      if (coachFlowRunIdRef.current !== runId || abortController.signal.aborted) return;
      const durationMs = Date.now() - flowStart;
      void TrackingManager.studio.genFail('ai_coach_live', 'direct_coach', error, durationMs);
      console.error('[ShotCoach][Timing][CameraCoachFlow][error]', {
        useDirectCoachFlow: USE_DIRECT_COACH_FLOW,
        coachMode: DEFAULT_COACH_MODE,
        fromGallery,
        totalMs: durationMs,
        message: error instanceof Error ? error.message : String(error)
      });
      console.error(error);
      if (fromGallery) {
        Alert.alert('AI Coach failed', toGuideImageMessage(error));
      }
    } finally {
      if (coachFlowAbortRef.current === abortController) {
        coachFlowAbortRef.current = null;
      }
      if (coachFlowRunIdRef.current === runId) {
        setIsGeneratingImage(false);
      }
    }
  };

  const handlePickerResult = async (result: ImagePicker.ImagePickerResult) => {
    if (result.canceled || !result.assets?.[0]) {
      void TrackingManager.studio.photoRejected('picker_cancelled');
      return;
    }
    const asset = result.assets[0];

    if (asset.width < 512 || asset.height < 512) {
      void TrackingManager.studio.photoRejected('too_small');
      Alert.alert('Image too small', 'Please choose a photo at least 512px wide and tall.');
      return;
    }

    const picked: PickedPhoto = {
      uri: asset.uri,
      width: asset.width,
      height: asset.height,
      fileName: asset.fileName ?? undefined,
      mimeType: asset.mimeType ?? 'image/jpeg',
      fileSize: asset.fileSize
    };

    void TrackingManager.studio.photoAcquired('gallery', {
      facing: cameraFacing,
      hasReference: hasCoachReference
    });
    setCurrentPhoto(picked);
    if (cameraMode === 'pose_ai') {
      setPoseAiSelectedTemplateId(undefined);
    }

    if (isCoachIntent) {
      await handleCoachPhotoFlow(picked, { fromGallery: true });
      return;
    }

    if (intent?.type === 'recipe' && shouldUseLocalFilmEngine()) {
      await UserManager.consumeNonAiCredit('film', {
        recipeId: intent.recipeId === 'all' ? undefined : intent.recipeId
      });
    }

    clearRealtimeState();
    onPhotoSelected();
  };

  const handleCapturedPhoto = async (asset: { uri: string; width: number; height: number }) => {
    if (asset.width < 512 || asset.height < 512) {
      void TrackingManager.studio.photoRejected('too_small');
      Alert.alert('Image too small', 'Please choose a photo at least 512px wide and tall.');
      return;
    }

    const picked: PickedPhoto = {
      uri: asset.uri,
      width: asset.width,
      height: asset.height,
      mimeType: 'image/jpeg'
    };

    void TrackingManager.studio.photoAcquired('camera', {
      facing: cameraFacing,
      hasReference: hasCoachReference
    });
    setCurrentPhoto(picked);
    if (cameraMode === 'pose_ai') {
      setPoseAiSelectedTemplateId(undefined);
    }

    if (isCoachIntent) {
      await handleCoachPhotoFlow(picked);
      return;
    }

    if (intent?.type === 'recipe' && shouldUseLocalFilmEngine()) {
      await UserManager.consumeNonAiCredit('film', {
        recipeId: intent.recipeId === 'all' ? undefined : intent.recipeId
      });
    }

    onPhotoSelected();
  };

  const renderCameraPreview = () => {
    if (!cameraPermission) {
      return (
        <View style={styles.cameraFallback}>
          <Text style={styles.cameraFallbackText}>Preparing optical sensor…</Text>
        </View>
      );
    }

    if (!cameraPermission.granted) {
      return (
        <View style={styles.cameraFallback}>
          <View style={styles.permissionCard}>
            <View
              style={[
                styles.permissionIconWrap,
                {
                  backgroundColor: tokens.accentSoft,
                  borderColor: tokens.accentBorder
                }
              ]}
            >
              <CameraSlash size={30} color={tokens.accent} weight="bold" />
            </View>
            <Text style={styles.permissionTitle}>Camera Permission Required</Text>
            <Text style={styles.permissionSubtitle}>
              Allow camera access to frame your shot with live optical coaching.
            </Text>
            <Pressable
              accessibilityLabel="Open settings to allow camera access"
              accessibilityRole="button"
              onPress={openCameraSettings}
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
      );
    }

    if (!isCameraRuntimeActive) {
      return (
        <View style={styles.cameraFallback}>
          <Text style={styles.cameraFallbackText}>Resuming optical sensor…</Text>
        </View>
      );
    }

    return (
      <CameraView
        key={cameraSessionKey}
        ref={cameraRef}
        active={isCameraRuntimeActive}
        facing={cameraFacing}
        flash={flashMode}
        style={StyleSheet.absoluteFill}
        selectedLens={
          supportsNativeLensSelection && lens && availableLenses.includes(lens) ? lens : undefined
        }
        zoom={isPoseMode ? 0 : zoom}
        barcodeScannerSettings={undefined}
        enableTorch={false}
        mode="picture"
        responsiveOrientationWhenOrientationLocked
        onCameraReady={() => {
          mountErrorRetryCountRef.current = 0;
          markCameraReady({
            facing: cameraFacing,
            lens,
            selectedLensProp: lens && availableLenses.includes(lens) ? lens : undefined,
            zoom,
            flashMode
          });
        }}
        onMountError={event => {
          logCameraLifecycleError('coach', 'mount-error', {
            message: event?.message ?? 'Unknown camera mount error',
            cameraSessionKey,
            isCameraRuntimeActive,
            permissionGranted: cameraPermission?.granted,
            appState: AppState.currentState,
            facing: cameraFacing,
            lens,
            zoom,
            flashMode,
            intentType,
            recipeId,
            toolId,
            retryCount: mountErrorRetryCountRef.current
          });
          retryCameraSession('mount-error');
        }}
        onAvailableLensesChanged={(event: {
          lenses?: string[];
          nativeEvent?: { lenses?: string[] };
        }) => {
          if (!supportsNativeLensSelection) return;
          if (event?.lenses && event.lenses.length > 0) {
            setAvailableLenses(event.lenses);
          } else if (event?.nativeEvent?.lenses && event.nativeEvent.lenses.length > 0) {
            setAvailableLenses(event.nativeEvent.lenses);
          }
        }}
      />
    );
  };

  const bottomPadding = Math.max(insets.bottom, 18);
  const gridBottomInset =
    bottomPadding + (showPoseStrip ? 216 : showCoachGhostOverlay ? 220 : 168);
  const vfTop = topInset + 60;
  const vfBottom = gridBottomInset;

  const handleToggleAngleCoach = () => {
    setIsAngleCoachEnabled(current => {
      const next = !current;
      triggerControlHaptic(prefHaptic);
      void TrackingManager.studio.cameraAction('angle_coach_toggle', next ? 'on' : 'off');
      return next;
    });
  };

  const handleToggleFlash = () => {
    setFlashMode(f => {
      const next = f === 'off' ? 'on' : 'off';
      triggerControlHaptic(prefHaptic);
      void TrackingManager.studio.cameraAction('flash_toggle', next);
      return next;
    });
  };

  const handleToggleOverlayHidden = () => {
    setIsOverlayHidden(current => {
      const next = !current;
      triggerControlHaptic(prefHaptic);
      void TrackingManager.studio.cameraAction('outline_toggle', next ? 'hidden' : 'visible');
      return next;
    });
  };

  const handleToggleOverlayMirrored = () => {
    setIsOverlayMirrored(current => {
      const next = !current;
      triggerControlHaptic(prefHaptic);
      void TrackingManager.studio.cameraAction('mirror_toggle', next ? 'on' : 'off');
      return next;
    });
  };

  const modeSwitcherElement =
    isCoachIntent && onSelectViewMode ? (
      <View style={styles.modeSwitcherPill} accessibilityRole="tablist">
        <Pressable
          accessibilityRole="tab"
          accessibilityState={{ selected: !isPoseMode }}
          onPress={() => handleSelectMode('coach')}
          style={({ pressed }) => [
            styles.modeOption,
            !isPoseMode && { backgroundColor: tokens.accent },
            pressed && styles.pressed
          ]}
        >
          <Text
            style={
              !isPoseMode
                ? [styles.modeOptionText, { color: tokens.onAccent }]
                : styles.modeOptionInactiveText
            }
          >
            AI Coach
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="tab"
          accessibilityState={{ selected: isPoseMode }}
          onPress={() => handleSelectMode('pose')}
          style={({ pressed }) => [
            styles.modeOption,
            isPoseMode && { backgroundColor: tokens.accent },
            pressed && styles.pressed
          ]}
        >
          <Text
            style={
              isPoseMode
                ? [styles.modeOptionText, { color: tokens.onAccent }]
                : styles.modeOptionInactiveText
            }
          >
            Pose Guide
          </Text>
        </Pressable>
      </View>
    ) : (
      <View style={styles.intentBadgePill}>
        <View style={[styles.intentDot, { backgroundColor: tokens.accent }]} />
        <Text numberOfLines={1} style={styles.intentBadgeTitle}>
          {intent?.type === 'tool'
            ? getPhotoAiTool(intent.toolId)?.shortTitle ?? 'AI Darkroom'
            : intent?.type === 'recipe'
              ? getPhotoRecipe(intent.recipeId)?.title ?? 'Film Profile'
              : 'AI Coach'}
        </Text>
      </View>
    );

  return (
    <Screen scroll={false} darkSurface>
      <StatusBar style="light" />
      <View style={styles.root}>
        {/* Live Sensor Feed */}
        <View style={styles.previewLayer}>
          {renderCameraPreview()}

          <LinearGradient
            colors={['rgba(6,8,12,0.48)', 'transparent', 'transparent', 'rgba(6,8,12,0.32)']}
            locations={[0, 0.24, 0.72, 1]}
            pointerEvents="none"
            style={StyleSheet.absoluteFill}
          />

          {/* Fullscreen 3x3 Rule-of-thirds grid */}
          {prefGrid ? (
            <View pointerEvents="none" style={styles.gridOverlay}>
              <View style={[styles.gridVLine, { left: '33.33%' }]} />
              <View style={[styles.gridVLine, { left: '66.66%' }]} />
              <View style={[styles.gridHLine, { top: '33.33%' }]} />
              <View style={[styles.gridHLine, { top: '66.66%' }]} />
            </View>
          ) : null}

          {/* Coach Reference Full-Viewfinder Ghost Overlay */}
          {showCoachGhostOverlay && coachReferencePreviewUri ? (
            <View pointerEvents="none" style={styles.coachGhostOverlayLayer}>
              <Image
                source={{ uri: coachReferencePreviewUri }}
                style={[styles.coachGhostOverlayImage, { opacity: coachGhostOpacity }]}
                resizeMode="cover"
              />
            </View>
          ) : null}

          {/* Live Pose Silhouette Overlay */}
          {isPoseMode && pose && !isOverlayHidden && pose.overlayImage ? (
            <PoseSilhouetteOverlay
              pose={pose}
              top={vfTop}
              bottom={vfBottom}
              opacity={overlayOpacity}
              mirrored={isOverlayMirrored}
              orientation={physicalOrientation}
              iconRotateStyle={iconRotateStyle}
            />
          ) : null}

          {/* Camera Angle & Horizon Coach HUD */}
          <CameraAngleCoachHud
            evaluation={
              isAngleCoachEnabled && !isAnalyzing && !isGeneratingImage
                ? orientationCoach.evaluation
                : null
            }
            top={vfTop}
            bottom={vfBottom}
            showPitchGauge={isPoseMode && Boolean(pose)}
            iconRotateStyle={iconRotateStyle}
          />

          {/* Coach Reference Floating Card */}
          {!isPoseMode && isCoachIntent && coachReferencePreviewUri && !isCoachGhostOverlay ? (
            <View
              style={[
                styles.referencePreview,
                {
                  width: referenceWidth,
                  top: vfTop + 8,
                  right: 20,
                  borderColor: tokens.accent
                }
              ]}
            >
              <Image
                source={{ uri: coachReferencePreviewUri }}
                style={styles.referencePreviewImage}
                resizeMode="cover"
              />
              <View style={styles.referenceTopRow}>
                <View style={[styles.referenceBadge, { backgroundColor: tokens.accent }]}>
                  <Text style={[styles.referenceBadgeText, { color: tokens.onAccent }]}>
                    COACH REF
                  </Text>
                </View>
                <Pressable
                  accessibilityLabel="Delete coach reference"
                  accessibilityRole="button"
                  hitSlop={6}
                  onPress={handleDeleteCoachReference}
                  style={({ pressed }) => [styles.referenceActionBtn, pressed && styles.pressed]}
                >
                  <Trash size={13} color="#FFFFFF" weight="bold" />
                </Pressable>
              </View>
              <View style={styles.referenceBottomRow}>
                <Pressable
                  accessibilityLabel="Expand coach reference to ghost overlay"
                  accessibilityRole="button"
                  onPress={handleToggleCoachGhostOverlay}
                  style={({ pressed }) => [styles.referenceExpandPill, pressed && styles.pressed]}
                >
                  <CornersOut size={13} color="#FFFFFF" weight="bold" />
                  <Text style={styles.referenceExpandText}>GHOST</Text>
                </Pressable>
              </View>
            </View>
          ) : null}

          {/* Realtime Optical Aperture Loading HUD */}
          {!isPoseMode ? (
            <OpticalApertureLoadingHud
              visible={isAnalyzing || isGeneratingImage}
              isAnalyzing={isAnalyzing}
              isGeneratingImage={isGeneratingImage}
              accentColor={tokens.accent}
              accentSoft={tokens.accentSoft}
              accentBorder={tokens.accentBorder}
              successColor={tokens.success}
              onCancel={handleCancelCoachFlow}
            />
          ) : null}

          <Animated.View
            pointerEvents="none"
            style={[styles.shutterFlash, { opacity: shutterFlashAnim }]}
          />
        </View>

        {/* Top Optical Controls */}
        <View style={[styles.topControlsWrap, { paddingTop: topInset + 4 }]}>
          <View style={styles.topRow}>
            <Pressable
              accessibilityLabel="Close Camera"
              accessibilityRole="button"
              onPress={onBack}
              style={({ pressed }) => [styles.glassCircleBtn, pressed && styles.pressed]}
            >
              <Animated.View style={iconRotateStyle}>
                <CaretLeft size={20} color="#FFFFFF" weight="bold" />
              </Animated.View>
            </Pressable>

            {/* Mode Switcher Pill (AI Coach vs Pose Guide) or Active Tool/Recipe Pill */}
            {modeSwitcherElement}

            <View style={styles.topRightActions}>
              <Pressable
                accessibilityLabel={
                  isAngleCoachEnabled
                    ? 'Hide angle & horizon guide'
                    : 'Show angle & horizon guide'
                }
                accessibilityRole="button"
                onPress={handleToggleAngleCoach}
                style={({ pressed }) => [
                  styles.smallGlassCircleBtn,
                  isAngleCoachEnabled && {
                    backgroundColor: tokens.accentSoft,
                    borderColor: tokens.accent
                  },
                  pressed && styles.pressed
                ]}
              >
                <Animated.View style={iconRotateStyle}>
                  <Compass
                    size={16}
                    color={isAngleCoachEnabled ? tokens.accent : '#FFFFFF'}
                    weight="bold"
                  />
                </Animated.View>
              </Pressable>

              <Pressable
                accessibilityLabel={flashMode === 'on' ? 'Turn flash off' : 'Turn flash on'}
                accessibilityRole="button"
                onPress={handleToggleFlash}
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
                accessibilityLabel="Switch front/back camera"
                accessibilityRole="button"
                disabled={isCapturing}
                onPress={swapCamera}
                style={({ pressed }) => [styles.smallGlassCircleBtn, pressed && styles.pressed]}
              >
                <Animated.View style={iconRotateStyle}>
                  <CameraRotate size={16} color="#FFFFFF" weight="bold" />
                </Animated.View>
              </Pressable>
            </View>
          </View>
        </View>

        <View style={styles.spacer} pointerEvents="none" />

        {/* Bottom Camera Deck */}
        {isPoseMode && pose ? (
          <PoseGuideBottomDeck
            pose={pose}
            collectionPoses={collectionPoses}
            overlayOpacity={overlayOpacity}
            isOverlayHidden={isOverlayHidden}
            isOverlayMirrored={isOverlayMirrored}
            isCapturing={isCapturing}
            bottomPadding={bottomPadding}
            iconRotateStyle={iconRotateStyle}
            onChangeOpacity={setOverlayOpacity}
            onToggleHidden={handleToggleOverlayHidden}
            onToggleMirrored={handleToggleOverlayMirrored}
            onSelectPose={handleSelectPose}
            onOpenPoseCollections={onOpenPoseCollections}
            onCapture={() => {
              void takePosePhoto();
            }}
          />
        ) : (
          <LinearGradient
            colors={['transparent', 'rgba(6,8,12,0.34)', 'rgba(6,8,12,0.58)']}
            locations={[0, 0.45, 1]}
            style={[styles.bottomDeck, { paddingBottom: bottomPadding }]}
          >
            {/* Coach Ghost Overlay Controls */}
            {showCoachGhostOverlay ? (
              <View style={styles.ghostControlsRow}>
                <View style={styles.ghostSliderPill}>
                  <OverlayOpacitySlider
                    value={coachGhostOpacity}
                    onChange={setCoachGhostOpacity}
                  />
                </View>
                <Pressable
                  accessibilityLabel="Collapse ghost overlay to corner card"
                  accessibilityRole="button"
                  onPress={handleToggleCoachGhostOverlay}
                  style={({ pressed }) => [styles.ghostActionBtn, pressed && styles.pressed]}
                >
                  <Animated.View style={iconRotateStyle}>
                    <CornersIn size={18} color="#FFFFFF" weight="bold" />
                  </Animated.View>
                </Pressable>
                <Pressable
                  accessibilityLabel="Delete coach reference"
                  accessibilityRole="button"
                  onPress={handleDeleteCoachReference}
                  style={({ pressed }) => [styles.ghostActionBtn, pressed && styles.pressed]}
                >
                  <Animated.View style={iconRotateStyle}>
                    <Trash size={18} color="#FFFFFF" weight="bold" />
                  </Animated.View>
                </Pressable>
              </View>
            ) : null}

            {/* Focal Zoom Dial */}
            <View style={styles.dialRow}>
              <View style={styles.zoomDialPill}>
                {(['0.5', '1', '2'] as const).map(z => {
                  const active = activeZoomLevel === z;
                  return (
                    <Pressable
                      key={z}
                      accessibilityRole="button"
                      onPress={() => handleZoomSelect(z)}
                      style={({ pressed }) => [
                        styles.zoomBtn,
                        active && { backgroundColor: tokens.accent },
                        pressed && styles.pressed
                      ]}
                    >
                      <Animated.View style={iconRotateStyle}>
                        <Text
                          style={[
                            styles.zoomBtnText,
                            { color: active ? tokens.onAccent : 'rgba(255,255,255,0.78)' }
                          ]}
                        >
                          {z}×
                        </Text>
                      </Animated.View>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Primary Shutter Bar */}
            <View style={styles.shutterBar}>
              <Pressable
                accessibilityLabel="Import from Photo Library"
                accessibilityRole="button"
                onPress={() => {
                  void choosePhoto();
                }}
                style={({ pressed }) => [styles.deckSquareBtn, pressed && styles.pressed]}
              >
                <Animated.View style={iconRotateStyle}>
                  <Images size={21} color="#FFFFFF" weight="bold" />
                </Animated.View>
              </Pressable>

              {/* Machined Anodized Shutter Trigger */}
              <Pressable
                accessibilityLabel="Capture Photo"
                accessibilityRole="button"
                disabled={isCapturing || isGeneratingImage}
                onPress={() => {
                  void takePhoto();
                }}
                style={({ pressed }) => [
                  styles.shutterOuter,
                  { borderColor: tokens.accent },
                  (pressed || isCapturing || isGeneratingImage) && styles.shutterPressed
                ]}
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
                  accessibilityLabel="Open Pose Collections"
                  accessibilityRole="button"
                  onPress={onOpenPoseCollections}
                  style={({ pressed }) => [styles.deckSquareBtn, pressed && styles.pressed]}
                >
                  <Animated.View style={iconRotateStyle}>
                    <UserFocus size={21} color="#FFFFFF" weight="bold" />
                  </Animated.View>
                </Pressable>
              ) : (
                <Pressable
                  accessibilityLabel="Switch Camera"
                  accessibilityRole="button"
                  onPress={swapCamera}
                  style={({ pressed }) => [styles.deckSquareBtn, pressed && styles.pressed]}
                >
                  <Animated.View style={iconRotateStyle}>
                    <CameraRotate size={21} color="#FFFFFF" weight="bold" />
                  </Animated.View>
                </Pressable>
              )}
            </View>
          </LinearGradient>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  root: {
    backgroundColor: CAMERA_SENSOR_BG,
    flex: 1,
    justifyContent: 'space-between'
  },
  previewLayer: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: CAMERA_SENSOR_BG
  },
  cameraFallback: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    backgroundColor: CAMERA_SENSOR_BG,
    justifyContent: 'center',
    paddingHorizontal: 28
  },
  cameraFallbackText: {
    color: '#FFFFFF',
    fontFamily: monoFont,
    fontSize: 13,
    fontWeight: '700'
  },
  permissionCard: {
    alignItems: 'center',
    backgroundColor: 'rgba(18, 26, 38, 0.94)',
    borderColor: 'rgba(255, 255, 255, 0.14)',
    borderRadius: 24,
    borderWidth: 1,
    maxWidth: 330,
    padding: 24,
    width: '100%'
  },
  permissionIconWrap: {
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
  gridOverlay: {
    ...StyleSheet.absoluteFillObject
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
  coachGhostOverlayLayer: {
    ...StyleSheet.absoluteFillObject
  },
  coachGhostOverlayImage: {
    height: '100%',
    width: '100%'
  },
  referencePreview: {
    aspectRatio: 0.76,
    backgroundColor: '#000000',
    borderRadius: 16,
    borderWidth: 1.5,
    overflow: 'hidden',
    position: 'absolute',
    right: 20,
    zIndex: 15
  },
  referencePreviewImage: {
    height: '100%',
    width: '100%'
  },
  referenceTopRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    left: 6,
    position: 'absolute',
    right: 6,
    top: 6
  },
  referenceBadge: {
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 2
  },
  referenceBadgeText: {
    fontFamily: monoFont,
    fontSize: 9.5,
    fontWeight: '800'
  },
  referenceActionBtn: {
    alignItems: 'center',
    backgroundColor: 'rgba(6,8,12,0.72)',
    borderColor: 'rgba(255,255,255,0.22)',
    borderRadius: 14,
    borderWidth: 1,
    height: 28,
    justifyContent: 'center',
    width: 28
  },
  referenceBottomRow: {
    alignItems: 'center',
    bottom: 6,
    left: 6,
    position: 'absolute',
    right: 6
  },
  referenceExpandPill: {
    alignItems: 'center',
    backgroundColor: 'rgba(6,8,12,0.72)',
    borderColor: 'rgba(255,255,255,0.22)',
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 5,
    justifyContent: 'center',
    paddingHorizontal: 10,
    paddingVertical: 5,
    width: '100%'
  },
  referenceExpandText: {
    color: '#FFFFFF',
    fontFamily: monoFont,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.4
  },
  ghostControlsRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8
  },
  ghostSliderPill: {
    backgroundColor: 'rgba(255,255,255,0.10)',
    borderColor: 'rgba(255,255,255,0.16)',
    borderRadius: 999,
    borderWidth: 1,
    flex: 1,
    paddingHorizontal: 16,
    paddingVertical: 4
  },
  ghostActionBtn: {
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.10)',
    borderColor: 'rgba(255,255,255,0.16)',
    borderRadius: 20,
    borderWidth: 1,
    height: 40,
    justifyContent: 'center',
    width: 40
  },
  topControlsWrap: {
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
    borderRadius: 18,
    borderWidth: 1,
    height: 36,
    justifyContent: 'center',
    width: 36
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
  intentBadgePill: {
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.62)',
    borderColor: 'rgba(255, 255, 255, 0.16)',
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 7,
    maxWidth: '56%',
    paddingHorizontal: 14,
    paddingVertical: 8
  },
  intentDot: {
    borderRadius: 3.5,
    height: 7,
    width: 7
  },
  intentBadgeTitle: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '800'
  },
  spacer: {
    flex: 1
  },
  bottomDeck: {
    gap: 14,
    paddingHorizontal: 16,
    paddingTop: 22,
    zIndex: 20
  },
  dialRow: {
    alignItems: 'center',
    justifyContent: 'center'
  },
  zoomDialPill: {
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.10)',
    borderColor: 'rgba(255, 255, 255, 0.16)',
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 4,
    padding: 4
  },
  zoomBtn: {
    alignItems: 'center',
    borderRadius: 17,
    height: 34,
    justifyContent: 'center',
    width: 34
  },
  zoomBtnText: {
    fontFamily: monoFont,
    fontSize: 10.5,
    fontVariant: ['tabular-nums'],
    fontWeight: '800'
  },
  shutterBar: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-around'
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
  shutterFlash: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#FFFFFF',
    zIndex: 18
  }
});
