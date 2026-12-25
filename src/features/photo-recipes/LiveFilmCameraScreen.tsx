import { useCameraPermissions } from 'expo-camera';
import { LinearGradient } from 'expo-linear-gradient';
import * as MediaLibrary from 'expo-media-library';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  Linking,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  CameraRotate,
  CameraSlash,
  Compass,
  Crown,
  GridFour,
  Images,
  Info,
  Lightning,
  LightningA,
  LightningSlash,
  SlidersHorizontal
} from 'phosphor-react-native';

import { OpticalApertureSpinner } from '../../components/common/OpticalApertureSpinner';
import { Screen } from '../../components/common/Screen';
import {
  getRecipeDisplayTitle,
  getRecipeStockLabel,
  type RecipeFilterTab
} from '../../components/v3/recipeUiHelpers';
import { useNavBarTopInset } from '../../constants/layout';
import { monoFont, radius } from '../../constants/theme';
import { createPhotoRecipeResult } from '../../core/navigation/createFlowResult';
import { useAnalysisStore } from '../../core/store/analysisStore';
import { useV3Theme } from '../../core/store/studioThemeStore';
import { useI18n } from '../../i18n';
import {
  createGeneratedHistoryResult,
  mergeSuggestionGeneration,
  PickedPhoto
} from '../../models/analysis';
import { PhotoRecipe } from '../../models/photoRecipe';
import { AdsManager } from '../../services/ads/AdsManager';
import { toSafeActionMessage } from '../../services/errors/appError';
import {
  normalizeRecipeForLocalEngine,
  parseExposureCompensation
} from '../../services/photo-recipes/localFilmRecipeParams';
import { applyRecipeLocally } from '../../services/photo-recipes/localFilmRecipeService';
import { getPhotoRecipe, PHOTO_RECIPES } from '../../services/photo-recipes/photoRecipeLibrary';
import { RatingManager } from '../../services/rating/RatingManager';
import { saveImageToLibrary } from '../../services/share/shareGuide';
import { TrackingManager } from '../../services/tracking/TrackingManager';
import { UserAccessState, UserManager } from '../../services/user/UserManager';
import { triggerControlHaptic, triggerShutterHaptic } from '../camera/cameraHaptics';
import { logCameraLifecycle, logCameraLifecycleError } from '../camera/cameraLifecycleLog';
import { CameraAngleCoachOverlay } from '../camera/CameraAngleCoachOverlay';
import {
  CameraBackButton,
  CameraRightRail,
  type CameraRightRailItem
} from '../camera/CameraRightRail';
import { getCompositionGuideSpec } from '../camera/compositionGuides';
import { CompositionGuideOverlay } from '../camera/CompositionGuideOverlay';
import { CompositionGuidePicker } from '../camera/CompositionGuidePicker';
import { SmartCompositionOverlay } from '../camera/SmartCompositionOverlay';
import { useCameraAppLifecycle } from '../camera/useCameraAppLifecycle';
import { useCameraIconRotation } from '../camera/useCameraIconRotation';
import { useSmartComposition } from '../camera/useSmartComposition';
import { RecipeDetailScreen } from './RecipeDetailScreen';
import { FilmIntensitySlider } from './components/FilmIntensitySlider';
import { FilmStudioStrip } from './components/FilmStudioStrip';
import {
  LiveFilmCameraView,
  type LiveFilmCameraErrorEvent,
  type LiveFilmCameraReadyEvent,
  type LiveFilmCameraViewHandle,
  type LiveFilmFacing,
  type LiveFilmFlashMode
} from './components/LiveFilmCameraView';

const CAMERA_BG = '#06080C';
const EXPORT_MAX_EDGE = 3840;
import { deleteFileQuietly, SAFE_MEDIA_ERROR_MESSAGES } from '../../utils/mediaFileUtils';

interface Props {
  initialRecipeId: string | null;
  onBack: () => void;
  onPhotoCaptured: (
    recipeId: string | null,
    intensity: number,
    source: 'camera' | 'gallery'
  ) => void;
  onPickGalleryPhoto: (recipeId?: string) => Promise<PickedPhoto | null>;
  onOpenPaywall: (recipeId: string) => void;
}

interface FocusIndicatorState {
  x: number;
  y: number;
  visible: boolean;
}

/**
 * Real-time GPU Film Simulation Camera:
 * Applies all film recipes directly on the live viewfinder (Metal / GLES 3.0),
 * renders the active film look at full resolution on shutter capture,
 * and saves directly to the Photo Library.
 */
export function LiveFilmCameraScreen({
  initialRecipeId,
  onBack,
  onPhotoCaptured,
  onPickGalleryPhoto,
  onOpenPaywall
}: Props) {
  const insets = useSafeAreaInsets();
  const topInset = useNavBarTopInset();
  const { t } = useI18n();
  const {
    tokens,
    prefHaptic,
    compositionGuide,
    compositionGuideVariant,
    setCompositionGuide,
    cycleCompositionGuideVariant,
    toggleCompositionGuideQuick,
    showToast
  } = useV3Theme();
  const addRecentResult = useAnalysisStore(state => state.addRecentResult);

  const [cameraPermission, requestCameraPermission, getCameraPermission] =
    useCameraPermissions();

  const [activeRecipeId, setActiveRecipeId] = useState<string | null>(() =>
    initialRecipeId === null
      ? null
      : (getPhotoRecipe(initialRecipeId)?.id ?? PHOTO_RECIPES[0].id)
  );
  const [activeCategory, setActiveCategory] = useState<RecipeFilterTab>('all');
  const [intensityMap, setIntensityMap] = useState<Record<string, number>>({});
  const [showIntensitySlider, setShowIntensitySlider] = useState(false);

  const [facing, setFacing] = useState<LiveFilmFacing>('back');
  const [flash, setFlash] = useState<LiveFilmFlashMode>('off');
  const [zoom, setZoom] = useState<number>(1);
  const [hasUltrawide, setHasUltrawide] = useState(false);
  const [supportsSensorEv, setSupportsSensorEv] = useState(false);
  const [compositionPickerVisible, setCompositionPickerVisible] = useState(false);
  const [isAngleCoachEnabled, setIsAngleCoachEnabled] = useState(true);
  const [specSheetVisible, setSpecSheetVisible] = useState(false);
  const [isCapturing, setIsCapturing] = useState(false);
  const [isPickingGallery, setIsPickingGallery] = useState(false);
  const [cameraSimulated, setCameraSimulated] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [accessState, setAccessState] = useState<UserAccessState>(() =>
    UserManager.getState()
  );
  const [bottomDeckHeight, setBottomDeckHeight] = useState(0);
  const [focusIndicator, setFocusIndicator] = useState<FocusIndicatorState>({
    x: 0,
    y: 0,
    visible: false
  });

  const smart = useSmartComposition(isCapturing);
  const handleSmartReady = smart.handleReady;

  const cameraRef = useRef<LiveFilmCameraViewHandle>(null);
  const stageSizeRef = useRef({ width: 0, height: 0 });
  const focusAnim = useRef(new Animated.Value(0)).current;
  const shutterFlashAnim = useRef(new Animated.Value(0)).current;
  const focusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const captureLockRef = useRef(false);
  const isMountedRef = useRef(true);

  const triggerShutterFlash = useCallback(() => {
    shutterFlashAnim.stopAnimation();
    shutterFlashAnim.setValue(0.55);
    Animated.timing(shutterFlashAnim, {
      toValue: 0,
      duration: 220,
      useNativeDriver: true
    }).start();
  }, [shutterFlashAnim]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (focusTimerRef.current) {
        clearTimeout(focusTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (initialRecipeId === null) {
      setActiveRecipeId(null);
      return;
    }
    const resolved = getPhotoRecipe(initialRecipeId)?.id;
    if (resolved) {
      setActiveRecipeId(resolved);
    }
  }, [initialRecipeId]);

  useEffect(() => {
    const unsubscribe = UserManager.subscribe(setAccessState);
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (cameraPermission && !cameraPermission.granted && cameraPermission.canAskAgain) {
      void requestCameraPermission();
    }
  }, [cameraPermission, requestCameraPermission]);

  const activeRecipe = useMemo<PhotoRecipe | null>(
    () => (activeRecipeId ? (getPhotoRecipe(activeRecipeId) ?? null) : null),
    [activeRecipeId]
  );

  const activeIntensity = activeRecipe ? (intensityMap[activeRecipe.id] ?? 1) : 0;
  const isProPreview = activeRecipe
    ? UserManager.shouldShowRecipeProBadge(activeRecipe.id, true)
    : false;

  const { isCameraRuntimeActive } = useCameraAppLifecycle({
    scope: 'live_film',
    intentType: 'recipe',
    recipeId: activeRecipe?.id
  });

  const isCameraActive = Boolean(
    cameraPermission?.granted && isCameraRuntimeActive && !specSheetVisible
  );
  const { iconRotateStyle, orientation: physicalOrientation } = useCameraIconRotation({
    enabled: isCameraRuntimeActive && !specSheetVisible
  });

  const baseRecipeExposureBias = useMemo(
    () => (activeRecipe ? parseExposureCompensation(activeRecipe.exposureCompensation) : 0),
    [activeRecipe]
  );
  const sensorExposureBias =
    supportsSensorEv && activeRecipe ? baseRecipeExposureBias * activeIntensity : 0;

  const recipeParams = useMemo(
    () =>
      normalizeRecipeForLocalEngine(activeRecipe ?? PHOTO_RECIPES[0], {
        intensity: activeRecipe ? activeIntensity : 0,
        seed: 0.37,
        exposureBias: supportsSensorEv ? 0 : undefined
      }),
    [activeIntensity, activeRecipe, supportsSensorEv]
  );

  const handleStageLayout = useCallback((event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    stageSizeRef.current = { width, height };
  }, []);

  const handleBottomDeckLayout = useCallback((event: LayoutChangeEvent) => {
    const { height } = event.nativeEvent.layout;
    if (height <= 0) return;
    setBottomDeckHeight(prev => (Math.abs(prev - height) >= 1 ? height : prev));
  }, []);

  const handleCameraReady = useCallback(
    (event: { nativeEvent: LiveFilmCameraReadyEvent }) => {
      const {
        available,
        simulated,
        hasUltrawide: ultrawide,
        supportsExposureCompensation
      } = event.nativeEvent;
      logCameraLifecycle('live_film', 'camera-ready', {
        available,
        simulated: Boolean(simulated),
        hasUltrawide: Boolean(ultrawide),
        supportsExposureCompensation: Boolean(supportsExposureCompensation),
        facing
      });
      setCameraSimulated(Boolean(simulated || !available));
      setHasUltrawide(Boolean(ultrawide));
      setSupportsSensorEv(Boolean(available && !simulated && supportsExposureCompensation));
      setCameraError(null);
      handleSmartReady(event.nativeEvent);
    },
    [facing, handleSmartReady]
  );

  const handleCameraError = useCallback(
    (event: { nativeEvent: LiveFilmCameraErrorEvent }) => {
      const msg = event.nativeEvent?.message ?? 'Live camera preview failed.';
      logCameraLifecycleError('live_film', 'camera-error', { message: msg, facing });
      setCameraError(msg);
    },
    [facing]
  );

  const handleTapToFocus = useCallback(
    (event: GestureResponderEvent) => {
      if (!isCameraActive || cameraSimulated) return;
      const { width, height } = stageSizeRef.current;
      if (width <= 0 || height <= 0) return;

      const { locationX, locationY } = event.nativeEvent;
      const normX = Math.max(0, Math.min(1, locationX / width));
      const normY = Math.max(0, Math.min(1, locationY / height));

      void cameraRef.current?.focusAtPoint(normX, normY);
      triggerControlHaptic(prefHaptic);

      if (focusTimerRef.current) {
        clearTimeout(focusTimerRef.current);
      }
      setFocusIndicator({ x: locationX, y: locationY, visible: true });
      focusAnim.setValue(1.25);
      Animated.spring(focusAnim, {
        toValue: 1,
        friction: 7,
        tension: 120,
        useNativeDriver: true
      }).start();

      focusTimerRef.current = setTimeout(() => {
        if (isMountedRef.current) {
          setFocusIndicator(prev => ({ ...prev, visible: false }));
        }
      }, 950);
    },
    [cameraSimulated, focusAnim, isCameraActive, prefHaptic]
  );

  useEffect(() => {
    if (isCapturing) {
      setCompositionPickerVisible(false);
    }
  }, [isCapturing]);

  const handleCycleFlash = useCallback(() => {
    if (facing === 'front') return;
    triggerControlHaptic(prefHaptic);
    setFlash(prev => (prev === 'off' ? 'auto' : prev === 'auto' ? 'on' : 'off'));
  }, [facing, prefHaptic]);

  const handleFlipCamera = useCallback(() => {
    triggerControlHaptic(prefHaptic);
    setZoom(1);
    setFacing(prev => (prev === 'back' ? 'front' : 'back'));
  }, [prefHaptic]);

  const handleSelectZoom = useCallback(
    (nextZoom: number) => {
      if (facing === 'front') return;
      triggerControlHaptic(prefHaptic);
      setZoom(nextZoom);
    },
    [facing, prefHaptic]
  );

  const handleSelectRecipe = useCallback((recipe: PhotoRecipe) => {
    setActiveRecipeId(recipe.id);
    void AdsManager.showInterstitialIfAppropriate('film_studio_switch_recipe', {
      recipe_id: recipe.id
    });
  }, []);

  const handleClearRecipe = useCallback(() => {
    setActiveRecipeId(null);
    setShowIntensitySlider(false);
    setSpecSheetVisible(false);
  }, []);

  const handleToggleIntensity = useCallback(() => {
    if (!activeRecipe) return;
    triggerControlHaptic(prefHaptic);
    setShowIntensitySlider(prev => !prev);
  }, [activeRecipe, prefHaptic]);

  const handleIntensityChange = useCallback(
    (value: number) => {
      if (!activeRecipe) return;
      setIntensityMap(prev => ({
        ...prev,
        [activeRecipe.id]: value
      }));
    },
    [activeRecipe]
  );

  const handleOpenSettings = useCallback(async () => {
    await Linking.openSettings();
    if (Platform.OS === 'ios' || Platform.OS === 'android') {
      void getCameraPermission();
    }
  }, [getCameraPermission]);

  const handleQuickGallery = useCallback(async () => {
    if (isCapturing || isPickingGallery) return;
    triggerControlHaptic(prefHaptic);
    setIsPickingGallery(true);
    try {
      const picked = await onPickGalleryPhoto(activeRecipe?.id);
      if (!picked || !isMountedRef.current) return;
      onPhotoCaptured(
        activeRecipe?.id ?? null,
        activeRecipe ? activeIntensity : 0,
        'gallery'
      );
    } finally {
      if (isMountedRef.current) {
        setIsPickingGallery(false);
      }
    }
  }, [
    activeIntensity,
    activeRecipe,
    isCapturing,
    isPickingGallery,
    onPickGalleryPhoto,
    onPhotoCaptured,
    prefHaptic
  ]);

  const handleCapture = useCallback(async () => {
    if (captureLockRef.current || isCapturing || isPickingGallery || !isCameraActive) return;

    if (cameraSimulated || !cameraRef.current) {
      Alert.alert(
        'Camera Unavailable',
        'Live camera sensor is unavailable on this simulator. Choose a photo from your library to preview and save in Film Studio.',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Choose Photo', onPress: () => void handleQuickGallery() }
        ]
      );
      return;
    }

    captureLockRef.current = true;
    let rawUri: string | null = null;
    let exportedUri: string | null = null;
    let savedOk = false;
    const recipeAtCapture = activeRecipe;
    const recipeTitleAtCapture = recipeAtCapture
      ? getRecipeDisplayTitle(recipeAtCapture)
      : 'Original';

    try {
      if (recipeAtCapture) {
        await UserManager.ensureReady();
        if (!UserManager.canUseNonAi('film', { recipeId: recipeAtCapture.id })) {
          const state = UserManager.getState();
          const isLockedMode = UserManager.isLocalFilmLockedForExport(recipeAtCapture.id);
          const limit =
            state.nonAiPoolMode === 'separate' ? state.nonAiFilmCreditsLimit : state.nonAiCreditsLimit;
          const used =
            state.nonAiPoolMode === 'separate' ? state.nonAiFilmCreditsUsed : state.nonAiCreditsUsed;
          const gateType = isLockedMode ? 'locked_recipe' : 'non_ai_credit_limit';
          const periodLabel = state.nonAiResetPeriod === 'daily' ? ' today' : '';
          void TrackingManager.gate.hit(gateType, 'live_film_camera', recipeAtCapture.id, used);

          if (isLockedMode) {
            onOpenPaywall(recipeAtCapture.id);
            return;
          }

          Alert.alert(
            'Film credits used up',
            `You've used all ${limit} free studio captures${periodLabel}. Upgrade to ShotCoach PRO for unlimited Film Studio captures.`,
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
                  onOpenPaywall(recipeAtCapture.id);
                }
              }
            ]
          );
          return;
        }
      }

      const libraryPermission = await MediaLibrary.requestPermissionsAsync(true);
      if (!libraryPermission.granted) {
        if (isMountedRef.current) {
          Alert.alert(
            'Photo Library Access Needed',
            'Allow photo library access so Film Camera can save photos directly to your library.',
            libraryPermission.canAskAgain
              ? [{ text: 'OK', style: 'cancel' }]
              : [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Open Settings', onPress: () => void handleOpenSettings() }
                ]
          );
        }
        return;
      }

      if (!isMountedRef.current || !cameraRef.current) return;

      const intensityAtCapture = recipeAtCapture ? activeIntensity : 0;
      const sensorAppliedEvAtCapture = supportsSensorEv;
      const startMs = Date.now();

      triggerShutterHaptic(prefHaptic);
      triggerShutterFlash();
      setIsCapturing(true);

      const captured = await cameraRef.current.capturePhoto(
        facing === 'front' ? 'off' : flash
      );
      rawUri = captured.uri;
      exportedUri = captured.uri;

      if (recipeAtCapture && intensityAtCapture > 0.005) {
        const rendered = await applyRecipeLocally({
          recipe: recipeAtCapture,
          originalImageUri: captured.uri,
          intensity: intensityAtCapture,
          maxOutputEdge: EXPORT_MAX_EDGE,
          exposureBias: sensorAppliedEvAtCapture ? 0 : undefined
        });
        exportedUri = rendered.generatedImageUri;
      }

      await saveImageToLibrary(exportedUri);
      savedOk = true;

      if (recipeAtCapture) {
        await UserManager.consumeNonAiCredit('film', { recipeId: recipeAtCapture.id });

        const picked: PickedPhoto = {
          uri: captured.uri,
          width: Math.max(512, captured.width || 1080),
          height: Math.max(512, captured.height || 1440),
          mimeType: 'image/jpeg'
        };
        try {
          const baseResult = createPhotoRecipeResult(picked, recipeAtCapture);
          const merged = mergeSuggestionGeneration(baseResult, 0, exportedUri);
          const historyResult = createGeneratedHistoryResult(merged, 0, exportedUri);
          await addRecentResult(historyResult);
        } catch (historyError) {
          logCameraLifecycleError('live_film', 'history-save-failed', {
            message: historyError instanceof Error ? historyError.message : String(historyError)
          });
        }

        void TrackingManager.studio.photoAcquired('camera', {
          facing
        });
        void TrackingManager.studio.genSuccess(
          'photo_recipe',
          recipeAtCapture.id,
          Date.now() - startMs,
          false
        );
        void TrackingManager.studio.resultAction('save', 'photo_recipe', recipeAtCapture.id, false);
      } else {
        void TrackingManager.studio.photoAcquired('camera', {
          facing
        });
      }

      if (isMountedRef.current) {
        showToast(
          recipeAtCapture ? 'Saved photo to Library ✓' : 'Saved original photo to Library ✓'
        );
      }
    } catch (error) {
      if (!savedOk) {
        deleteFileQuietly(rawUri);
        if (exportedUri && exportedUri !== rawUri) {
          deleteFileQuietly(exportedUri);
        }
      }
      logCameraLifecycleError('live_film', 'capture-failed', {
        message: error instanceof Error ? error.message : String(error)
      });
      if (isMountedRef.current) {
        Alert.alert(
          'Save failed',
          toSafeActionMessage(
            error,
            'Unable to capture and save photo.',
            SAFE_MEDIA_ERROR_MESSAGES
          )
        );
      }
    } finally {
      captureLockRef.current = false;
      if (isMountedRef.current) {
        setIsCapturing(false);
      }
    }

    if (savedOk && exportedUri && recipeAtCapture && isMountedRef.current) {
      const showedRating = await RatingManager.tryPromptAfterDelight({
        trigger: 'result_save',
        photoUri: exportedUri,
        caption: recipeTitleAtCapture,
        flowType: 'photo_recipe',
        itemId: recipeAtCapture.id,
        isRetry: false,
        hadGenerationError: false,
        openedFromHistory: false
      });
      if (!showedRating && isMountedRef.current) {
        await AdsManager.showInterstitialIfAppropriate('result_save', {
          flow_type: 'photo_recipe',
          item_id: recipeAtCapture.id
        });
      }
    }
  }, [
    activeIntensity,
    activeRecipe,
    addRecentResult,
    cameraSimulated,
    facing,
    flash,
    handleOpenSettings,
    handleQuickGallery,
    isCameraActive,
    isCapturing,
    isPickingGallery,
    onOpenPaywall,
    prefHaptic,
    showToast,
    supportsSensorEv,
    triggerShutterFlash
  ]);

  const recipeTitle = activeRecipe ? getRecipeDisplayTitle(activeRecipe) : 'Original';
  const stockLabel = activeRecipe
    ? getRecipeStockLabel(activeRecipe).toUpperCase()
    : 'STANDARD CAMERA';
  const intensityPercent = Math.round(activeIntensity * 100);
  const zoomOptions = useMemo(() => {
    if (facing === 'front') return [];
    return hasUltrawide ? [0.5, 1, 2] : [1, 2];
  }, [facing, hasUltrawide]);

  const rightRailItems: CameraRightRailItem[] = [
    {
      id: 'flip',
      accessibilityLabel: 'Flip camera',
      disabled: isCapturing,
      onPress: handleFlipCamera,
      renderIcon: color => <CameraRotate size={18} color={color} weight="bold" />
    },
    {
      id: 'flash',
      accessibilityLabel: `Flash mode ${flash}`,
      active: facing !== 'front' && flash !== 'off',
      activeTone: flash === 'on' ? 'solid' : 'soft',
      disabled: facing === 'front' || isCapturing,
      onPress: handleCycleFlash,
      renderIcon: color =>
        facing === 'front' || flash === 'off' ? (
          <LightningSlash size={18} color={color} weight="bold" />
        ) : flash === 'auto' ? (
          <LightningA size={18} color={color} weight="bold" />
        ) : (
          <Lightning size={18} color={color} weight="fill" />
        )
    },
    {
      id: 'grid',
      accessibilityLabel:
        compositionGuide === 'off'
          ? 'Choose composition guide'
          : `Composition guide: ${getCompositionGuideSpec(compositionGuide).title}`,
      active: compositionGuide !== 'off' || compositionPickerVisible,
      activeTone: 'soft',
      disabled: isCapturing,
      onPress: () => {
        triggerControlHaptic(prefHaptic);
        setCompositionPickerVisible(prev => !prev);
      },
      onLongPress: () => {
        triggerControlHaptic(prefHaptic);
        void toggleCompositionGuideQuick();
      },
      renderIcon: color => <GridFour size={18} color={color} weight="bold" />
    },
    smart.railItem,
    {
      id: 'angle',
      accessibilityLabel: isAngleCoachEnabled
        ? 'Hide angle & horizon guide'
        : 'Show angle & horizon guide',
      active: isAngleCoachEnabled,
      activeTone: 'soft',
      onPress: () => {
        triggerControlHaptic(prefHaptic);
        void TrackingManager.studio.cameraAction(
          'angle_coach_toggle',
          isAngleCoachEnabled ? 'off' : 'on'
        );
        setIsAngleCoachEnabled(!isAngleCoachEnabled);
      },
      renderIcon: color => <Compass size={18} color={color} weight="bold" />
    }
  ];

  const bottomPadding = Math.max(insets.bottom, 14);
  const vfTop = topInset + 60;
  const vfBottom = bottomDeckHeight > 0 ? bottomDeckHeight + 4 : bottomPadding + 290;

  const handleOpenProPaywall = useCallback(() => {
    if (!activeRecipe) return;
    void TrackingManager.gate.hit(
      'locked_recipe',
      'live_film_camera',
      activeRecipe.id
    );
    onOpenPaywall(activeRecipe.id);
  }, [activeRecipe, onOpenPaywall]);

  const renderViewfinderCore = () => {
    if (!cameraPermission) {
      return (
        <View style={[styles.permissionBox, { paddingTop: vfTop, paddingBottom: vfBottom }]}>
          <OpticalApertureSpinner size={24} color="#FFFFFF" showOuterRing={false} />
          <Text style={styles.permissionSub}>{t('camera.preparingViewfinder')}</Text>
        </View>
      );
    }

    if (!cameraPermission.granted) {
      return (
        <View style={[styles.permissionBox, { paddingTop: vfTop, paddingBottom: vfBottom }]}>
          <View style={[styles.permissionIcon, { backgroundColor: tokens.accentSoft, borderColor: tokens.accentBorder }]}>
            <CameraSlash size={28} color={tokens.accent} weight="bold" />
          </View>
          <Text style={styles.permissionTitle}>{t('camera.permissionTitle')}</Text>
          <Text style={styles.permissionSub}>
            Allow camera access to preview all {PHOTO_RECIPES.length} analog film looks in real time.
          </Text>
          <View style={styles.permissionActions}>
            <Pressable
              onPress={() => {
                if (cameraPermission.canAskAgain) {
                  void requestCameraPermission();
                } else {
                  void handleOpenSettings();
                }
              }}
              style={({ pressed }) => [
                styles.permissionPrimaryBtn,
                { backgroundColor: tokens.accent },
                pressed && styles.pressed
              ]}
            >
              <Text style={[styles.permissionPrimaryText, { color: tokens.onAccent }]}>
                {cameraPermission.canAskAgain ? 'Allow Camera' : 'Open Settings'}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => void handleQuickGallery()}
              style={({ pressed }) => [
                styles.permissionSecondaryBtn,
                pressed && styles.pressed
              ]}
            >
              <Text style={styles.permissionSecondaryText}>Choose from Library</Text>
            </Pressable>
          </View>
        </View>
      );
    }

    return (
      <>
        <LiveFilmCameraView
          ref={cameraRef}
          style={StyleSheet.absoluteFill}
          recipeParams={recipeParams}
          facing={facing}
          flash={facing === 'front' ? 'off' : flash}
          zoom={zoom}
          exposureBias={sensorExposureBias}
          active={isCameraActive}
          cropToPreview
          {...smart.cameraProps}
          onCameraReady={handleCameraReady}
          onCameraError={handleCameraError}
        />

        {/* Tap-to-focus capture layer */}
        <Pressable
          accessibilityLabel="Tap viewfinder to focus"
          onPress={handleTapToFocus}
          style={StyleSheet.absoluteFill}
        />

        {/* Fullscreen optical vignette scrim */}
        <LinearGradient
          colors={['rgba(6,8,12,0.48)', 'transparent', 'transparent', 'rgba(6,8,12,0.32)']}
          locations={[0, 0.24, 0.72, 1]}
          pointerEvents="none"
          style={StyleSheet.absoluteFill}
        />

        {/* Selectable SVG Composition Guide Overlay */}
        <CompositionGuideOverlay
          guide={compositionGuide}
          variant={compositionGuideVariant}
        />

        {smart.enabled && isCameraActive ? (
          <SmartCompositionOverlay ref={smart.overlayRef} bottom={vfBottom + 8} />
        ) : null}

        <CameraAngleCoachOverlay
          enabled={isAngleCoachEnabled && isCameraActive}
          showHud={isAngleCoachEnabled}
          targetAngle="eye_level"
          cameraFacing={facing}
          physicalOrientation={physicalOrientation}
          hapticsEnabled={prefHaptic}
          top={vfTop}
          bottom={vfBottom}
          showPitchGauge
          iconRotateStyle={iconRotateStyle}
        />

        {/* Focus Reticle */}
        {focusIndicator.visible ? (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.focusReticle,
              {
                left: focusIndicator.x - 28,
                top: focusIndicator.y - 28,
                borderColor: tokens.accent,
                transform: [{ scale: focusAnim }]
              }
            ]}
          />
        ) : null}

        <Animated.View
          pointerEvents="none"
          style={[styles.shutterFlash, { opacity: shutterFlashAnim }]}
        />

        {/* PRO PREVIEW Badge */}
        {isProPreview ? (
          <View
            pointerEvents="box-none"
            style={[styles.proBadgeWrap, { top: topInset + 56 }]}
          >
            <Pressable
              accessibilityLabel="Unlock PRO to save this film look"
              accessibilityRole="button"
              onPress={handleOpenProPaywall}
              style={({ pressed }) => [styles.proBadge, pressed && styles.pressed]}
            >
              <Crown size={11} color="#FBBF24" weight="fill" />
              <Text style={styles.proBadgeText}>PRO PREVIEW</Text>
            </Pressable>
          </View>
        ) : null}

        {/* Simulator / Camera error fallback banner */}
        {cameraSimulated || cameraError ? (
          <View
            pointerEvents="box-none"
            style={[
              styles.simulatedOverlay,
              {
                top: vfTop,
                bottom: vfBottom
              }
            ]}
          >
            <View style={styles.simulatedBanner}>
              <Text style={styles.simulatedTitle}>
                {cameraError ? 'Camera Sensor Issue' : 'Simulator Viewfinder'}
              </Text>
              <Text style={styles.simulatedText}>
                {cameraError ??
                  'No live camera sensor detected. Switch recipes freely or import a photo to grade in Film Studio.'}
              </Text>
              <Pressable
                onPress={() => void handleQuickGallery()}
                style={({ pressed }) => [
                  styles.simulatedBtn,
                  pressed && styles.pressed
                ]}
              >
                <Images size={15} color="#FFFFFF" weight="bold" />
                <Text style={styles.simulatedBtnText}>Choose from Library</Text>
              </Pressable>
            </View>
          </View>
        ) : null}
      </>
    );
  };

  return (
    <Screen scroll={false} darkSurface>
      <StatusBar style="light" />
      <View style={styles.root}>
        {/* Fullscreen Live Sensor Canvas */}
        <View style={styles.previewLayer} onLayout={handleStageLayout}>
          {renderViewfinderCore()}
        </View>

        {/* Top HUD */}
        <View style={[styles.topHud, { paddingTop: topInset + 4 }]}>
          <CameraBackButton
            accessibilityLabel="Go back"
            onPress={onBack}
            iconRotateStyle={iconRotateStyle}
          />

          <View style={styles.topCenterSlot}>
            <Pressable
              accessibilityLabel={
                activeRecipe
                  ? 'Inspect recipe optical specifications'
                  : 'Original camera, no film look'
              }
              accessibilityRole="button"
              disabled={!activeRecipe}
              onPress={() => setSpecSheetVisible(true)}
              style={({ pressed }) => [
                styles.recipePill,
                pressed && Boolean(activeRecipe) && styles.pressed
              ]}
            >
              <View style={styles.recipePillTextCol}>
                <Text numberOfLines={1} style={styles.recipePillTitle}>
                  {recipeTitle}
                </Text>
                <Text numberOfLines={1} style={styles.recipePillSub}>
                  {stockLabel}
                </Text>
              </View>
              {activeRecipe ? <Info size={13} color={tokens.accent} weight="bold" /> : null}
            </Pressable>
          </View>

          <View style={styles.topRightSpacer} pointerEvents="none" />
        </View>

        {cameraPermission?.granted ? (
          <CameraRightRail
            items={rightRailItems}
            top={topInset + 4}
            iconRotateStyle={iconRotateStyle}
          />
        ) : null}

        {cameraPermission?.granted ? (
          <CompositionGuidePicker
            visible={compositionPickerVisible}
            selectedGuide={compositionGuide}
            variant={compositionGuideVariant}
            topInset={topInset}
            bottomInset={bottomPadding}
            onSelectGuide={guide => {
              void setCompositionGuide(guide);
            }}
            onCycleVariant={() => {
              void cycleCompositionGuideVariant();
            }}
            onClose={() => setCompositionPickerVisible(false)}
          />
        ) : null}

        <View style={styles.spacer} pointerEvents="none" />

        {/* Floating Bottom Control Deck */}
        <LinearGradient
          colors={['transparent', 'rgba(6,8,12,0.28)', 'rgba(6,8,12,0.48)', 'rgba(6,8,12,0.62)']}
          locations={[0, 0.32, 0.68, 1]}
          onLayout={handleBottomDeckLayout}
          style={[styles.bottomDeck, { paddingBottom: bottomPadding }]}
        >
          {/* Zoom Pills */}
          {cameraPermission?.granted && zoomOptions.length > 0 && !cameraSimulated ? (
            <View style={styles.zoomBar}>
              {zoomOptions.map(option => {
                const selected = Math.abs(zoom - option) < 0.05;
                return (
                  <Pressable
                    key={option}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => handleSelectZoom(option)}
                    style={({ pressed }) => [
                      styles.zoomPill,
                      selected && {
                        backgroundColor: tokens.accent,
                        borderColor: tokens.accent
                      },
                      pressed && styles.pressed
                    ]}
                  >
                    <Animated.View style={iconRotateStyle}>
                      <Text
                        style={[
                          styles.zoomText,
                          selected && { color: tokens.onAccent }
                        ]}
                      >
                        {option === 0.5 ? '0.5×' : `${option}×`}
                      </Text>
                    </Animated.View>
                  </Pressable>
                );
              })}
            </View>
          ) : null}

          {showIntensitySlider && activeRecipe !== null ? (
            <View style={styles.sliderWrap}>
              <FilmIntensitySlider
                darkSurface
                value={activeIntensity}
                onChange={handleIntensityChange}
                onSlidingComplete={handleIntensityChange}
              />
            </View>
          ) : null}

          <FilmStudioStrip
            darkSurface
            recipes={PHOTO_RECIPES}
            activeCategory={activeCategory}
            onSelectCategory={setActiveCategory}
            activeRecipeId={activeRecipe?.id ?? null}
            isPremium={accessState.isPremium}
            onSelectRecipe={handleSelectRecipe}
            onClearRecipe={handleClearRecipe}
          />

          {/* Shutter Row */}
          <View style={styles.shutterRow}>
            <Pressable
              accessibilityLabel="Import photo from library"
              accessibilityRole="button"
              disabled={isCapturing || isPickingGallery}
              onPress={() => void handleQuickGallery()}
              style={({ pressed }) => [
                styles.deckSideBtn,
                (isCapturing || isPickingGallery) && styles.disabled,
                pressed && styles.pressed
              ]}
            >
              <Animated.View style={[styles.deckSideInner, iconRotateStyle]}>
                {isPickingGallery ? (
                  <OpticalApertureSpinner size={18} color="#FFFFFF" showOuterRing={false} />
                ) : (
                  <Images size={21} color="#FFFFFF" weight="bold" />
                )}
                <Text style={styles.deckSideLabel}>Library</Text>
              </Animated.View>
            </Pressable>

            <Pressable
              accessibilityLabel="Take photo with live film simulation"
              accessibilityRole="button"
              disabled={isCapturing || isPickingGallery || !cameraPermission?.granted}
              onPress={() => void handleCapture()}
              style={({ pressed }) => [
                styles.shutterOuter,
                { borderColor: tokens.accent },
                !cameraPermission?.granted && styles.disabled,
                (pressed || isCapturing) && styles.shutterPressed
              ]}
            >
              <View style={styles.shutterInner}>
                {isCapturing ? (
                  <OpticalApertureSpinner size={24} color={tokens.accent} showOuterRing={false} />
                ) : (
                  <View
                    style={[
                      styles.shutterCenterDot,
                      { backgroundColor: tokens.accent }
                    ]}
                  />
                )}
              </View>
            </Pressable>

            <Pressable
              accessibilityLabel="Toggle film strength slider"
              accessibilityRole="button"
              disabled={!activeRecipe}
              onPress={handleToggleIntensity}
              style={({ pressed }) => [
                styles.deckSideBtn,
                !activeRecipe && styles.disabled,
                Boolean(activeRecipe) &&
                  (showIntensitySlider || activeIntensity < 0.995) && {
                    backgroundColor: tokens.accentSoft,
                    borderColor: tokens.accent
                  },
                pressed && Boolean(activeRecipe) && styles.pressed
              ]}
            >
              <Animated.View style={[styles.deckSideInner, iconRotateStyle]}>
                <SlidersHorizontal
                  size={20}
                  color={
                    Boolean(activeRecipe) && (showIntensitySlider || activeIntensity < 0.995)
                      ? tokens.accent
                      : '#FFFFFF'
                  }
                  weight="bold"
                />
                <Text
                  style={[
                    styles.deckSideLabel,
                    Boolean(activeRecipe) &&
                      (showIntensitySlider || activeIntensity < 0.995) && {
                        color: tokens.accent
                      }
                  ]}
                >
                  {activeRecipe ? `${intensityPercent}%` : 'Off'}
                </Text>
              </Animated.View>
            </Pressable>
          </View>
        </LinearGradient>

        {/* EXIF Optical Specs Sheet Modal */}
        <Modal
          animationType="slide"
          presentationStyle="pageSheet"
          visible={specSheetVisible && Boolean(activeRecipe)}
          onRequestClose={() => setSpecSheetVisible(false)}
        >
          {activeRecipe ? (
            <RecipeDetailScreen
              asSheet
              recipe={activeRecipe}
              showGenerateAction={false}
              onBack={() => setSpecSheetVisible(false)}
              onClose={() => setSpecSheetVisible(false)}
              onGenerate={() => undefined}
            />
          ) : null}
        </Modal>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  root: {
    backgroundColor: CAMERA_BG,
    flex: 1,
    justifyContent: 'space-between'
  },
  previewLayer: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: CAMERA_BG
  },
  topHud: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'space-between',
    paddingBottom: 6,
    paddingHorizontal: 16,
    zIndex: 20
  },
  topCenterSlot: {
    alignItems: 'center',
    flex: 1,
    paddingHorizontal: 8
  },
  topRightSpacer: {
    height: 44,
    width: 44
  },
  recipePill: {
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.62)',
    borderColor: 'rgba(255, 255, 255, 0.16)',
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'space-between',
    maxWidth: 230,
    paddingHorizontal: 12,
    paddingVertical: 6,
    width: '100%'
  },
  recipePillTextCol: {
    flex: 1,
    minWidth: 0
  },
  recipePillTitle: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '800',
    letterSpacing: -0.2
  },
  recipePillSub: {
    color: 'rgba(255, 255, 255, 0.65)',
    fontFamily: monoFont,
    fontSize: 9.5,
    fontWeight: '700'
  },
  spacer: {
    flex: 1
  },
  permissionBox: {
    alignItems: 'center',
    flex: 1,
    gap: 12,
    justifyContent: 'center',
    paddingHorizontal: 28
  },
  permissionIcon: {
    alignItems: 'center',
    borderRadius: 28,
    borderWidth: 1,
    height: 56,
    justifyContent: 'center',
    width: 56
  },
  permissionTitle: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '800',
    textAlign: 'center'
  },
  permissionSub: {
    color: 'rgba(255, 255, 255, 0.72)',
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center'
  },
  permissionActions: {
    gap: 10,
    marginTop: 6,
    width: '100%'
  },
  permissionPrimaryBtn: {
    alignItems: 'center',
    borderRadius: 999,
    justifyContent: 'center',
    minHeight: 46,
    paddingHorizontal: 18
  },
  permissionPrimaryText: {
    fontSize: 14,
    fontWeight: '800'
  },
  permissionSecondaryBtn: {
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderColor: 'rgba(255, 255, 255, 0.2)',
    borderRadius: 999,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 18
  },
  permissionSecondaryText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700'
  },
  focusReticle: {
    borderColor: '#FBBF24',
    borderRadius: 10,
    borderWidth: 1.5,
    height: 56,
    position: 'absolute',
    width: 56
  },
  shutterFlash: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#FFFFFF',
    zIndex: 18
  },
  simulatedOverlay: {
    justifyContent: 'center',
    left: 24,
    position: 'absolute',
    right: 24,
    zIndex: 15
  },
  simulatedBanner: {
    alignItems: 'center',
    alignSelf: 'center',
    backgroundColor: 'rgba(12, 16, 24, 0.84)',
    borderColor: 'rgba(255, 255, 255, 0.18)',
    borderCurve: 'continuous',
    borderRadius: radius.lg,
    borderWidth: 1,
    gap: 8,
    padding: 18,
    width: '100%'
  },
  simulatedTitle: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800'
  },
  simulatedText: {
    color: 'rgba(255, 255, 255, 0.72)',
    fontSize: 12.5,
    lineHeight: 18,
    textAlign: 'center'
  },
  simulatedBtn: {
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    borderColor: 'rgba(255, 255, 255, 0.24)',
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 6,
    marginTop: 4,
    paddingHorizontal: 14,
    paddingVertical: 8
  },
  simulatedBtnText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '700'
  },
  proBadgeWrap: {
    alignItems: 'center',
    left: 0,
    position: 'absolute',
    right: 0,
    zIndex: 15
  },
  proBadge: {
    alignItems: 'center',
    backgroundColor: 'rgba(12, 16, 24, 0.78)',
    borderColor: 'rgba(251, 191, 36, 0.42)',
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5
  },
  proBadgeText: {
    color: '#FFFFFF',
    fontFamily: monoFont,
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.4
  },
  zoomBar: {
    alignItems: 'center',
    alignSelf: 'center',
    backgroundColor: 'rgba(12, 16, 24, 0.62)',
    borderColor: 'rgba(255, 255, 255, 0.16)',
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 4,
    padding: 4
  },
  zoomPill: {
    alignItems: 'center',
    borderColor: 'transparent',
    borderRadius: 17,
    borderWidth: 1,
    height: 34,
    justifyContent: 'center',
    width: 34
  },
  zoomText: {
    color: '#FFFFFF',
    fontFamily: monoFont,
    fontSize: 10.5,
    fontVariant: ['tabular-nums'],
    fontWeight: '800'
  },
  bottomDeck: {
    gap: 10,
    paddingTop: 18,
    zIndex: 20
  },
  sliderWrap: {
    paddingHorizontal: 16
  },
  shutterRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingTop: 2
  },
  deckSideBtn: {
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderColor: 'rgba(255, 255, 255, 0.22)',
    borderCurve: 'continuous',
    borderRadius: 16,
    borderWidth: 1,
    height: 56,
    justifyContent: 'center',
    width: 56
  },
  deckSideInner: {
    alignItems: 'center',
    gap: 2,
    justifyContent: 'center'
  },
  deckSideLabel: {
    color: 'rgba(255, 255, 255, 0.86)',
    fontFamily: monoFont,
    fontSize: 9.5,
    fontWeight: '700'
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
  shutterInner: {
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
  shutterPressed: {
    opacity: 0.85,
    transform: [{ scale: 0.95 }]
  },
  pressed: {
    opacity: 0.78,
    transform: [{ scale: 0.96 }]
  },
  disabled: {
    opacity: 0.45
  }
});
