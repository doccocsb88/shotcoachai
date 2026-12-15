import { CameraType, CameraView, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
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
  Images,
  Lightning,
  LightningSlash,
  UserFocus,
  X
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
import { DirectCoachService } from '../../services/coach/DirectCoachService';
import { toGuideImageMessage } from '../../services/errors/appError';
import { generateEditedImage } from '../../services/openai/generateImage';
import { shouldUseLocalFilmEngine } from '../../services/photo-recipes/localFilmRecipeService';
import { getPhotoRecipe } from '../../services/photo-recipes/photoRecipeLibrary';
import { TrackingManager } from '../../services/tracking/TrackingManager';
import { getFreeCaptureLimit } from '../../services/user/usageLimits';
import { UserAccessState, UserManager } from '../../services/user/UserManager';
import { useAnalyzePhoto } from '../analysis/useAnalyzePhoto';
import { getPosesForCollection } from '../pose-collection/poseCollectionCatalog';
import { prefetchCollectionPoses } from '../pose-collection/poseImageCache';
import { logCameraLifecycle, logCameraLifecycleError } from './cameraLifecycleLog';
import { CameraAngleCoachHud } from './CameraAngleCoachHud';
import { triggerControlHaptic, triggerShutterHaptic } from './cameraHaptics';
import { OpticalApertureLoadingHud } from './OpticalApertureLoadingHud';
import {
  PoseGuideBottomDeck,
  PoseGuideLandscapeDock,
  PoseGuideVerticalOpacityRail,
  PoseSilhouetteOverlay
} from './PoseGuideControls';
import { useCameraAppLifecycle } from './useCameraAppLifecycle';
import { useCameraOrientationCoach } from './useCameraOrientationCoach';
import { useCameraReadyWatchdog } from './useCameraReadyWatchdog';
import { useCameraScreenOrientation } from './useCameraScreenOrientation';

const USE_DIRECT_COACH_FLOW = true;
const DEFAULT_OVERLAY_OPACITY = 0.8;
const CAMERA_SENSOR_BG = '#06080C';
const supportsNativeLensSelection = Platform.OS === 'android';

interface Props {
  onBack: () => void;
  onPhotoSelected: () => void;
  onCoachReferenceCreated?: (uri: string) => void;
  onCoachGalleryResultReady?: (result: AnalysisResult) => void;
  onOpenPaywall: () => void;
  viewMode?: CameraViewMode;
  pose?: Pose | null;
  poseList?: Pose[] | null;
  onSelectViewMode?: (mode: CameraViewMode) => void;
  onPoseChange?: (pose: Pose) => void;
  onPoseCaptured?: (photoUri: string) => void;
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
  onCoachGalleryResultReady,
  onOpenPaywall,
  viewMode = 'coach',
  pose,
  poseList,
  onSelectViewMode,
  onPoseChange,
  onPoseCaptured,
  onOpenPoseCollections,
  referenceImageUri,
  intent
}: Props) {
  const cameraRef = useRef<CameraView>(null);
  const { width, height } = useWindowDimensions();
  const topInset = useNavBarTopInset();
  const insets = useSafeAreaInsets();
  const { tokens, prefGrid, prefHaptic } = useV3Theme();
  useCameraScreenOrientation();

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
  const [isPoseDockCollapsed, setIsPoseDockCollapsed] = useState(false);

  const isLandscape = width > height;

  const referenceWidth = Math.min(220, Math.round((Math.min(width, height) * 2) / 5));
  const mountErrorRetryCountRef = useRef(0);
  const coachFlowRunIdRef = useRef(0);
  const coachFlowAbortRef = useRef<AbortController | null>(null);
  const cameraPreviewEnabled = Boolean(cameraPermission?.granted && isCameraRuntimeActive);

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

  const orientationCoach = useCameraOrientationCoach({
    enabled: isAngleCoachEnabled && cameraPreviewEnabled && !isAnalyzing && !isGeneratingImage,
    targetAngle: isPoseMode && pose ? pose.cameraAngle : null,
    cameraFacing: cameraFacing === 'front' ? 'front' : 'back',
    isLandscape,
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
  const isMatchedPoseList = Boolean(isPoseMode && poseList && poseList.length > 0);

  useEffect(() => {
    if (pose?.id) {
      setIsOverlayHidden(false);
    }
  }, [pose?.id]);

  useEffect(() => {
    if (!isPoseMode) {
      setIsPoseDockCollapsed(false);
    }
  }, [isPoseMode]);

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
    return () => {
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

  const showCaptureLimitPaywall = () => {
    const freeCaptureLimit = getFreeCaptureLimit();
    void TrackingManager.gate.hit(
      'capture_limit',
      isPoseMode ? 'camera_pose' : 'camera_coach',
      undefined,
      accessState.freeCaptureCount
    );
    Alert.alert(
      'Unlock unlimited captures',
      `Free users can capture up to ${freeCaptureLimit} photos. Upgrade to ShotCoach Pro for unlimited shooting.`,
      [
        {
          text: 'Not now',
          style: 'cancel',
          onPress: () => {
            void TrackingManager.gate.action('capture_limit', 'dismiss');
          }
        },
        {
          text: 'Upgrade',
          onPress: () => {
            void TrackingManager.gate.action('capture_limit', 'upgrade');
            onOpenPaywall();
          }
        }
      ]
    );
  };

  const ensureCaptureAllowed = async (): Promise<boolean> => {
    if (intent?.type === 'recipe' && shouldUseLocalFilmEngine()) {
      return true;
    }
    await UserManager.ensureReady();
    if (!UserManager.canStartCapture()) {
      showCaptureLimitPaywall();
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

  const takePhoto = async () => {
    if (isCapturing || isGeneratingImage || isAnalyzing) return;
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
    onPoseChange?.(nextPose);
  };

  const takePosePhoto = async () => {
    if (isCapturing || isGeneratingImage) return;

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

    try {
      setIsCapturing(true);
      triggerShutterHaptic(prefHaptic);
      const photo = await cameraRef.current?.takePictureAsync({ quality: 1 });
      if (!photo?.uri) return;
      onPoseCaptured?.(photo.uri);
    } catch {
      void TrackingManager.studio.photoRejected('capture_failed', 'pose_guide');
      Alert.alert('Capture failed', 'Please try taking the photo again.');
    } finally {
      setIsCapturing(false);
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
        await UserManager.trackCaptureCompleted();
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
          setRealtimeGeneratedImageUri(generatedUri);
          onCoachReferenceCreated?.(generatedUri);
          setCurrentResult(coachResult);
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
          await UserManager.trackCaptureCompleted();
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
            setRealtimeGeneratedImageUri(generatedUri);
          }
          console.log('[ShotCoach][Timing][CameraCoachFlow][done]', {
            useDirectCoachFlow: false,
            coachMode: DEFAULT_COACH_MODE,
            fromGallery,
            totalMs: Date.now() - flowStart
          });
        } else {
          await UserManager.trackCaptureCompleted();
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

  const telemetryCueText = (() => {
    if (isAnalyzing) return 'Analyzing composition & lighting…';
    if (isGeneratingImage) return 'Synthesizing live coaching reference…';
    if (intent?.type === 'tool') {
      const tool = getPhotoAiTool(intent.toolId);
      return `${tool.title} · Capture or import RAW frame`;
    }
    if (intent?.type === 'recipe') {
      const recipe = getPhotoRecipe(intent.recipeId);
      return `${recipe?.filmSimulation ?? recipe?.title ?? 'Film Profile'} · Identity locked`;
    }
    const horizonPart =
      isAngleCoachEnabled && orientationCoach.evaluation
        ? `Horizon ${orientationCoach.evaluation.horizonLabel}`
        : 'Horizon 0.0°';
    if (!accessState.isPremium) {
      const left = UserManager.remainingFreeCaptures();
      return `${horizonPart} · ${left} free capture${left === 1 ? '' : 's'} remaining`;
    }
    return `${horizonPart} · Subject aligned on upper-right third`;
  })();

  const activeCueText =
    isPoseMode && pose
      ? isMatchedPoseList
        ? `AI Match (${collectionPoses.length}) · ${pose.howToPose || pose.cameraGuidance || pose.title}`
        : pose.howToPose || pose.cameraGuidance || pose.title
      : telemetryCueText;

  const bottomPadding = Math.max(insets.bottom, 18);
  const gridBottomInset = bottomPadding + (showPoseStrip ? 216 : 168);

  // Landscape Three-Zone Optical Geometry (safe-area aware for left/right Dynamic Island)
  const landscapeLeftInset = Math.max(insets.left, 16);
  const landscapeRightInset = Math.max(insets.right, 16);
  const landscapeTopInset = Math.max(insets.top, 10);
  const landscapeBottomInset = Math.max(insets.bottom, 12);

  const vfTop = isLandscape ? landscapeTopInset + 2 : topInset + 98;
  const vfBottom = isLandscape ? landscapeBottomInset + 4 : gridBottomInset;
  const vfLeft = isLandscape ? landscapeLeftInset + 56 : 16;
  const vfRight = isLandscape ? landscapeRightInset + 96 : 16;
  const landscapeMaxStripWidth = Math.max(140, Math.min(276, width - vfLeft - vfRight - 150));

  const activePoseIndex =
    isPoseMode && pose
      ? Math.max(
          0,
          collectionPoses.findIndex(entry => entry.id === pose.id)
        )
      : 0;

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

  const handleTogglePoseDock = () => {
    triggerControlHaptic(prefHaptic);
    setIsPoseDockCollapsed(current => !current);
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

          {isLandscape ? (
            <>
              <LinearGradient
                colors={['rgba(6,8,12,0.84)', 'rgba(6,8,12,0.42)', 'transparent']}
                locations={[0, 0.55, 1]}
                start={{ x: 0, y: 0.5 }}
                end={{ x: 1, y: 0.5 }}
                pointerEvents="none"
                style={[styles.landscapeVignetteLeft, { width: vfLeft + 28 }]}
              />
              <LinearGradient
                colors={['transparent', 'rgba(6,8,12,0.48)', 'rgba(6,8,12,0.88)']}
                locations={[0, 0.45, 1]}
                start={{ x: 0, y: 0.5 }}
                end={{ x: 1, y: 0.5 }}
                pointerEvents="none"
                style={[styles.landscapeVignetteRight, { width: vfRight + 40 }]}
              />
              <LinearGradient
                colors={['rgba(6,8,12,0.62)', 'transparent', 'rgba(6,8,12,0.68)']}
                locations={[0, 0.45, 1]}
                pointerEvents="none"
                style={StyleSheet.absoluteFill}
              />
            </>
          ) : (
            <LinearGradient
              colors={[
                'rgba(6,8,12,0.62)',
                'transparent',
                isPoseMode ? 'rgba(6,8,12,0.90)' : 'rgba(6,8,12,0.88)'
              ]}
              locations={[0, 0.45, 1]}
              pointerEvents="none"
              style={StyleSheet.absoluteFill}
            />
          )}

          {/* Rule-of-Thirds Optical Grid + V3 Accent Reticles */}
          {prefGrid ? (
            <View
              pointerEvents="none"
              style={[
                styles.gridBox,
                {
                  top: vfTop,
                  bottom: vfBottom,
                  left: vfLeft,
                  right: vfRight
                }
              ]}
            >
              <View style={[styles.gridVLine, { left: '33.33%' }]} />
              <View style={[styles.gridVLine, { left: '66.66%' }]} />
              <View style={[styles.gridHLine, { top: '33.33%' }]} />
              <View style={[styles.gridHLine, { top: '66.66%' }]} />

              <View
                style={[
                  styles.cornerMark,
                  styles.cornerTL,
                  { borderColor: tokens.accent }
                ]}
              />
              <View
                style={[
                  styles.cornerMark,
                  styles.cornerTR,
                  { borderColor: tokens.accent }
                ]}
              />
              <View
                style={[
                  styles.cornerMark,
                  styles.cornerBL,
                  { borderColor: tokens.accent }
                ]}
              />
              <View
                style={[
                  styles.cornerMark,
                  styles.cornerBR,
                  { borderColor: tokens.accent }
                ]}
              />
            </View>
          ) : null}

          {/* Live Pose Silhouette Overlay */}
          {isPoseMode && pose && !isOverlayHidden && pose.overlayImage ? (
            <PoseSilhouetteOverlay
              pose={pose}
              top={isLandscape ? vfTop + 44 : vfTop}
              bottom={
                isLandscape
                  ? vfBottom + (isPoseDockCollapsed ? 36 : 66)
                  : vfBottom
              }
              left={isLandscape ? vfLeft + 44 : 16}
              right={isLandscape ? vfRight + 32 : 16}
              opacity={overlayOpacity}
              mirrored={isOverlayMirrored}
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
            left={vfLeft}
            right={vfRight}
            pillBottomOffset={isLandscape ? (isPoseDockCollapsed ? 42 : 62) : 8}
            showAnglePill={isPoseMode && Boolean(pose)}
          />

          {/* Coach Reference Floating Card */}
          {!isPoseMode && isCoachIntent && coachReferencePreviewUri ? (
            <View
              style={[
                styles.referencePreview,
                {
                  width: isLandscape ? Math.min(130, referenceWidth) : referenceWidth,
                  top: isLandscape ? vfTop + 12 : topInset + 106,
                  right: isLandscape ? vfRight + 14 : 20,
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
                {!referenceImageUri && realtimeGeneratedImageUri ? (
                  <Pressable onPress={clearRealtimeState} style={styles.referenceDismiss}>
                    <X size={14} color="#FFFFFF" weight="bold" />
                  </Pressable>
                ) : null}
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
        </View>

        {isLandscape ? (
          <>
            {/* Landscape Top-Center Floating Mode Switcher + Live Cue Pill */}
            <View
              pointerEvents="box-none"
              style={[
                styles.landscapeTopCenterHud,
                {
                  top: landscapeTopInset,
                  left: vfLeft,
                  right: vfRight
                }
              ]}
            >
              {modeSwitcherElement}
              <View style={styles.telemetryPill}>
                <View style={styles.emeraldPulseDot} />
                <Text numberOfLines={1} style={styles.telemetryText}>
                  {activeCueText}
                </Text>
              </View>
            </View>

            {/* Landscape Left Control Rail (Back + Angle Coach / Flash / Flip) */}
            <View
              style={[
                styles.landscapeLeftRail,
                {
                  left: landscapeLeftInset,
                  top: landscapeTopInset,
                  bottom: landscapeBottomInset
                }
              ]}
            >
              <Pressable
                accessibilityLabel="Close Camera"
                accessibilityRole="button"
                onPress={onBack}
                style={({ pressed }) => [styles.landscapeCircleBtn, pressed && styles.pressed]}
              >
                <CaretLeft size={20} color="#FFFFFF" weight="bold" />
              </Pressable>

              <View style={styles.landscapeLeftUtilityStack}>
                <Pressable
                  accessibilityLabel={
                    isAngleCoachEnabled
                      ? 'Hide angle & horizon guide'
                      : 'Show angle & horizon guide'
                  }
                  accessibilityRole="button"
                  onPress={handleToggleAngleCoach}
                  style={({ pressed }) => [
                    styles.landscapeCircleBtn,
                    isAngleCoachEnabled && {
                      backgroundColor: tokens.accentSoft,
                      borderColor: tokens.accent
                    },
                    pressed && styles.pressed
                  ]}
                >
                  <Compass
                    size={18}
                    color={isAngleCoachEnabled ? tokens.accent : '#FFFFFF'}
                    weight="bold"
                  />
                </Pressable>

                <Pressable
                  accessibilityLabel={flashMode === 'on' ? 'Turn flash off' : 'Turn flash on'}
                  accessibilityRole="button"
                  onPress={handleToggleFlash}
                  style={({ pressed }) => [
                    styles.landscapeCircleBtn,
                    flashMode === 'on' && {
                      backgroundColor: tokens.accent,
                      borderColor: tokens.accent
                    },
                    pressed && styles.pressed
                  ]}
                >
                  {flashMode === 'on' ? (
                    <Lightning size={18} color={tokens.onAccent} weight="fill" />
                  ) : (
                    <LightningSlash size={18} color="#FFFFFF" weight="bold" />
                  )}
                </Pressable>

                <Pressable
                  accessibilityLabel="Switch front/back camera"
                  accessibilityRole="button"
                  disabled={isCapturing}
                  onPress={swapCamera}
                  style={({ pressed }) => [styles.landscapeCircleBtn, pressed && styles.pressed]}
                >
                  <CameraRotate size={18} color="#FFFFFF" weight="bold" />
                </Pressable>
              </View>
            </View>

            {/* Landscape Pose Guide: Left-Edge Vertical Opacity Rail */}
            {isPoseMode && pose ? (
              <View
                pointerEvents="box-none"
                style={[
                  styles.landscapeOpacityRailWrap,
                  {
                    left: vfLeft + 10,
                    top: vfTop,
                    bottom: vfBottom
                  }
                ]}
              >
                <PoseGuideVerticalOpacityRail
                  value={overlayOpacity}
                  onChange={setOverlayOpacity}
                />
              </View>
            ) : null}

            {/* Landscape AI Coach: Vertical Zoom Pill beside Right Shutter Rail */}
            {!isPoseMode ? (
              <View
                pointerEvents="box-none"
                style={[
                  styles.landscapeZoomRailWrap,
                  {
                    right: landscapeRightInset + 84,
                    top: vfTop,
                    bottom: vfBottom
                  }
                ]}
              >
                <View style={styles.landscapeZoomPill}>
                  {(['2', '1', '0.5'] as const).map(z => {
                    const active = activeZoomLevel === z;
                    return (
                      <Pressable
                        key={z}
                        accessibilityRole="button"
                        onPress={() => handleZoomSelect(z)}
                        style={({ pressed }) => [
                          styles.landscapeZoomBtn,
                          active && { backgroundColor: tokens.accent },
                          pressed && styles.pressed
                        ]}
                      >
                        <Text
                          style={[
                            styles.zoomBtnText,
                            { color: active ? tokens.onAccent : 'rgba(255,255,255,0.78)' }
                          ]}
                        >
                          {z}×
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ) : null}

            {/* Landscape Pose Guide: Bottom-Center Collapsible Floating Pose Dock */}
            {isPoseMode && pose ? (
              <View
                pointerEvents="box-none"
                style={[
                  styles.landscapePoseDockWrap,
                  {
                    left: vfLeft,
                    right: vfRight,
                    bottom: landscapeBottomInset + 4
                  }
                ]}
              >
                <PoseGuideLandscapeDock
                  pose={pose}
                  collectionPoses={collectionPoses}
                  isOverlayHidden={isOverlayHidden}
                  isOverlayMirrored={isOverlayMirrored}
                  isCollapsed={isPoseDockCollapsed}
                  maxStripWidth={landscapeMaxStripWidth}
                  onToggleHidden={handleToggleOverlayHidden}
                  onToggleMirrored={handleToggleOverlayMirrored}
                  onToggleCollapsed={handleTogglePoseDock}
                  onSelectPose={handleSelectPose}
                />
              </View>
            ) : null}

            {/* Landscape Right Shutter Rail (Pose Collections + Shutter + Gallery / Pose Counter) */}
            <View
              style={[
                styles.landscapeRightRail,
                {
                  right: landscapeRightInset,
                  top: landscapeTopInset,
                  bottom: landscapeBottomInset
                }
              ]}
            >
              {onOpenPoseCollections ? (
                <Pressable
                  accessibilityLabel="Open Pose Collections"
                  accessibilityRole="button"
                  onPress={onOpenPoseCollections}
                  style={({ pressed }) => [styles.landscapeSquareBtn, pressed && styles.pressed]}
                >
                  <UserFocus size={21} color="#FFFFFF" weight="bold" />
                </Pressable>
              ) : (
                <View style={styles.landscapeSquareSpacer} />
              )}

              <Pressable
                accessibilityLabel="Capture Photo"
                accessibilityRole="button"
                disabled={isCapturing || (!isPoseMode && isGeneratingImage)}
                onPress={() => {
                  if (isPoseMode && pose) {
                    void takePosePhoto();
                  } else {
                    void takePhoto();
                  }
                }}
                style={({ pressed }) => [
                  styles.shutterOuter,
                  { borderColor: tokens.accent },
                  (pressed || isCapturing || (!isPoseMode && isGeneratingImage)) &&
                    styles.shutterPressed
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

              {isPoseMode && pose ? (
                <Pressable
                  accessibilityLabel={
                    isPoseDockCollapsed ? 'Show pose strip' : 'Hide pose strip'
                  }
                  accessibilityRole="button"
                  onPress={handleTogglePoseDock}
                  style={({ pressed }) => [
                    styles.landscapePoseCounterBtn,
                    !isPoseDockCollapsed && {
                      borderColor: tokens.accentBorder,
                      backgroundColor: tokens.accentSoft
                    },
                    pressed && styles.pressed
                  ]}
                >
                  <Text style={styles.landscapePoseCounterNum}>
                    {collectionPoses.length > 1
                      ? `${activePoseIndex + 1}/${collectionPoses.length}`
                      : '1/1'}
                  </Text>
                  <Text style={styles.landscapePoseCounterLbl}>POSE</Text>
                </Pressable>
              ) : (
                <Pressable
                  accessibilityLabel="Import from Photo Library"
                  accessibilityRole="button"
                  onPress={() => {
                    void choosePhoto();
                  }}
                  style={({ pressed }) => [styles.landscapeSquareBtn, pressed && styles.pressed]}
                >
                  <Images size={21} color="#FFFFFF" weight="bold" />
                </Pressable>
              )}
            </View>
          </>
        ) : (
          <>
            {/* Portrait Top Optical Controls */}
            <View style={[styles.topControlsWrap, { paddingTop: topInset + 4 }]}>
              <View style={styles.topRow}>
                <Pressable
                  accessibilityLabel="Close Camera"
                  accessibilityRole="button"
                  onPress={onBack}
                  style={({ pressed }) => [styles.glassCircleBtn, pressed && styles.pressed]}
                >
                  <CaretLeft size={20} color="#FFFFFF" weight="bold" />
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
                    <Compass
                      size={16}
                      color={isAngleCoachEnabled ? tokens.accent : '#FFFFFF'}
                      weight="bold"
                    />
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
                    {flashMode === 'on' ? (
                      <Lightning size={16} color={tokens.onAccent} weight="fill" />
                    ) : (
                      <LightningSlash size={16} color="#FFFFFF" weight="bold" />
                    )}
                  </Pressable>

                  <Pressable
                    accessibilityLabel="Switch front/back camera"
                    accessibilityRole="button"
                    disabled={isCapturing}
                    onPress={swapCamera}
                    style={({ pressed }) => [styles.smallGlassCircleBtn, pressed && styles.pressed]}
                  >
                    <CameraRotate size={16} color="#FFFFFF" weight="bold" />
                  </Pressable>
                </View>
              </View>

              {/* Live AI Telemetry Pill */}
              <View style={styles.telemetryRow}>
                <View style={styles.telemetryPill}>
                  <View style={styles.emeraldPulseDot} />
                  <Text numberOfLines={1} style={styles.telemetryText}>
                    {activeCueText}
                  </Text>
                </View>
              </View>
            </View>

            <View style={styles.spacer} pointerEvents="none" />

            {/* Portrait Bottom Camera Deck */}
            {isPoseMode && pose ? (
              <PoseGuideBottomDeck
                pose={pose}
                collectionPoses={collectionPoses}
                overlayOpacity={overlayOpacity}
                isOverlayHidden={isOverlayHidden}
                isOverlayMirrored={isOverlayMirrored}
                isCapturing={isCapturing}
                bottomPadding={bottomPadding}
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
                colors={['transparent', 'rgba(6,8,12,0.88)', '#06080C']}
                locations={[0, 0.42, 1]}
                style={[styles.bottomDeck, { paddingBottom: bottomPadding }]}
              >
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
                          <Text
                            style={[
                              styles.zoomBtnText,
                              { color: active ? tokens.onAccent : 'rgba(255,255,255,0.78)' }
                            ]}
                          >
                            {z}×
                          </Text>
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
                    <Images size={21} color="#FFFFFF" weight="bold" />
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
                      <UserFocus size={21} color="#FFFFFF" weight="bold" />
                    </Pressable>
                  ) : (
                    <Pressable
                      accessibilityLabel="Switch Camera"
                      accessibilityRole="button"
                      onPress={swapCamera}
                      style={({ pressed }) => [styles.deckSquareBtn, pressed && styles.pressed]}
                    >
                      <CameraRotate size={21} color="#FFFFFF" weight="bold" />
                    </Pressable>
                  )}
                </View>
              </LinearGradient>
            )}
          </>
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
  referenceDismiss: {
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.6)',
    borderRadius: 12,
    height: 24,
    justifyContent: 'center',
    width: 24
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
    borderRadius: 999,
    height: 30,
    justifyContent: 'center',
    minWidth: 38,
    paddingHorizontal: 8
  },
  zoomBtnText: {
    fontFamily: monoFont,
    fontSize: 11.5,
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
  landscapeVignetteLeft: {
    bottom: 0,
    left: 0,
    position: 'absolute',
    top: 0
  },
  landscapeVignetteRight: {
    bottom: 0,
    position: 'absolute',
    right: 0,
    top: 0
  },
  landscapeTopCenterHud: {
    alignItems: 'center',
    gap: 6,
    position: 'absolute',
    zIndex: 25
  },
  landscapeLeftRail: {
    alignItems: 'center',
    justifyContent: 'space-between',
    position: 'absolute',
    width: 46,
    zIndex: 30
  },
  landscapeLeftUtilityStack: {
    alignItems: 'center',
    gap: 10
  },
  landscapeCircleBtn: {
    alignItems: 'center',
    backgroundColor: 'rgba(10, 12, 18, 0.72)',
    borderColor: 'rgba(255, 255, 255, 0.16)',
    borderRadius: 21,
    borderWidth: 1,
    height: 42,
    justifyContent: 'center',
    width: 42
  },
  landscapeOpacityRailWrap: {
    justifyContent: 'center',
    position: 'absolute',
    zIndex: 26
  },
  landscapeZoomRailWrap: {
    justifyContent: 'center',
    position: 'absolute',
    zIndex: 28
  },
  landscapeZoomPill: {
    alignItems: 'center',
    backgroundColor: 'rgba(10, 12, 18, 0.72)',
    borderColor: 'rgba(255, 255, 255, 0.16)',
    borderRadius: 999,
    borderWidth: 1,
    gap: 4,
    padding: 4
  },
  landscapeZoomBtn: {
    alignItems: 'center',
    borderRadius: 17,
    height: 34,
    justifyContent: 'center',
    width: 34
  },
  landscapePoseDockWrap: {
    alignItems: 'center',
    position: 'absolute',
    zIndex: 28
  },
  landscapeRightRail: {
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
    position: 'absolute',
    width: 78,
    zIndex: 30
  },
  landscapeSquareBtn: {
    alignItems: 'center',
    backgroundColor: 'rgba(10, 12, 18, 0.72)',
    borderColor: 'rgba(255, 255, 255, 0.18)',
    borderCurve: 'continuous',
    borderRadius: 14,
    borderWidth: 1,
    height: 44,
    justifyContent: 'center',
    width: 44
  },
  landscapeSquareSpacer: {
    height: 44,
    width: 44
  },
  landscapePoseCounterBtn: {
    alignItems: 'center',
    backgroundColor: 'rgba(10, 12, 18, 0.72)',
    borderColor: 'rgba(255, 255, 255, 0.18)',
    borderCurve: 'continuous',
    borderRadius: 14,
    borderWidth: 1,
    gap: 1,
    height: 44,
    justifyContent: 'center',
    width: 44
  },
  landscapePoseCounterNum: {
    color: '#FFFFFF',
    fontFamily: monoFont,
    fontSize: 11,
    fontVariant: ['tabular-nums'],
    fontWeight: '800',
    lineHeight: 13
  },
  landscapePoseCounterLbl: {
    color: 'rgba(255, 255, 255, 0.72)',
    fontSize: 8.5,
    fontWeight: '700',
    letterSpacing: 0.6
  }
});
