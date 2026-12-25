import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Image,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  ArrowCounterClockwise,
  CaretLeft,
  Check,
  Crown,
  Export,
  Images,
  Info,
  SlidersHorizontal,
  SplitHorizontal
} from 'phosphor-react-native';

import { BeforeAfterSlider } from '../../components/beforeAfter/BeforeAfterSlider';
import { OpticalApertureSpinner } from '../../components/common/OpticalApertureSpinner';
import { Screen } from '../../components/common/Screen';
import { DoubleBezel } from '../../components/v3/DoubleBezel';
import {
  getRecipeDisplayTitle,
  getRecipeDynamicRange,
  getRecipeStockLabel,
  type RecipeFilterTab
} from '../../components/v3/recipeUiHelpers';
import { useNavBarTopInset } from '../../constants/layout';
import { getAccentButtonShadow, monoFont } from '../../constants/theme';
import { createPhotoRecipeResult } from '../../core/navigation/createFlowResult';
import { useAnalysisStore } from '../../core/store/analysisStore';
import { useStudioThemeStore, useV3Theme } from '../../core/store/studioThemeStore';
import { useI18n } from '../../i18n';
import { triggerControlHaptic } from '../camera/cameraHaptics';
import {
  createGeneratedHistoryResult,
  mergeSuggestionGeneration,
  PickedPhoto
} from '../../models/analysis';
import { PhotoRecipe } from '../../models/photoRecipe';
import { AdsManager } from '../../services/ads/AdsManager';
import { toSafeActionMessage } from '../../services/errors/appError';
import { applyRecipeLocally } from '../../services/photo-recipes/localFilmRecipeService';
import { getPhotoRecipe, PHOTO_RECIPES } from '../../services/photo-recipes/photoRecipeLibrary';
import { RatingManager } from '../../services/rating/RatingManager';
import { saveImageToLibrary, shareImage } from '../../services/share/shareGuide';
import { TrackingManager } from '../../services/tracking/TrackingManager';
import { UserAccessState, UserManager } from '../../services/user/UserManager';
import { RecipeDetailScreen } from './RecipeDetailScreen';
import { FilmIntensitySlider } from './components/FilmIntensitySlider';
import { FilmStudioStrip } from './components/FilmStudioStrip';

import { deleteFileQuietly, SAFE_MEDIA_ERROR_MESSAGES } from '../../utils/mediaFileUtils';

const PREVIEW_MAX_EDGE = 1280;
const EXPORT_MAX_EDGE = 3840;
const MAX_PREVIEW_CACHE_ENTRIES = 16;
const SLOW_SPINNER_DELAY_MS = 180;
const INTENSITY_DEBOUNCE_MS = 45;

interface Props {
  initialRecipeId: string | null;
  initialIntensity?: number;
  source?: 'gallery' | 'camera' | 'preview';
  onBack: () => void;
  onRetakeCamera: (activeRecipeId: string | null) => void;
  onPickNewPhoto: (recipeId?: string) => Promise<PickedPhoto | null>;
  onOpenPaywall: (recipeId: string) => void;
}

/**
 * Interactive Local Film Lab:
 * Pick/capture 1 photo -> tap across all 40 recipes (~15-25ms GPU preview) ->
 * tune Strength (0-100%) + Hold-to-Compare / Split slider -> full-res Save & Share.
 */
export function FilmStudioScreen({
  initialRecipeId,
  initialIntensity,
  source = 'gallery',
  onBack,
  onRetakeCamera,
  onPickNewPhoto,
  onOpenPaywall
}: Props) {
  const insets = useSafeAreaInsets();
  const topInset = useNavBarTopInset();
  const { t } = useI18n();
  const { tokens, controlShadow, showToast } = useV3Theme();
  const addRecentResult = useAnalysisStore(state => state.addRecentResult);

  const clampedInitialIntensity =
    initialIntensity !== undefined && Number.isFinite(initialIntensity)
      ? Math.max(0, Math.min(1, initialIntensity))
      : undefined;

  const [sourcePhoto, setSourcePhoto] = useState<PickedPhoto | undefined>(
    () => useAnalysisStore.getState().currentPhoto
  );
  const [activeRecipeId, setActiveRecipeId] = useState<string | null>(() =>
    initialRecipeId === null
      ? null
      : (getPhotoRecipe(initialRecipeId)?.id ?? PHOTO_RECIPES[0].id)
  );
  const [activeCategory, setActiveCategory] = useState<RecipeFilterTab>('all');
  const [intensityMap, setIntensityMap] = useState<Record<string, number>>(() => {
    if (initialRecipeId === null) return {};
    const startId = getPhotoRecipe(initialRecipeId)?.id ?? PHOTO_RECIPES[0].id;
    return clampedInitialIntensity !== undefined
      ? { [startId]: clampedInitialIntensity }
      : {};
  });
  const [showIntensitySlider, setShowIntensitySlider] = useState(false);
  const [compareMode, setCompareMode] = useState<'hold' | 'split'>('hold');
  const [holdingOriginal, setHoldingOriginal] = useState(false);
  const [displayUri, setDisplayUri] = useState<string | null>(null);
  const [showSlowSpinner, setShowSlowSpinner] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [specSheetVisible, setSpecSheetVisible] = useState(false);
  const [accessState, setAccessState] = useState<UserAccessState>(() =>
    UserManager.getState()
  );

  const isMountedRef = useRef(true);
  const renderSeqRef = useRef(0);
  const slowSpinnerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const intensityDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const intensityMapRef = useRef<Record<string, number>>(
    initialRecipeId !== null && clampedInitialIntensity !== undefined
      ? { [getPhotoRecipe(initialRecipeId)?.id ?? PHOTO_RECIPES[0].id]: clampedInitialIntensity }
      : {}
  );
  const previewCacheRef = useRef<Map<string, string>>(new Map());
  const tempPreviewUrisRef = useRef<Set<string>>(new Set());
  const displayUriRef = useRef<string | null>(null);
  const lastCommittedKeyRef = useRef<string | null>(null);
  const pendingProActionRef = useRef<'save' | 'share' | null>(null);
  const prevIsPremiumRef = useRef(accessState.isPremium);

  displayUriRef.current = displayUri;

  const activeRecipe = useMemo<PhotoRecipe | null>(
    () => (activeRecipeId ? (getPhotoRecipe(activeRecipeId) ?? null) : null),
    [activeRecipeId]
  );

  const activeIntensity = activeRecipe ? (intensityMap[activeRecipe.id] ?? 1) : 0;
  const isLockedForExport = activeRecipe
    ? UserManager.isLocalFilmLockedForExport(activeRecipe.id)
    : false;

  useEffect(() => {
    const unsubscribe = UserManager.subscribe(setAccessState);
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!prevIsPremiumRef.current && accessState.isPremium) {
      if (pendingProActionRef.current) {
        pendingProActionRef.current = null;
        showToast(t('common.proActive'));
      }
    }
    prevIsPremiumRef.current = accessState.isPremium;
  }, [accessState.isPremium, showToast]);

  const clearSlowSpinner = useCallback(() => {
    if (slowSpinnerTimerRef.current) {
      clearTimeout(slowSpinnerTimerRef.current);
      slowSpinnerTimerRef.current = null;
    }
    setShowSlowSpinner(false);
  }, []);

  const cleanupTempPreviews = useCallback(() => {
    if (intensityDebounceRef.current) {
      clearTimeout(intensityDebounceRef.current);
      intensityDebounceRef.current = null;
    }
    clearSlowSpinner();
    renderSeqRef.current += 1;
    previewCacheRef.current.clear();
    tempPreviewUrisRef.current.forEach(uri => {
      deleteFileQuietly(uri);
    });
    tempPreviewUrisRef.current.clear();
  }, [clearSlowSpinner]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      cleanupTempPreviews();
    };
  }, [cleanupTempPreviews]);

  useEffect(() => {
    if (!sourcePhoto) {
      onBack();
    }
  }, [onBack, sourcePhoto]);

  const buildCacheKey = useCallback(
    (photoUri: string, recipeId: string, intensity: number) =>
      `${photoUri}|${recipeId}|${Math.round(intensity * 100)}`,
    []
  );

  const renderPreview = useCallback(
    async (recipe: PhotoRecipe, rawIntensity: number) => {
      if (!sourcePhoto) return;
      const intensity = Math.max(0, Math.min(1, rawIntensity));

      if (intensity <= 0.005) {
        renderSeqRef.current += 1;
        clearSlowSpinner();
        setDisplayUri(sourcePhoto.uri);
        return;
      }

      const key = buildCacheKey(sourcePhoto.uri, recipe.id, intensity);
      const cachedUri = previewCacheRef.current.get(key);
      if (cachedUri) {
        // Refresh LRU recency
        previewCacheRef.current.delete(key);
        previewCacheRef.current.set(key, cachedUri);
        renderSeqRef.current += 1;
        clearSlowSpinner();
        setDisplayUri(cachedUri);
        return;
      }

      const seq = ++renderSeqRef.current;
      if (slowSpinnerTimerRef.current) {
        clearTimeout(slowSpinnerTimerRef.current);
      }
      slowSpinnerTimerRef.current = setTimeout(() => {
        if (isMountedRef.current && renderSeqRef.current === seq) {
          setShowSlowSpinner(true);
        }
      }, SLOW_SPINNER_DELAY_MS);

      try {
        const rendered = await applyRecipeLocally({
          recipe,
          originalImageUri: sourcePhoto.uri,
          intensity,
          maxOutputEdge: PREVIEW_MAX_EDGE
        });

        if (!isMountedRef.current || renderSeqRef.current !== seq) {
          deleteFileQuietly(rendered.generatedImageUri);
          return;
        }

        clearSlowSpinner();
        tempPreviewUrisRef.current.add(rendered.generatedImageUri);
        previewCacheRef.current.set(key, rendered.generatedImageUri);

        if (previewCacheRef.current.size > MAX_PREVIEW_CACHE_ENTRIES) {
          const oldestKey = previewCacheRef.current.keys().next().value;
          if (oldestKey) {
            const evictedUri = previewCacheRef.current.get(oldestKey);
            previewCacheRef.current.delete(oldestKey);
            if (evictedUri && evictedUri !== rendered.generatedImageUri && evictedUri !== displayUriRef.current) {
              tempPreviewUrisRef.current.delete(evictedUri);
              deleteFileQuietly(evictedUri);
            }
          }
        }

        setDisplayUri(rendered.generatedImageUri);
      } catch (error) {
        if (!isMountedRef.current || renderSeqRef.current !== seq) {
          return;
        }
        clearSlowSpinner();
        console.warn('[ShotCoach][FilmStudio][preview-failed]', {
          recipeId: recipe.id,
          intensity,
          message: error instanceof Error ? error.message : String(error)
        });
        showToast(t('common.error'));
      }
    },
    [buildCacheKey, clearSlowSpinner, showToast, sourcePhoto]
  );

  // Trigger preview whenever photo or active recipe changes
  useEffect(() => {
    if (!sourcePhoto) return;
    if (intensityDebounceRef.current) {
      clearTimeout(intensityDebounceRef.current);
      intensityDebounceRef.current = null;
    }
    if (!activeRecipe) {
      renderSeqRef.current += 1;
      clearSlowSpinner();
      setDisplayUri(sourcePhoto.uri);
      return;
    }
    const targetIntensity = intensityMapRef.current[activeRecipe.id] ?? 1;
    void renderPreview(activeRecipe, targetIntensity);
  }, [activeRecipe, clearSlowSpinner, renderPreview, sourcePhoto]);

  const handleSelectRecipe = useCallback((recipe: PhotoRecipe) => {
    setActiveRecipeId(recipe.id);
    setHoldingOriginal(false);
    void AdsManager.showInterstitialIfAppropriate('film_studio_switch_recipe', {
      recipe_id: recipe.id
    });
  }, []);

  const handleClearRecipe = useCallback(() => {
    setActiveRecipeId(null);
    setHoldingOriginal(false);
    setShowIntensitySlider(false);
    setSpecSheetVisible(false);
    setCompareMode('hold');
  }, []);

  const handleToggleIntensity = useCallback(() => {
    if (!activeRecipe) return;
    setShowIntensitySlider(prev => !prev);
  }, [activeRecipe]);

  const handleIntensityChange = useCallback(
    (nextValue: number) => {
      if (!sourcePhoto || !activeRecipe) return;
      intensityMapRef.current = {
        ...intensityMapRef.current,
        [activeRecipe.id]: nextValue
      };
      setIntensityMap(prev => ({ ...prev, [activeRecipe.id]: nextValue }));

      if (nextValue <= 0.005) {
        if (intensityDebounceRef.current) {
          clearTimeout(intensityDebounceRef.current);
          intensityDebounceRef.current = null;
        }
        renderSeqRef.current += 1;
        clearSlowSpinner();
        setDisplayUri(sourcePhoto.uri);
        return;
      }

      const key = buildCacheKey(sourcePhoto.uri, activeRecipe.id, nextValue);
      const cached = previewCacheRef.current.get(key);
      if (cached) {
        previewCacheRef.current.delete(key);
        previewCacheRef.current.set(key, cached);
        renderSeqRef.current += 1;
        clearSlowSpinner();
        setDisplayUri(cached);
        return;
      }

      if (intensityDebounceRef.current) {
        clearTimeout(intensityDebounceRef.current);
      }
      intensityDebounceRef.current = setTimeout(() => {
        intensityDebounceRef.current = null;
        void renderPreview(activeRecipe, nextValue);
      }, INTENSITY_DEBOUNCE_MS);
    },
    [activeRecipe, buildCacheKey, clearSlowSpinner, renderPreview, sourcePhoto]
  );

  const handleIntensityComplete = useCallback(
    (finalValue: number) => {
      if (!activeRecipe) return;
      if (intensityDebounceRef.current) {
        clearTimeout(intensityDebounceRef.current);
        intensityDebounceRef.current = null;
      }
      intensityMapRef.current = {
        ...intensityMapRef.current,
        [activeRecipe.id]: finalValue
      };
      void renderPreview(activeRecipe, finalValue);
    },
    [activeRecipe, renderPreview]
  );

  const handleToggleCompareMode = useCallback(() => {
    if (!activeRecipe) return;
    triggerControlHaptic(useStudioThemeStore.getState().prefHaptic);
    setHoldingOriginal(false);
    setCompareMode(prev => (prev === 'hold' ? 'split' : 'hold'));
  }, [activeRecipe]);

  const handleSwapPhoto = useCallback(async () => {
    if (isExporting) return;
    const picked = await onPickNewPhoto(activeRecipe?.id);
    if (!picked || !isMountedRef.current) return;

    cleanupTempPreviews();
    intensityMapRef.current = {};
    lastCommittedKeyRef.current = null;
    setIntensityMap({});
    setHoldingOriginal(false);
    setDisplayUri(null);
    setSourcePhoto(picked);
  }, [activeRecipe?.id, cleanupTempPreviews, isExporting, onPickNewPhoto]);

  const handleExport = useCallback(
    async (action: 'save' | 'share') => {
      if (!sourcePhoto || isExporting) return;

      if (activeRecipe && isLockedForExport) {
        pendingProActionRef.current = action;
        void TrackingManager.gate.hit('locked_recipe', 'film_studio', activeRecipe.id);
        onOpenPaywall(activeRecipe.id);
        return;
      }

      if (activeRecipe) {
        await UserManager.ensureReady();
        if (!UserManager.canUseNonAi('film', { recipeId: activeRecipe.id })) {
          const state = UserManager.getState();
          const used =
            state.nonAiPoolMode === 'separate'
              ? state.nonAiFilmCreditsUsed
              : state.nonAiCreditsUsed;
          pendingProActionRef.current = action;
          void TrackingManager.gate.hit('non_ai_credit_limit', 'film_studio', activeRecipe.id, used);
          onOpenPaywall(activeRecipe.id);
          return;
        }
      }

      const startMs = Date.now();
      let exportedOk = false;
      let exportedUri = sourcePhoto.uri;
      const recipeAtExport = activeRecipe;
      const caption = recipeAtExport ? getRecipeDisplayTitle(recipeAtExport) : 'Original';

      try {
        setIsExporting(true);

        if (recipeAtExport && activeIntensity > 0.005) {
          const fullRes = await applyRecipeLocally({
            recipe: recipeAtExport,
            originalImageUri: sourcePhoto.uri,
            intensity: activeIntensity,
            maxOutputEdge: EXPORT_MAX_EDGE
          });
          exportedUri = fullRes.generatedImageUri;
        }

        if (action === 'save') {
          await saveImageToLibrary(exportedUri);
        } else {
          await shareImage(exportedUri);
        }

        exportedOk = true;

        if (recipeAtExport) {
          const commitKey = buildCacheKey(sourcePhoto.uri, recipeAtExport.id, activeIntensity);
          if (lastCommittedKeyRef.current !== commitKey) {
            await UserManager.consumeNonAiCredit('film', { recipeId: recipeAtExport.id });
            const baseResult = createPhotoRecipeResult(sourcePhoto, recipeAtExport);
            const merged = mergeSuggestionGeneration(baseResult, 0, exportedUri);
            const historyResult = createGeneratedHistoryResult(merged, 0, exportedUri);
            await addRecentResult(historyResult);
            lastCommittedKeyRef.current = commitKey;
          }

          void TrackingManager.studio.genSuccess(
            'photo_recipe',
            recipeAtExport.id,
            Date.now() - startMs,
            false
          );
          void TrackingManager.studio.resultAction(
            action,
            'photo_recipe',
            recipeAtExport.id,
            false
          );
        }

        if (action === 'save') {
          showToast(
            recipeAtExport
              ? 'Saved high-res photo to Library ✓'
              : 'Saved original photo to Library ✓'
          );
        }
      } catch (error) {
        Alert.alert(
          action === 'save' ? 'Save failed' : 'Share failed',
          toSafeActionMessage(
            error,
            action === 'save' ? 'Could not save this image.' : 'Could not share this image.',
            SAFE_MEDIA_ERROR_MESSAGES
          )
        );
      } finally {
        if (isMountedRef.current) {
          setIsExporting(false);
        }
      }

      if (exportedOk && recipeAtExport) {
        const trigger = action === 'save' ? 'result_save' : 'result_share';
        const showedRating = await RatingManager.tryPromptAfterDelight({
          trigger,
          photoUri: exportedUri,
          caption,
          flowType: 'photo_recipe',
          itemId: recipeAtExport.id,
          isRetry: false,
          hadGenerationError: false,
          openedFromHistory: false
        });
        if (!showedRating) {
          await AdsManager.showInterstitialIfAppropriate(trigger, {
            flow_type: 'photo_recipe',
            item_id: recipeAtExport.id
          });
        }
      }
    },
    [
      activeIntensity,
      activeRecipe,
      addRecentResult,
      buildCacheKey,
      isExporting,
      isLockedForExport,
      onOpenPaywall,
      showToast,
      sourcePhoto
    ]
  );

  if (!sourcePhoto) {
    return (
      <Screen scroll={false}>
        <View style={[styles.root, { backgroundColor: tokens.bg }]} />
      </Screen>
    );
  }

  const recipeTitle = activeRecipe ? getRecipeDisplayTitle(activeRecipe) : 'Original';
  const headerSubText = activeRecipe
    ? `${getRecipeStockLabel(activeRecipe).toUpperCase()} · ${getRecipeDynamicRange(activeRecipe)}`
    : 'NO FILM LOOK';
  const resolvedPreviewUri = displayUri ?? sourcePhoto.uri;
  const intensityActive = Boolean(activeRecipe) && (showIntensitySlider || activeIntensity < 0.995);
  const splitActive = Boolean(activeRecipe) && compareMode === 'split';

  return (
    <Screen scroll={false}>
      <View style={[styles.root, { backgroundColor: tokens.bg }]}>
        {/* Compact Header */}
        <View style={[styles.header, { paddingTop: topInset + 4 }]}>
          <Pressable
            accessibilityLabel="Go back"
            accessibilityRole="button"
            disabled={isExporting}
            hitSlop={8}
            onPress={onBack}
            style={({ pressed }) => [
              styles.headerCircleBtn,
              {
                backgroundColor: tokens.card,
                borderColor: tokens.cardBorder
              },
              controlShadow,
              isExporting && styles.disabled,
              pressed && !isExporting && styles.pressed
            ]}
          >
            <CaretLeft size={17} color={tokens.text} weight="bold" />
          </Pressable>

          <Pressable
            accessibilityLabel={
              activeRecipe
                ? 'Inspect recipe optical specifications'
                : 'Original photo, no film look'
            }
            accessibilityRole="button"
            disabled={!activeRecipe}
            onPress={() => setSpecSheetVisible(true)}
            style={({ pressed }) => [
              styles.headerTitleArea,
              pressed && Boolean(activeRecipe) && styles.pressed
            ]}
          >
            <Text numberOfLines={1} style={[styles.headerTitle, { color: tokens.text }]}>
              {recipeTitle}
            </Text>
            <View style={styles.headerSubRow}>
              <Text numberOfLines={1} style={[styles.headerSub, { color: tokens.muted }]}>
                {headerSubText}
              </Text>
              {activeRecipe ? <Info size={12} color={tokens.accentText} weight="bold" /> : null}
            </View>
          </Pressable>

          <View style={styles.headerActions}>
            <Pressable
              accessibilityLabel={
                splitActive
                  ? 'Switch to hold-to-compare mode'
                  : 'Switch to split before and after mode'
              }
              accessibilityRole="button"
              hitSlop={8}
              disabled={!activeRecipe}
              onPress={handleToggleCompareMode}
              style={({ pressed }) => [
                styles.headerToolBtn,
                splitActive
                  ? {
                      backgroundColor: tokens.accentSoft,
                      borderColor: tokens.accentBorder
                    }
                  : {
                      backgroundColor: tokens.card,
                      borderColor: tokens.cardBorder
                    },
                controlShadow,
                !activeRecipe && styles.disabled,
                pressed && Boolean(activeRecipe) && styles.pressed
              ]}
            >
              <SplitHorizontal
                size={17}
                color={splitActive ? tokens.accentText : tokens.text}
                weight="bold"
              />
            </Pressable>

            <Pressable
              accessibilityLabel="Toggle film strength slider"
              accessibilityRole="button"
              hitSlop={8}
              disabled={!activeRecipe}
              onPress={handleToggleIntensity}
              style={({ pressed }) => [
                styles.headerToolBtn,
                intensityActive
                  ? {
                      backgroundColor: tokens.accentSoft,
                      borderColor: tokens.accentBorder
                    }
                  : {
                      backgroundColor: tokens.card,
                      borderColor: tokens.cardBorder
                    },
                controlShadow,
                !activeRecipe && styles.disabled,
                pressed && Boolean(activeRecipe) && styles.pressed
              ]}
            >
              <SlidersHorizontal
                size={17}
                color={intensityActive ? tokens.accentText : tokens.text}
                weight="bold"
              />
            </Pressable>
          </View>
        </View>

        {/* Live Photo Stage */}
        <View style={styles.stageSection}>
          <DoubleBezel style={styles.stageBezel} coreStyle={styles.stageCore}>
            <View style={styles.imageClip}>
              {splitActive ? (
                <BeforeAfterSlider
                  beforeUri={sourcePhoto.uri}
                  afterUri={resolvedPreviewUri}
                  isLoadingAfter={false}
                  preserveSplitOnAfterChange
                />
              ) : (
                <Pressable
                  accessibilityLabel={
                    activeRecipe
                      ? 'Press and hold to view original photo'
                      : 'Original photo'
                  }
                  accessibilityRole="image"
                  disabled={!activeRecipe}
                  onPressIn={() => {
                    if (activeRecipe) setHoldingOriginal(true);
                  }}
                  onPressOut={() => setHoldingOriginal(false)}
                  style={StyleSheet.absoluteFill}
                >
                  <Image
                    source={{ uri: holdingOriginal ? sourcePhoto.uri : resolvedPreviewUri }}
                    style={StyleSheet.absoluteFill}
                    resizeMode="cover"
                    fadeDuration={0}
                  />
                </Pressable>
              )}

              {activeRecipe && compareMode === 'hold' && holdingOriginal ? (
                <View pointerEvents="none" style={styles.originalBadge}>
                  <Text style={styles.originalBadgeText}>{t('films.original').toUpperCase()}</Text>
                </View>
              ) : null}

              {activeRecipe && isLockedForExport ? (
                <Pressable
                  accessibilityLabel="Unlock PRO to save this film look"
                  accessibilityRole="button"
                  onPress={() => {
                    pendingProActionRef.current = null;
                    void TrackingManager.gate.hit('locked_recipe', 'film_studio', activeRecipe.id);
                    onOpenPaywall(activeRecipe.id);
                  }}
                  style={({ pressed }) => [
                    styles.proPreviewPill,
                    {
                      backgroundColor: 'rgba(12, 16, 24, 0.78)',
                      borderColor: tokens.accentBorder
                    },
                    pressed && styles.pressed
                  ]}
                >
                  <Crown size={11} color="#FBBF24" weight="fill" />
                  <Text style={styles.proPreviewText}>{t('films.proPreview')}</Text>
                </Pressable>
              ) : null}

              {showSlowSpinner ? (
                <View pointerEvents="none" style={styles.slowSpinnerBadge}>
                  <OpticalApertureSpinner size={18} color="#FFFFFF" showOuterRing={false} />
                </View>
              ) : null}
            </View>
          </DoubleBezel>
        </View>

        {/* Collapsible Strength Slider */}
        {showIntensitySlider && activeRecipe !== null ? (
          <View style={styles.sliderSection}>
            <FilmIntensitySlider
              value={activeIntensity}
              onChange={handleIntensityChange}
              onSlidingComplete={handleIntensityComplete}
            />
          </View>
        ) : null}

        {/* Category Pills + Horizontal 40-Recipe Filmstrip */}
        <FilmStudioStrip
          recipes={PHOTO_RECIPES}
          activeCategory={activeCategory}
          onSelectCategory={setActiveCategory}
          activeRecipeId={activeRecipe?.id ?? null}
          isPremium={accessState.isPremium}
          onSelectRecipe={handleSelectRecipe}
          onClearRecipe={handleClearRecipe}
        />

        {/* Compact Bottom Action Dock */}
        <View
          style={[
            styles.dock,
            { paddingBottom: Math.max(insets.bottom, 12) }
          ]}
        >
          <Pressable
            accessibilityLabel={source === 'camera' ? 'Retake photo' : 'Choose another photo'}
            accessibilityRole="button"
            disabled={isExporting}
            onPress={() => {
              if (source === 'camera') {
                onRetakeCamera(activeRecipe?.id ?? null);
              } else {
                void handleSwapPhoto();
              }
            }}
            style={({ pressed }) => [
              styles.dockSecondaryBtn,
              {
                backgroundColor: tokens.card,
                borderColor: tokens.cardBorder
              },
              controlShadow,
              isExporting && styles.disabled,
              pressed && !isExporting && styles.pressed
            ]}
          >
            {source === 'camera' ? (
              <ArrowCounterClockwise size={17} color={tokens.text} weight="bold" />
            ) : (
              <Images size={17} color={tokens.text} weight="bold" />
            )}
            <Text numberOfLines={1} style={[styles.dockSecondaryText, { color: tokens.text }]}>
              {source === 'camera' ? 'Retake' : 'New Photo'}
            </Text>
          </Pressable>

          <Pressable
            accessibilityLabel="Share photo"
            accessibilityRole="button"
            disabled={isExporting}
            onPress={() => void handleExport('share')}
            style={({ pressed }) => [
              styles.dockShareBtn,
              {
                backgroundColor: tokens.card,
                borderColor: tokens.cardBorder
              },
              controlShadow,
              isExporting && styles.disabled,
              pressed && !isExporting && styles.pressed
            ]}
          >
            <Export size={17} color={tokens.text} weight="bold" />
            <Text numberOfLines={1} style={[styles.dockSecondaryText, { color: tokens.text }]}>
              Share
            </Text>
          </Pressable>

          <Pressable
            accessibilityLabel={isLockedForExport ? 'Unlock PRO to save' : 'Save high-res photo'}
            accessibilityRole="button"
            disabled={isExporting}
            onPress={() => void handleExport('save')}
            style={({ pressed }) => [
              styles.dockPrimaryBtn,
              { backgroundColor: tokens.accent },
              getAccentButtonShadow(tokens.accent, {
                height: 6,
                opacity: 0.25,
                radius: 12,
                androidElevation: 2
              }),
              isExporting && styles.disabled,
              pressed && !isExporting && styles.pressed
            ]}
          >
            {isExporting ? (
              <OpticalApertureSpinner
                size={20}
                color={tokens.onAccent}
                tone="onAccent"
                showOuterRing={false}
              />
            ) : (
              <>
                {isLockedForExport ? (
                  <Crown size={16} color={tokens.onAccent} weight="fill" />
                ) : (
                  <Check size={17} color={tokens.onAccent} weight="bold" />
                )}
                <Text numberOfLines={1} style={[styles.dockPrimaryText, { color: tokens.onAccent }]}>
                  {isLockedForExport ? 'Unlock PRO' : 'Save'}
                </Text>
              </>
            )}
          </Pressable>
        </View>

        {/* EXIF Spec Sheet Modal */}
        <Modal
          animationType="slide"
          transparent
          visible={specSheetVisible && Boolean(activeRecipe)}
          onRequestClose={() => setSpecSheetVisible(false)}
        >
          <View style={styles.sheetOverlay}>
            <Pressable
              style={styles.sheetBackdrop}
              onPress={() => setSpecSheetVisible(false)}
            />
            <View style={[styles.sheetContentWrap, { backgroundColor: tokens.bg }]}>
              {activeRecipe ? (
                <RecipeDetailScreen
                  recipe={activeRecipe}
                  onBack={() => setSpecSheetVisible(false)}
                  onGenerate={() => undefined}
                  showGenerateAction={false}
                  asSheet
                  onClose={() => setSpecSheetVisible(false)}
                />
              ) : null}
            </View>
          </View>
        </Modal>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1
  },
  header: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 10,
    justifyContent: 'space-between',
    paddingBottom: 6,
    paddingHorizontal: 14,
    zIndex: 20
  },
  headerCircleBtn: {
    alignItems: 'center',
    borderRadius: 20,
    borderWidth: 1,
    height: 40,
    justifyContent: 'center',
    width: 40
  },
  headerTitleArea: {
    flex: 1,
    minWidth: 0
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: -0.3
  },
  headerSubRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 4,
    marginTop: 1
  },
  headerSub: {
    flexShrink: 1,
    fontFamily: monoFont,
    fontSize: 10.5,
    fontWeight: '600',
    letterSpacing: 0.25
  },
  headerActions: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 6
  },
  headerToolBtn: {
    alignItems: 'center',
    borderRadius: 19,
    borderWidth: 1,
    height: 38,
    justifyContent: 'center',
    width: 38
  },
  stageSection: {
    flex: 1,
    paddingHorizontal: 14,
    paddingVertical: 4
  },
  stageBezel: {
    flex: 1
  },
  stageCore: {
    flex: 1,
    padding: 0
  },
  imageClip: {
    backgroundColor: '#000000',
    flex: 1,
    overflow: 'hidden',
    position: 'relative'
  },
  originalBadge: {
    backgroundColor: 'rgba(12, 16, 24, 0.78)',
    borderColor: 'rgba(255, 255, 255, 0.2)',
    borderRadius: 7,
    borderWidth: 1,
    left: 12,
    paddingHorizontal: 9,
    paddingVertical: 4,
    position: 'absolute',
    top: 12,
    zIndex: 5
  },
  originalBadgeText: {
    color: '#FFFFFF',
    fontFamily: monoFont,
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.4
  },
  proPreviewPill: {
    alignItems: 'center',
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    position: 'absolute',
    right: 12,
    top: 12,
    zIndex: 5
  },
  proPreviewText: {
    color: '#FFFFFF',
    fontFamily: monoFont,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.3
  },
  slowSpinnerBadge: {
    alignItems: 'center',
    backgroundColor: 'rgba(12, 16, 24, 0.72)',
    borderRadius: 16,
    bottom: 10,
    height: 32,
    justifyContent: 'center',
    left: 10,
    position: 'absolute',
    width: 32,
    zIndex: 5
  },
  sliderSection: {
    paddingBottom: 2,
    paddingHorizontal: 16,
    paddingTop: 6
  },
  dock: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 8
  },
  dockSecondaryBtn: {
    alignItems: 'center',
    borderCurve: 'continuous',
    borderRadius: 15,
    borderWidth: 1,
    flex: 1,
    flexDirection: 'row',
    gap: 6,
    justifyContent: 'center',
    minHeight: 48,
    paddingHorizontal: 10
  },
  dockShareBtn: {
    alignItems: 'center',
    borderCurve: 'continuous',
    borderRadius: 15,
    borderWidth: 1,
    flex: 0.9,
    flexDirection: 'row',
    gap: 6,
    justifyContent: 'center',
    minHeight: 48,
    paddingHorizontal: 10
  },
  dockSecondaryText: {
    fontSize: 12.5,
    fontWeight: '800'
  },
  dockPrimaryBtn: {
    alignItems: 'center',
    borderCurve: 'continuous',
    borderRadius: 15,
    flex: 1.3,
    flexDirection: 'row',
    gap: 6,
    justifyContent: 'center',
    minHeight: 48,
    paddingHorizontal: 12
  },
  dockPrimaryText: {
    fontSize: 13,
    fontWeight: '800'
  },
  sheetOverlay: {
    flex: 1,
    justifyContent: 'flex-end'
  },
  sheetBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(10, 14, 22, 0.45)'
  },
  sheetContentWrap: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    height: '78%',
    overflow: 'hidden'
  },
  disabled: {
    opacity: 0.45
  },
  pressed: {
    opacity: 0.78,
    transform: [{ scale: 0.97 }]
  }
});
