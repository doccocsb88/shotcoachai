import { useCameraPermissions } from 'expo-camera';
import { LinearGradient } from 'expo-linear-gradient';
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
  useWindowDimensions,
  type GestureResponderEvent,
  type LayoutChangeEvent
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  CameraRotate,
  CameraSlash,
  CaretDown,
  CaretLeft,
  CaretUp,
  Crown,
  FilmStrip,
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
import { useAnalysisStore } from '../../core/store/analysisStore';
import { useV3Theme } from '../../core/store/studioThemeStore';
import { PickedPhoto } from '../../models/analysis';
import { PhotoRecipe } from '../../models/photoRecipe';
import { normalizeRecipeForLocalEngine } from '../../services/photo-recipes/localFilmRecipeParams';
import {
  getPhotoRecipe,
  isPremiumRecipe,
  PHOTO_RECIPES
} from '../../services/photo-recipes/photoRecipeLibrary';
import { TrackingManager } from '../../services/tracking/TrackingManager';
import { UserAccessState, UserManager } from '../../services/user/UserManager';
import { triggerControlHaptic, triggerShutterHaptic } from '../camera/cameraHaptics';
import { logCameraLifecycle, logCameraLifecycleError } from '../camera/cameraLifecycleLog';
import { useCameraAppLifecycle } from '../camera/useCameraAppLifecycle';
import { useCameraScreenOrientation } from '../camera/useCameraScreenOrientation';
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

interface Props {
  initialRecipeId: string;
  onBack: () => void;
  onPhotoCaptured: (
    recipeId: string,
    intensity: number,
    source: 'camera' | 'gallery'
  ) => void;
  onPickGalleryPhoto: () => Promise<PickedPhoto | null>;
  onOpenPaywall: (recipeId: string) => void;
}

interface FocusIndicatorState {
  x: number;
  y: number;
  visible: boolean;
}

/**
 * Real-time GPU Film Simulation Camera:
 * Applies all 40 film recipes directly on the live viewfinder (Metal / GLES 3.0)
 * and captures an ungraded full-resolution photo into FilmStudioScreen.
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
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const isLandscape = windowWidth > windowHeight;
  const { tokens, prefGrid, prefHaptic } = useV3Theme();
  const setCurrentPhoto = useAnalysisStore(state => state.setCurrentPhoto);

  const [cameraPermission, requestCameraPermission, getCameraPermission] =
    useCameraPermissions();

  const [activeRecipeId, setActiveRecipeId] = useState<string>(
    () => getPhotoRecipe(initialRecipeId)?.id ?? PHOTO_RECIPES[0].id
  );
  const [activeCategory, setActiveCategory] = useState<RecipeFilterTab>('all');
  const [intensityMap, setIntensityMap] = useState<Record<string, number>>({});
  const [showIntensitySlider, setShowIntensitySlider] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(false);

  const [facing, setFacing] = useState<LiveFilmFacing>('back');
  const [flash, setFlash] = useState<LiveFilmFlashMode>('off');
  const [zoom, setZoom] = useState<number>(1);
  const [hasUltrawide, setHasUltrawide] = useState(false);
  const [showGrid, setShowGrid] = useState<boolean>(prefGrid);
  const [specSheetVisible, setSpecSheetVisible] = useState(false);
  useCameraScreenOrientation(!specSheetVisible);
  const [isCapturing, setIsCapturing] = useState(false);
  const [isPickingGallery, setIsPickingGallery] = useState(false);
  const [cameraSimulated, setCameraSimulated] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [accessState, setAccessState] = useState<UserAccessState>(() =>
    UserManager.getState()
  );
  const [focusIndicator, setFocusIndicator] = useState<FocusIndicatorState>({
    x: 0,
    y: 0,
    visible: false
  });

  const cameraRef = useRef<LiveFilmCameraViewHandle>(null);
  const stageSizeRef = useRef({ width: 0, height: 0 });
  const focusAnim = useRef(new Animated.Value(0)).current;
  const focusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isMountedRef = useRef(true);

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
    const resolved = getPhotoRecipe(initialRecipeId)?.id;
    if (resolved) {
      setActiveRecipeId(resolved);
    }
  }, [initialRecipeId]);

  useEffect(() => {
    const unsubscribe = UserManager.subscribe(setAccessState);
    void UserManager.refresh();
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (cameraPermission && !cameraPermission.granted && cameraPermission.canAskAgain) {
      void requestCameraPermission();
    }
  }, [cameraPermission, requestCameraPermission]);

  const activeRecipe = useMemo(
    () => getPhotoRecipe(activeRecipeId) ?? PHOTO_RECIPES[0],
    [activeRecipeId]
  );

  const activeIntensity = intensityMap[activeRecipe.id] ?? 1;
  const isProPreview = !accessState.isPremium && isPremiumRecipe(activeRecipe.id);

  const { isCameraRuntimeActive } = useCameraAppLifecycle({
    scope: 'live_film',
    intentType: 'recipe',
    recipeId: activeRecipe.id
  });

  const isCameraActive = Boolean(
    cameraPermission?.granted && isCameraRuntimeActive && !specSheetVisible
  );

  const recipeParams = useMemo(
    () =>
      normalizeRecipeForLocalEngine(activeRecipe, {
        intensity: activeIntensity,
        seed: 0.37
      }),
    [activeIntensity, activeRecipe]
  );

  const handleStageLayout = useCallback((event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    stageSizeRef.current = { width, height };
  }, []);

  const handleCameraReady = useCallback(
    (event: { nativeEvent: LiveFilmCameraReadyEvent }) => {
      const { available, simulated, hasUltrawide: ultrawide } = event.nativeEvent;
      logCameraLifecycle('live_film', 'camera-ready', {
        available,
        simulated: Boolean(simulated),
        hasUltrawide: Boolean(ultrawide),
        facing
      });
      setCameraSimulated(Boolean(simulated || !available));
      setHasUltrawide(Boolean(ultrawide));
      setCameraError(null);
    },
    [facing]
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

  const handleCycleFlash = useCallback(() => {
    if (facing === 'front') return;
    triggerControlHaptic(prefHaptic);
    setFlash(prev => (prev === 'off' ? 'auto' : prev === 'auto' ? 'on' : 'off'));
  }, [facing, prefHaptic]);

  const handleToggleGrid = useCallback(() => {
    triggerControlHaptic(prefHaptic);
    setShowGrid(prev => !prev);
  }, [prefHaptic]);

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
  }, []);

  const handleToggleIntensity = useCallback(() => {
    triggerControlHaptic(prefHaptic);
    setShowIntensitySlider(prev => !prev);
  }, [prefHaptic]);

  const handleIntensityChange = useCallback(
    (value: number) => {
      setIntensityMap(prev => ({
        ...prev,
        [activeRecipe.id]: value
      }));
    },
    [activeRecipe.id]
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
      const picked = await onPickGalleryPhoto();
      if (!picked || !isMountedRef.current) return;
      onPhotoCaptured(activeRecipe.id, activeIntensity, 'gallery');
    } finally {
      if (isMountedRef.current) {
        setIsPickingGallery(false);
      }
    }
  }, [
    activeIntensity,
    activeRecipe.id,
    isCapturing,
    isPickingGallery,
    onPickGalleryPhoto,
    onPhotoCaptured,
    prefHaptic
  ]);

  const handleCapture = useCallback(async () => {
    if (isCapturing || isPickingGallery || !isCameraActive) return;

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

    triggerShutterHaptic(prefHaptic);
    setIsCapturing(true);

    try {
      const captured = await cameraRef.current.capturePhoto(
        facing === 'front' ? 'off' : flash
      );
      if (!isMountedRef.current) return;

      const picked: PickedPhoto = {
        uri: captured.uri,
        width: Math.max(512, captured.width || 1080),
        height: Math.max(512, captured.height || 1440),
        mimeType: 'image/jpeg'
      };

      void TrackingManager.studio.photoAcquired('camera', {
        facing
      });
      setCurrentPhoto(picked);
      onPhotoCaptured(activeRecipe.id, activeIntensity, 'camera');
    } catch (error) {
      logCameraLifecycleError('live_film', 'capture-failed', {
        message: error instanceof Error ? error.message : String(error)
      });
      if (isMountedRef.current) {
        Alert.alert(
          'Capture failed',
          error instanceof Error ? error.message : 'Unable to capture photo.'
        );
      }
    } finally {
      if (isMountedRef.current) {
        setIsCapturing(false);
      }
    }
  }, [
    activeIntensity,
    activeRecipe.id,
    cameraSimulated,
    facing,
    flash,
    handleQuickGallery,
    isCameraActive,
    isCapturing,
    isPickingGallery,
    onPhotoCaptured,
    prefHaptic,
    setCurrentPhoto
  ]);

  const recipeTitle = getRecipeDisplayTitle(activeRecipe);
  const stockLabel = getRecipeStockLabel(activeRecipe).toUpperCase();
  const intensityPercent = Math.round(activeIntensity * 100);
  const zoomOptions = useMemo(() => {
    if (facing === 'front') return [];
    return hasUltrawide ? [0.5, 1, 2] : [1, 2];
  }, [facing, hasUltrawide]);

  const renderFlashIcon = () => {
    if (facing === 'front' || flash === 'off') {
      return <LightningSlash size={17} color="#FFFFFF" weight="bold" />;
    }
    if (flash === 'auto') {
      return <LightningA size={17} color="#FBBF24" weight="bold" />;
    }
    return <Lightning size={17} color="#FBBF24" weight="fill" />;
  };

  const handleToggleDock = useCallback(() => {
    triggerControlHaptic(prefHaptic);
    setDockCollapsed(prev => !prev);
  }, [prefHaptic]);

  const handleOpenProPaywall = useCallback(() => {
    void TrackingManager.gate.hit(
      'locked_recipe',
      'live_film_camera',
      activeRecipe.id
    );
    onOpenPaywall(activeRecipe.id);
  }, [activeRecipe.id, onOpenPaywall]);

  const renderViewfinderCore = () => {
    if (!cameraPermission) {
      return (
        <View style={styles.permissionBox}>
          <OpticalApertureSpinner size={24} color="#FFFFFF" showOuterRing={false} />
          <Text style={styles.permissionSub}>Preparing optical viewfinder…</Text>
        </View>
      );
    }

    if (!cameraPermission.granted) {
      return (
        <View style={styles.permissionBox}>
          <View style={styles.permissionIcon}>
            <CameraSlash size={28} color="#93C5FD" weight="bold" />
          </View>
          <Text style={styles.permissionTitle}>Camera Permission Required</Text>
          <Text style={styles.permissionSub}>
            Allow camera access to preview all 40 analog film looks in real time.
          </Text>
          <View style={[styles.permissionActions, isLandscape && styles.permissionActionsLandscape]}>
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
          active={isCameraActive}
          onCameraReady={handleCameraReady}
          onCameraError={handleCameraError}
        />

        {/* Tap-to-focus capture layer */}
        <Pressable
          accessibilityLabel="Tap viewfinder to focus"
          onPress={handleTapToFocus}
          style={StyleSheet.absoluteFill}
        />

        {/* 3x3 Rule-of-thirds overlay */}
        {showGrid ? (
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <View style={[styles.gridLineV, { left: '33.33%' }]} />
            <View style={[styles.gridLineV, { left: '66.66%' }]} />
            <View style={[styles.gridLineH, { top: '33.33%' }]} />
            <View style={[styles.gridLineH, { top: '66.66%' }]} />
          </View>
        ) : null}

        {/* Focus Reticle */}
        {focusIndicator.visible ? (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.focusReticle,
              {
                left: focusIndicator.x - 28,
                top: focusIndicator.y - 28,
                transform: [{ scale: focusAnim }]
              }
            ]}
          />
        ) : null}

        {/* Simulator / Camera error fallback banner */}
        {cameraSimulated || cameraError ? (
          <View
            style={[
              styles.simulatedBanner,
              isLandscape && styles.simulatedBannerLandscape
            ]}
          >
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
        ) : null}
      </>
    );
  };

  if (isLandscape) {
    const leftSafe = Math.max(insets.left, 14);
    const rightSafe = Math.max(insets.right, 14);
    const topSafe = Math.max(insets.top, 10);
    const bottomSafe = Math.max(insets.bottom, 10);
    const landscapeZoomOptions = [...zoomOptions].reverse();
    const isStrengthHighlighted = showIntensitySlider || activeIntensity < 0.995;

    return (
      <Screen scroll={false}>
        <StatusBar style="light" hidden />
        <View style={styles.root}>
          {/* 100% Full-Screen Edge-to-Edge Live Viewfinder */}
          <View style={styles.landscapeStage} onLayout={handleStageLayout}>
            {renderViewfinderCore()}
          </View>

          {/* Subtle Directional Edge Scrims */}
          <LinearGradient
            pointerEvents="none"
            colors={['rgba(6, 8, 12, 0.72)', 'rgba(6, 8, 12, 0.24)', 'rgba(6, 8, 12, 0)']}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={[styles.landscapeLeftScrim, { width: leftSafe + 78 }]}
          />
          <LinearGradient
            pointerEvents="none"
            colors={['rgba(6, 8, 12, 0)', 'rgba(6, 8, 12, 0.30)', 'rgba(6, 8, 12, 0.78)']}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={[styles.landscapeRightScrim, { width: rightSafe + 108 }]}
          />

          {/* Floating Top-Center Recipe Pill + PRO PREVIEW Badge */}
          <View
            pointerEvents="box-none"
            style={[
              styles.landscapeTopHud,
              {
                left: leftSafe + 54,
                right: rightSafe + 86,
                top: topSafe
              }
            ]}
          >
            <View style={styles.landscapeTopCluster}>
              <Pressable
                accessibilityLabel="Inspect recipe optical specifications"
                accessibilityRole="button"
                onPress={() => setSpecSheetVisible(true)}
                style={({ pressed }) => [
                  styles.landscapeRecipePill,
                  pressed && styles.pressed
                ]}
              >
                <Text numberOfLines={1} style={styles.landscapeRecipeTitle}>
                  {recipeTitle}
                </Text>
                <Text style={styles.landscapeRecipeDot}>·</Text>
                <Text numberOfLines={1} style={styles.landscapeRecipeStock}>
                  {stockLabel}
                </Text>
                <Info size={13} color="#93C5FD" weight="bold" />
              </Pressable>

              {isProPreview ? (
                <Pressable
                  accessibilityLabel="Unlock PRO to save this film look"
                  accessibilityRole="button"
                  onPress={handleOpenProPaywall}
                  style={({ pressed }) => [
                    styles.landscapeProBadge,
                    pressed && styles.pressed
                  ]}
                >
                  <Crown size={11} color="#FBBF24" weight="fill" />
                  <Text style={styles.proBadgeText}>PRO PREVIEW</Text>
                </Pressable>
              ) : null}
            </View>
          </View>

          {/* Floating Left Control Rail */}
          <View
            pointerEvents="box-none"
            style={[
              styles.landscapeLeftRail,
              {
                bottom: bottomSafe,
                left: leftSafe,
                top: topSafe
              }
            ]}
          >
            <Pressable
              accessibilityLabel="Go back"
              accessibilityRole="button"
              hitSlop={8}
              onPress={onBack}
              style={({ pressed }) => [
                styles.landscapeGlassCircleBtn,
                pressed && styles.pressed
              ]}
            >
              <CaretLeft size={18} color="#FFFFFF" weight="bold" />
            </Pressable>

            <View style={styles.landscapeLeftBottomStack}>
              <Pressable
                accessibilityLabel={`Flash mode ${flash}`}
                accessibilityRole="button"
                disabled={facing === 'front'}
                onPress={handleCycleFlash}
                style={({ pressed }) => [
                  styles.landscapeGlassCircleBtn,
                  facing === 'front' && styles.disabled,
                  pressed && facing !== 'front' && styles.pressed
                ]}
              >
                {renderFlashIcon()}
              </Pressable>

              <Pressable
                accessibilityLabel={showGrid ? 'Hide 3x3 grid' : 'Show 3x3 grid'}
                accessibilityRole="button"
                onPress={handleToggleGrid}
                style={({ pressed }) => [
                  styles.landscapeGlassCircleBtn,
                  showGrid && {
                    backgroundColor: 'rgba(59, 130, 246, 0.34)',
                    borderColor: 'rgba(147, 197, 253, 0.72)'
                  },
                  pressed && styles.pressed
                ]}
              >
                <GridFour
                  size={17}
                  color={showGrid ? '#93C5FD' : '#FFFFFF'}
                  weight="bold"
                />
              </Pressable>

              <Pressable
                accessibilityLabel="Flip camera"
                accessibilityRole="button"
                onPress={handleFlipCamera}
                style={({ pressed }) => [
                  styles.landscapeGlassCircleBtn,
                  pressed && styles.pressed
                ]}
              >
                <CameraRotate size={17} color="#FFFFFF" weight="bold" />
              </Pressable>
            </View>
          </View>

          {/* Floating Left-Edge Vertical Film Strength Rail */}
          {showIntensitySlider && cameraPermission?.granted ? (
            <View
              pointerEvents="box-none"
              style={[
                styles.landscapeStrengthSlot,
                {
                  bottom: bottomSafe + (dockCollapsed ? 44 : 102),
                  left: leftSafe + 52,
                  top: topSafe + 40
                }
              ]}
            >
              <FilmIntensitySlider
                darkSurface
                orientation="vertical"
                value={activeIntensity}
                onChange={handleIntensityChange}
                onSlidingComplete={handleIntensityChange}
              />
            </View>
          ) : null}

          {/* Floating Right-Edge Vertical Zoom Pill */}
          {landscapeZoomOptions.length > 0 && cameraPermission?.granted && !cameraSimulated ? (
            <View
              pointerEvents="box-none"
              style={[
                styles.landscapeZoomSlot,
                {
                  bottom: bottomSafe + 24,
                  right: rightSafe + 86,
                  top: topSafe + 24
                }
              ]}
            >
              <View style={styles.landscapeZoomBar}>
                {landscapeZoomOptions.map(option => {
                  const selected = Math.abs(zoom - option) < 0.05;
                  return (
                    <Pressable
                      key={option}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      onPress={() => handleSelectZoom(option)}
                      style={({ pressed }) => [
                        styles.landscapeZoomPill,
                        selected && {
                          backgroundColor: tokens.accent,
                          borderColor: tokens.accent
                        },
                        pressed && styles.pressed
                      ]}
                    >
                      <Text
                        style={[
                          styles.zoomText,
                          selected && { color: tokens.onAccent }
                        ]}
                      >
                        {option === 0.5 ? '.5×' : `${option}×`}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ) : null}

          {/* Floating Right Shutter Rail */}
          <View
            pointerEvents="box-none"
            style={[
              styles.landscapeRightRail,
              {
                bottom: bottomSafe,
                right: rightSafe,
                top: topSafe
              }
            ]}
          >
            <Pressable
              accessibilityLabel="Import photo from library"
              accessibilityRole="button"
              disabled={isCapturing || isPickingGallery}
              onPress={() => void handleQuickGallery()}
              style={({ pressed }) => [
                styles.landscapeRailActionBtn,
                (isCapturing || isPickingGallery) && styles.disabled,
                pressed && styles.pressed
              ]}
            >
              {isPickingGallery ? (
                <OpticalApertureSpinner size={16} color="#FFFFFF" showOuterRing={false} />
              ) : (
                <Images size={19} color="#FFFFFF" weight="bold" />
              )}
              <Text style={styles.deckSideLabel}>Library</Text>
            </Pressable>

            <Pressable
              accessibilityLabel="Take photo with live film simulation"
              accessibilityRole="button"
              disabled={isCapturing || isPickingGallery || !cameraPermission?.granted}
              onPress={() => void handleCapture()}
              style={({ pressed }) => [
                styles.landscapeShutterOuter,
                (!cameraPermission?.granted || isCapturing) && styles.disabled,
                pressed && styles.shutterPressed
              ]}
            >
              <View style={styles.shutterInner}>
                {isCapturing ? (
                  <OpticalApertureSpinner size={24} color="#06080C" showOuterRing={false} />
                ) : null}
              </View>
            </Pressable>

            <Pressable
              accessibilityLabel="Toggle film strength slider"
              accessibilityRole="button"
              onPress={handleToggleIntensity}
              style={({ pressed }) => [
                styles.landscapeRailActionBtn,
                isStrengthHighlighted && {
                  backgroundColor: 'rgba(59, 130, 246, 0.3)',
                  borderColor: 'rgba(147, 197, 253, 0.65)'
                },
                pressed && styles.pressed
              ]}
            >
              <SlidersHorizontal
                size={18}
                color={isStrengthHighlighted ? '#93C5FD' : '#FFFFFF'}
                weight="bold"
              />
              <Text
                style={[
                  styles.deckSideLabel,
                  isStrengthHighlighted && { color: '#93C5FD' }
                ]}
              >
                {intensityPercent}%
              </Text>
            </Pressable>
          </View>

          {/* Collapsible Floating Film Recipe Dock */}
          <View
            pointerEvents="box-none"
            style={[
              styles.landscapeDockWrap,
              {
                bottom: bottomSafe,
                left: leftSafe + 54,
                right: rightSafe + 86
              }
            ]}
          >
            {dockCollapsed ? (
              <Pressable
                accessibilityLabel="Expand film recipe dock"
                accessibilityRole="button"
                onPress={handleToggleDock}
                style={({ pressed }) => [
                  styles.landscapeCollapsedPill,
                  pressed && styles.pressed
                ]}
              >
                <FilmStrip size={14} color={tokens.accent} weight="bold" />
                <Text numberOfLines={1} style={styles.landscapeCollapsedTitle}>
                  {recipeTitle}
                </Text>
                <Text style={styles.landscapeCollapsedCount}>
                  {PHOTO_RECIPES.length}
                </Text>
                <CaretUp size={13} color="rgba(255, 255, 255, 0.76)" weight="bold" />
              </Pressable>
            ) : (
              <View style={styles.landscapeDockCard}>
                <FilmStudioStrip
                  compact
                  darkSurface
                  recipes={PHOTO_RECIPES}
                  activeCategory={activeCategory}
                  onSelectCategory={setActiveCategory}
                  activeRecipeId={activeRecipe.id}
                  isPremium={accessState.isPremium}
                  showIntensitySlider={showIntensitySlider}
                  onSelectRecipe={handleSelectRecipe}
                  onToggleIntensity={handleToggleIntensity}
                />
                <Pressable
                  accessibilityLabel="Collapse film recipe dock"
                  accessibilityRole="button"
                  hitSlop={8}
                  onPress={handleToggleDock}
                  style={({ pressed }) => [
                    styles.landscapeDockCollapseBtn,
                    pressed && styles.pressed
                  ]}
                >
                  <CaretDown size={13} color="rgba(255, 255, 255, 0.85)" weight="bold" />
                </Pressable>
              </View>
            )}
          </View>

          {/* EXIF Optical Specs Sheet Modal */}
          <Modal
            animationType="slide"
            presentationStyle="pageSheet"
            supportedOrientations={['portrait', 'landscape']}
            visible={specSheetVisible}
            onRequestClose={() => setSpecSheetVisible(false)}
          >
            <RecipeDetailScreen
              asSheet
              recipe={activeRecipe}
              showGenerateAction={false}
              onBack={() => setSpecSheetVisible(false)}
              onClose={() => setSpecSheetVisible(false)}
              onGenerate={() => undefined}
            />
          </Modal>
        </View>
      </Screen>
    );
  }

  return (
    <Screen scroll={false}>
      <StatusBar style="light" />
      <View style={styles.root}>
        {/* Top HUD */}
        <View style={[styles.topHud, { paddingTop: topInset + 4 }]}>
          <Pressable
            accessibilityLabel="Go back"
            accessibilityRole="button"
            hitSlop={8}
            onPress={onBack}
            style={({ pressed }) => [
              styles.hudCircleBtn,
              pressed && styles.pressed
            ]}
          >
            <CaretLeft size={18} color="#FFFFFF" weight="bold" />
          </Pressable>

          <Pressable
            accessibilityLabel="Inspect recipe optical specifications"
            accessibilityRole="button"
            onPress={() => setSpecSheetVisible(true)}
            style={({ pressed }) => [
              styles.recipePill,
              pressed && styles.pressed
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
            <Info size={13} color="#93C5FD" weight="bold" />
          </Pressable>

          <View style={styles.topRightRow}>
            <Pressable
              accessibilityLabel={`Flash mode ${flash}`}
              accessibilityRole="button"
              disabled={facing === 'front'}
              onPress={handleCycleFlash}
              style={({ pressed }) => [
                styles.hudCircleBtn,
                facing === 'front' && styles.disabled,
                pressed && facing !== 'front' && styles.pressed
              ]}
            >
              {renderFlashIcon()}
            </Pressable>

            <Pressable
              accessibilityLabel={showGrid ? 'Hide 3x3 grid' : 'Show 3x3 grid'}
              accessibilityRole="button"
              onPress={handleToggleGrid}
              style={({ pressed }) => [
                styles.hudCircleBtn,
                showGrid && {
                  backgroundColor: 'rgba(59, 130, 246, 0.28)',
                  borderColor: 'rgba(147, 197, 253, 0.65)'
                },
                pressed && styles.pressed
              ]}
            >
              <GridFour
                size={17}
                color={showGrid ? '#93C5FD' : '#FFFFFF'}
                weight="bold"
              />
            </Pressable>

            <Pressable
              accessibilityLabel="Flip camera"
              accessibilityRole="button"
              onPress={handleFlipCamera}
              style={({ pressed }) => [
                styles.hudCircleBtn,
                pressed && styles.pressed
              ]}
            >
              <CameraRotate size={17} color="#FFFFFF" weight="bold" />
            </Pressable>
          </View>
        </View>

        {/* Viewfinder Canvas */}
        <View style={styles.stageWrap} onLayout={handleStageLayout}>
          {renderViewfinderCore()}

          {cameraPermission?.granted ? (
            <>
              {/* PRO PREVIEW Badge */}
              {isProPreview ? (
                <Pressable
                  accessibilityLabel="Unlock PRO to save this film look"
                  accessibilityRole="button"
                  onPress={handleOpenProPaywall}
                  style={({ pressed }) => [
                    styles.proBadge,
                    pressed && styles.pressed
                  ]}
                >
                  <Crown size={11} color="#FBBF24" weight="fill" />
                  <Text style={styles.proBadgeText}>PRO PREVIEW</Text>
                </Pressable>
              ) : null}

              {/* Zoom Pills */}
              {zoomOptions.length > 0 && !cameraSimulated ? (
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
                        <Text
                          style={[
                            styles.zoomText,
                            selected && { color: tokens.onAccent }
                          ]}
                        >
                          {option === 0.5 ? '.5×' : `${option}×`}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              ) : null}
            </>
          ) : null}
        </View>

        {/* Bottom Control Deck */}
        <View
          style={[
            styles.bottomDeck,
            { paddingBottom: Math.max(insets.bottom, 12) }
          ]}
        >
          {showIntensitySlider ? (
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
            activeRecipeId={activeRecipe.id}
            isPremium={accessState.isPremium}
            showIntensitySlider={showIntensitySlider}
            onSelectRecipe={handleSelectRecipe}
            onToggleIntensity={handleToggleIntensity}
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
              {isPickingGallery ? (
                <OpticalApertureSpinner size={18} color="#FFFFFF" showOuterRing={false} />
              ) : (
                <Images size={21} color="#FFFFFF" weight="bold" />
              )}
              <Text style={styles.deckSideLabel}>Library</Text>
            </Pressable>

            <Pressable
              accessibilityLabel="Take photo with live film simulation"
              accessibilityRole="button"
              disabled={isCapturing || isPickingGallery || !cameraPermission?.granted}
              onPress={() => void handleCapture()}
              style={({ pressed }) => [
                styles.shutterOuter,
                (!cameraPermission?.granted || isCapturing) && styles.disabled,
                pressed && styles.shutterPressed
              ]}
            >
              <View style={styles.shutterInner}>
                {isCapturing ? (
                  <OpticalApertureSpinner size={24} color="#06080C" showOuterRing={false} />
                ) : null}
              </View>
            </Pressable>

            <Pressable
              accessibilityLabel="Toggle film strength slider"
              accessibilityRole="button"
              onPress={handleToggleIntensity}
              style={({ pressed }) => [
                styles.deckSideBtn,
                (showIntensitySlider || activeIntensity < 0.995) && {
                  backgroundColor: 'rgba(59, 130, 246, 0.24)',
                  borderColor: 'rgba(147, 197, 253, 0.55)'
                },
                pressed && styles.pressed
              ]}
            >
              <SlidersHorizontal
                size={20}
                color={
                  showIntensitySlider || activeIntensity < 0.995
                    ? '#93C5FD'
                    : '#FFFFFF'
                }
                weight="bold"
              />
              <Text
                style={[
                  styles.deckSideLabel,
                  (showIntensitySlider || activeIntensity < 0.995) && {
                    color: '#93C5FD'
                  }
                ]}
              >
                {intensityPercent}%
              </Text>
            </Pressable>
          </View>
        </View>

        {/* EXIF Optical Specs Sheet Modal */}
        <Modal
          animationType="slide"
          presentationStyle="pageSheet"
          visible={specSheetVisible}
          onRequestClose={() => setSpecSheetVisible(false)}
        >
          <RecipeDetailScreen
            asSheet
            recipe={activeRecipe}
            showGenerateAction={false}
            onBack={() => setSpecSheetVisible(false)}
            onClose={() => setSpecSheetVisible(false)}
            onGenerate={() => undefined}
          />
        </Modal>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  root: {
    backgroundColor: CAMERA_BG,
    flex: 1
  },
  topHud: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'space-between',
    paddingBottom: 10,
    paddingHorizontal: 14,
    zIndex: 4
  },
  hudCircleBtn: {
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    borderColor: 'rgba(255, 255, 255, 0.18)',
    borderRadius: 19,
    borderWidth: 1,
    height: 38,
    justifyContent: 'center',
    width: 38
  },
  recipePill: {
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderColor: 'rgba(255, 255, 255, 0.18)',
    borderRadius: 999,
    borderWidth: 1,
    flex: 1,
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'space-between',
    maxWidth: 210,
    paddingHorizontal: 12,
    paddingVertical: 6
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
  topRightRow: {
    flexDirection: 'row',
    gap: 6
  },
  stageWrap: {
    backgroundColor: '#000000',
    borderCurve: 'continuous',
    borderRadius: 22,
    flex: 1,
    marginHorizontal: 8,
    overflow: 'hidden',
    position: 'relative'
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
    backgroundColor: 'rgba(59, 130, 246, 0.16)',
    borderColor: 'rgba(147, 197, 253, 0.36)',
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
  gridLineV: {
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
    bottom: 0,
    position: 'absolute',
    top: 0,
    width: StyleSheet.hairlineWidth
  },
  gridLineH: {
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
    height: StyleSheet.hairlineWidth,
    left: 0,
    position: 'absolute',
    right: 0
  },
  focusReticle: {
    borderColor: '#FBBF24',
    borderRadius: 10,
    borderWidth: 1.5,
    height: 56,
    position: 'absolute',
    width: 56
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
    left: 24,
    padding: 18,
    position: 'absolute',
    right: 24,
    top: '34%'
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
  proBadge: {
    alignItems: 'center',
    backgroundColor: 'rgba(12, 16, 24, 0.78)',
    borderColor: 'rgba(251, 191, 36, 0.42)',
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    position: 'absolute',
    right: 12,
    top: 12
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
    backgroundColor: 'rgba(12, 16, 24, 0.68)',
    borderColor: 'rgba(255, 255, 255, 0.14)',
    borderRadius: 999,
    borderWidth: 1,
    bottom: 14,
    flexDirection: 'row',
    gap: 4,
    padding: 3,
    position: 'absolute'
  },
  zoomPill: {
    alignItems: 'center',
    borderColor: 'transparent',
    borderRadius: 999,
    borderWidth: 1,
    height: 28,
    justifyContent: 'center',
    minWidth: 36,
    paddingHorizontal: 8
  },
  zoomText: {
    color: '#FFFFFF',
    fontFamily: monoFont,
    fontSize: 11,
    fontWeight: '800'
  },
  bottomDeck: {
    gap: 10,
    paddingTop: 10
  },
  sliderWrap: {
    paddingHorizontal: 14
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
    borderColor: 'rgba(255, 255, 255, 0.18)',
    borderCurve: 'continuous',
    borderRadius: 16,
    borderWidth: 1,
    gap: 2,
    height: 52,
    justifyContent: 'center',
    width: 62
  },
  deckSideLabel: {
    color: 'rgba(255, 255, 255, 0.86)',
    fontFamily: monoFont,
    fontSize: 9.5,
    fontWeight: '700'
  },
  shutterOuter: {
    alignItems: 'center',
    borderColor: '#FFFFFF',
    borderRadius: 37,
    borderWidth: 3.5,
    height: 74,
    justifyContent: 'center',
    padding: 4,
    width: 74
  },
  shutterInner: {
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 30,
    height: '100%',
    justifyContent: 'center',
    width: '100%'
  },
  shutterPressed: {
    opacity: 0.86,
    transform: [{ scale: 0.94 }]
  },
  pressed: {
    opacity: 0.78,
    transform: [{ scale: 0.96 }]
  },
  disabled: {
    opacity: 0.45
  },
  // Landscape Full-Screen Optical Layout
  landscapeStage: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#000000'
  },
  landscapeLeftScrim: {
    bottom: 0,
    left: 0,
    position: 'absolute',
    top: 0,
    zIndex: 2
  },
  landscapeRightScrim: {
    bottom: 0,
    position: 'absolute',
    right: 0,
    top: 0,
    zIndex: 2
  },
  landscapeTopHud: {
    alignItems: 'center',
    position: 'absolute',
    zIndex: 5
  },
  landscapeTopCluster: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
    maxWidth: '100%'
  },
  landscapeRecipePill: {
    alignItems: 'center',
    backgroundColor: 'rgba(10, 14, 22, 0.66)',
    borderColor: 'rgba(255, 255, 255, 0.2)',
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    flexShrink: 1,
    gap: 6,
    maxWidth: 320,
    paddingHorizontal: 12,
    paddingVertical: 6
  },
  landscapeRecipeTitle: {
    color: '#FFFFFF',
    flexShrink: 1,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: -0.2
  },
  landscapeRecipeDot: {
    color: 'rgba(255, 255, 255, 0.45)',
    fontSize: 12,
    fontWeight: '700'
  },
  landscapeRecipeStock: {
    color: 'rgba(255, 255, 255, 0.7)',
    flexShrink: 1,
    fontFamily: monoFont,
    fontSize: 9.5,
    fontWeight: '700'
  },
  landscapeProBadge: {
    alignItems: 'center',
    backgroundColor: 'rgba(10, 14, 22, 0.72)',
    borderColor: 'rgba(251, 191, 36, 0.45)',
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 6
  },
  landscapeLeftRail: {
    alignItems: 'center',
    justifyContent: 'space-between',
    position: 'absolute',
    width: 42,
    zIndex: 6
  },
  landscapeLeftBottomStack: {
    alignItems: 'center',
    gap: 10
  },
  landscapeGlassCircleBtn: {
    alignItems: 'center',
    backgroundColor: 'rgba(10, 14, 22, 0.56)',
    borderColor: 'rgba(255, 255, 255, 0.2)',
    borderRadius: 20,
    borderWidth: 1,
    height: 40,
    justifyContent: 'center',
    width: 40
  },
  landscapeStrengthSlot: {
    justifyContent: 'center',
    position: 'absolute',
    zIndex: 5
  },
  landscapeZoomSlot: {
    justifyContent: 'center',
    position: 'absolute',
    zIndex: 5
  },
  landscapeZoomBar: {
    alignItems: 'center',
    backgroundColor: 'rgba(10, 14, 22, 0.66)',
    borderColor: 'rgba(255, 255, 255, 0.16)',
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'column',
    gap: 4,
    padding: 3
  },
  landscapeZoomPill: {
    alignItems: 'center',
    borderColor: 'transparent',
    borderRadius: 999,
    borderWidth: 1,
    height: 30,
    justifyContent: 'center',
    width: 34
  },
  landscapeRightRail: {
    alignItems: 'center',
    justifyContent: 'space-between',
    position: 'absolute',
    width: 74,
    zIndex: 6
  },
  landscapeRailActionBtn: {
    alignItems: 'center',
    backgroundColor: 'rgba(10, 14, 22, 0.58)',
    borderColor: 'rgba(255, 255, 255, 0.2)',
    borderCurve: 'continuous',
    borderRadius: 14,
    borderWidth: 1,
    gap: 2,
    height: 46,
    justifyContent: 'center',
    width: 58
  },
  landscapeShutterOuter: {
    alignItems: 'center',
    borderColor: '#FFFFFF',
    borderRadius: 36,
    borderWidth: 3.5,
    height: 72,
    justifyContent: 'center',
    padding: 4,
    width: 72
  },
  landscapeDockWrap: {
    alignItems: 'center',
    position: 'absolute',
    zIndex: 5
  },
  landscapeDockCard: {
    backgroundColor: 'rgba(10, 14, 22, 0.72)',
    borderColor: 'rgba(255, 255, 255, 0.16)',
    borderCurve: 'continuous',
    borderRadius: 16,
    borderWidth: 1,
    maxWidth: 480,
    paddingBottom: 6,
    paddingLeft: 8,
    paddingRight: 32,
    paddingTop: 6,
    position: 'relative',
    width: '100%'
  },
  landscapeDockCollapseBtn: {
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderColor: 'rgba(255, 255, 255, 0.16)',
    borderRadius: 12,
    borderWidth: 1,
    height: 24,
    justifyContent: 'center',
    position: 'absolute',
    right: 6,
    top: 6,
    width: 24
  },
  landscapeCollapsedPill: {
    alignItems: 'center',
    backgroundColor: 'rgba(10, 14, 22, 0.76)',
    borderColor: 'rgba(255, 255, 255, 0.2)',
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 7,
    maxWidth: 240,
    paddingHorizontal: 12,
    paddingVertical: 7
  },
  landscapeCollapsedTitle: {
    color: '#FFFFFF',
    flexShrink: 1,
    fontSize: 11.5,
    fontWeight: '800',
    letterSpacing: -0.2
  },
  landscapeCollapsedCount: {
    color: 'rgba(255, 255, 255, 0.6)',
    fontFamily: monoFont,
    fontSize: 10,
    fontWeight: '700'
  },
  permissionActionsLandscape: {
    flexDirection: 'row',
    justifyContent: 'center',
    maxWidth: 380
  },
  simulatedBannerLandscape: {
    alignSelf: 'center',
    left: '22%',
    right: '22%',
    top: '24%'
  }
});
