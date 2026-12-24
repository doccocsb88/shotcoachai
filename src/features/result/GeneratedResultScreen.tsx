import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View
} from 'react-native';
import { X } from 'phosphor-react-native';

import { BeforeAfterSlider } from '../../components/beforeAfter/BeforeAfterSlider';
import { PhotoResultActionDock } from '../../components/common/PhotoResultActionDock';
import { Screen } from '../../components/common/Screen';
import { DoubleBezel } from '../../components/v3/DoubleBezel';
import { getRecipeStockLabel } from '../../components/v3/recipeUiHelpers';
import { SubHeader } from '../../components/v3/SubHeader';
import { monoFont } from '../../constants/theme';
import { useAnalysisStore } from '../../core/store/analysisStore';
import { useV3Theme } from '../../core/store/studioThemeStore';
import { useI18n } from '../../i18n';
import {
  AnalysisResult,
  createGeneratedHistoryResult,
  getFlowType,
  getStoredGenerationUri,
  mergeSuggestionGeneration
} from '../../models/analysis';
import { PHOTO_AI_TOOLS, PhotoAiToolId } from '../../models/photoAiTool';
import {
  applyRecipeWithBackend,
  generateToolEditedImageWithBackend,
  isBackendApiError
} from '../../services/api/shotCoachBackendService';
import { toGuideImageMessage, toSafeActionMessage } from '../../services/errors/appError';
import { AdsManager } from '../../services/ads/AdsManager';
import { generateEditedImage } from '../../services/openai/generateImage';
import { PHOTO_RECIPES } from '../../services/photo-recipes/photoRecipeLibrary';
import {
  applyRecipeLocally,
  shouldUseLocalFilmEngine
} from '../../services/photo-recipes/localFilmRecipeService';
import { RatingManager } from '../../services/rating/RatingManager';
import { saveImageToLibrary, shareImage } from '../../services/share/shareGuide';
import { TrackingFlowType, TrackingManager } from '../../services/tracking/TrackingManager';
import { UserManager } from '../../services/user/UserManager';
import { withTimeout } from '../../utils/async';
import {
  OpticalApertureLoadingHud,
  type OpticalApertureStepSpec
} from '../camera/OpticalApertureLoadingHud';
import { RecipeDetailScreen } from '../photo-recipes/RecipeDetailScreen';

const FILM_RECIPE_HUD_STEPS: readonly OpticalApertureStepSpec[] = [
  { id: 1, label: 'Identity Lock', activeTag: 'LOCK' },
  { id: 2, label: 'Film Color Grade', activeTag: 'FILM' },
  { id: 3, label: 'Studio Render', activeTag: 'GEN' }
];

const DIRECT_TOOL_HUD_STEPS: readonly OpticalApertureStepSpec[] = [
  { id: 1, label: 'Identity Lock', activeTag: 'LOCK' },
  { id: 2, label: 'AI Retouch Pass', activeTag: 'EDIT' },
  { id: 3, label: 'Studio Render', activeTag: 'GEN' }
];

const STUDIO_RENDER_HUD_STEPS: readonly OpticalApertureStepSpec[] = [
  { id: 1, label: 'Identity Lock', activeTag: 'LOCK' },
  { id: 2, label: 'Light & Color Pass', activeTag: 'GRADE' },
  { id: 3, label: 'Studio Render', activeTag: 'GEN' }
];

import { SAFE_MEDIA_ERROR_MESSAGES } from '../../utils/mediaFileUtils';

const IMAGE_GENERATION_TIMEOUT_MS = 95_000;
const GENERATE_EDIT_ERROR_MESSAGE =
  "We couldn't create your AI edit right now. Please check your connection and try again.";

type DirectBackendToolId = Exclude<PhotoAiToolId, 'ai_coach' | 'photo_recipe'>;

function getDirectToolId(analysisId: string): DirectBackendToolId | undefined {
  if (!analysisId.startsWith('direct:')) return undefined;
  const toolId = analysisId.split(':')[1] as PhotoAiToolId | undefined;
  if (!toolId || toolId === 'ai_coach' || toolId === 'photo_recipe') return undefined;
  return PHOTO_AI_TOOLS.some(tool => tool.id === toolId) ? toolId : undefined;
}

function getGenerationToolId(result: AnalysisResult): PhotoAiToolId {
  const flowType = getFlowType(result);
  if (flowType === 'photoRecipe') {
    return 'photo_recipe';
  }
  return getDirectToolId(result.analysisId) ?? 'ai_coach';
}

interface Props {
  result: AnalysisResult;
  suggestionIndex: number;
  onBack: () => void;
  onBackToAnalysis: () => void;
  onRetake: (referenceUri: string) => void;
  onOpenRecipeDetail?: () => void;
  openedFromHistory?: boolean;
  canReturnToAnalysis?: boolean;
}

export function GeneratedResultScreen({
  result,
  suggestionIndex,
  onBack,
  onBackToAnalysis,
  onRetake,
  onOpenRecipeDetail,
  openedFromHistory = false,
  canReturnToAnalysis = true
}: Props) {
  const { t } = useI18n();
  const { tokens, cardShadow, showToast } = useV3Theme();

  const [isGenerating, setIsGenerating] = useState(false);
  const [generatedImageUri, setGeneratedImageUri] = useState<string | null>(null);
  const [generationError, setGenerationError] = useState<string | null>(null);
  const [retrySuggestionIndex, setRetrySuggestionIndex] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [recipeSheetVisible, setRecipeSheetVisible] = useState(false);
  const [tipSheetVisible, setTipSheetVisible] = useState(false);
  const actionInFlightRef = useRef(false);
  const activeGenerationKeyRef = useRef<string | null>(null);
  const generationAbortRef = useRef<AbortController | null>(null);

  const setCurrentResult = useAnalysisStore(state => state.setCurrentResult);
  const addRecentResult = useAnalysisStore(state => state.addRecentResult);
  const coachPreferences = useAnalysisStore(state => state.coachPreferences);

  const flowType = getFlowType(result);
  const isDirectCoachResult = flowType === 'aiCoach' && result.analysisId.startsWith('direct_coach:');
  const trackingFlowType: TrackingFlowType =
    flowType === 'aiCoach'
      ? isDirectCoachResult
        ? 'ai_coach_live'
        : 'ai_coach_critique'
      : flowType === 'editingTool'
        ? 'darkroom_tool'
        : 'photo_recipe';
  const isDirectToolResult = flowType === 'editingTool';
  const isPhotoRecipeResult = flowType === 'photoRecipe';
  const directToolId = getDirectToolId(result.analysisId);
  const generationToolId = getGenerationToolId(result);

  const targetAnalysisId =
    result.sourceAnalysisId &&
    (result.sourceAnalysisId.startsWith('recipe:') ||
      result.sourceAnalysisId.startsWith('direct:'))
      ? result.sourceAnalysisId
      : result.analysisId;
  const recipeId =
    isPhotoRecipeResult && targetAnalysisId.startsWith('recipe:')
      ? targetAnalysisId.split(':')[1]
      : undefined;
  const recipe = recipeId ? PHOTO_RECIPES.find(r => r.id === recipeId) : undefined;
  const trackingItemId =
    recipeId ?? directToolId ?? (isDirectCoachResult ? 'direct_coach' : `suggestion_${suggestionIndex}`);
  const trackedResultViewKeyRef = useRef<string | null>(null);
  const retryCountRef = useRef(0);

  const startGeneration = (targetSuggestionIndex: number) => {
    generationAbortRef.current?.abort();
    const abortController = new AbortController();
    generationAbortRef.current = abortController;
    void generateSuggestion(targetSuggestionIndex, abortController.signal);
  };

  useEffect(() => {
    if (!generatedImageUri) return;
    const viewKey = `${result.analysisId}:${suggestionIndex}:${generatedImageUri}`;
    if (trackedResultViewKeyRef.current === viewKey) return;
    trackedResultViewKeyRef.current = viewKey;
    void TrackingManager.studio.resultView(
      trackingFlowType,
      trackingItemId,
      openedFromHistory
    );
  }, [generatedImageUri, openedFromHistory, result.analysisId, suggestionIndex, trackingFlowType, trackingItemId]);

  useEffect(() => {
    setGenerationError(null);
    setRetrySuggestionIndex(null);
    retryCountRef.current = 0;
    const stored = getStoredGenerationUri(result, suggestionIndex);
    if (stored) {
      activeGenerationKeyRef.current = null;
      setGeneratedImageUri(stored);
      setIsGenerating(false);
      return;
    }

    const generationKey = `${result.analysisId}:${suggestionIndex}`;
    if (activeGenerationKeyRef.current === generationKey) {
      return;
    }
    activeGenerationKeyRef.current = generationKey;
    startGeneration(suggestionIndex);

    return () => {
      generationAbortRef.current?.abort();
      generationAbortRef.current = null;
    };
  }, [result.analysisId, suggestionIndex]);

  const generateSuggestion = async (targetIdx: number, signal?: AbortSignal) => {
    const selected = result.suggestions[targetIdx];
    if (!selected) return;
    const stored = getStoredGenerationUri(result, targetIdx);
    setGenerationError(null);
    setRetrySuggestionIndex(null);
    if (stored) {
      setGeneratedImageUri(stored);
      return;
    }

    if (isGenerating) {
      return;
    }

    const flowStart = Date.now();
    const isRetry = retryCountRef.current > 0;
    try {
      setGeneratedImageUri(null);
      setIsGenerating(true);
      console.log('[ShotCoach][Timing][GeneratedResult][start]', {
        flowType,
        analysisId: result.analysisId,
        targetIdx
      });
      void TrackingManager.studio.genStart(trackingFlowType, trackingItemId, isRetry);

      let uri: string;
      let usedLocalFilmEngine = false;
      if (flowType === 'aiCoach' && result.analysisId.startsWith('direct_coach:')) {
        const coachMode = result.analysisId.split(':')[1] as never;
        const { DirectCoachService } = require('../../services/coach/DirectCoachService');
        uri = await withTimeout(
          DirectCoachService.generateCoachImage(
            result.originalImageUri,
            result.originalImageMimeType,
            coachMode,
            coachPreferences,
            signal
          ),
          IMAGE_GENERATION_TIMEOUT_MS,
          'The AI edit is taking too long. Please check your connection and try again.'
        );
      } else if (flowType === 'photoRecipe' && recipe) {
        if (shouldUseLocalFilmEngine()) {
          usedLocalFilmEngine = true;
          uri = await withTimeout(
            applyRecipeLocally({
              recipe,
              originalImageUri: result.originalImageUri,
              signal
            }).then(item => item.generatedImageUri),
            30_000,
            'Local film rendering took too long. Please try again.'
          );
        } else {
          uri = await withTimeout(
            applyRecipeWithBackend({
              recipe,
              originalImageUri: result.originalImageUri,
              originalImageMimeType: result.originalImageMimeType,
              signal
            }).then(item => item.generatedImageUri),
            IMAGE_GENERATION_TIMEOUT_MS,
            'The AI edit is taking too long. Please check your connection and try again.'
          );
        }
      } else if (isDirectToolResult && directToolId) {
        const instruction = selected.changes
          .find(change => change.startsWith('User instruction: '))
          ?.replace('User instruction: ', '');
        uri = await withTimeout(
          generateToolEditedImageWithBackend({
            toolId: directToolId,
            instruction,
            originalImageUri: result.originalImageUri,
            originalImageMimeType: result.originalImageMimeType,
            signal
          }).then(item => item.generatedImageUri),
          IMAGE_GENERATION_TIMEOUT_MS,
          'The AI edit is taking too long. Please check your connection and try again.'
        );
      } else {
        uri = await withTimeout(
          generateEditedImage(
            selected.image_prompt,
            result.originalImageUri,
            result.originalImageMimeType,
            generationToolId,
            signal
          ),
          IMAGE_GENERATION_TIMEOUT_MS,
          'The AI edit is taking too long. Please check your connection and try again.'
        );
      }

      if (signal?.aborted) {
        return;
      }

      setGeneratedImageUri(uri);
      console.log('[ShotCoach][Timing][GeneratedResult][done]', {
        flowType,
        analysisId: result.analysisId,
        targetIdx,
        totalMs: Date.now() - flowStart
      });

      if (
        !usedLocalFilmEngine &&
        ((isDirectToolResult && directToolId) ||
          (isPhotoRecipeResult && recipeId) ||
          (flowType === 'aiCoach' && result.analysisId.startsWith('direct_coach:')))
      ) {
        await UserManager.consumeAiCredit();
      }

      const updatedResult = mergeSuggestionGeneration(result, targetIdx, uri);
      const historyResult = createGeneratedHistoryResult(updatedResult, targetIdx, uri);
      setCurrentResult(updatedResult);
      await addRecentResult(historyResult);
      void TrackingManager.studio.genSuccess(
        trackingFlowType,
        trackingItemId,
        Date.now() - flowStart,
        isRetry
      );
    } catch (error) {
      console.error('[ShotCoach][Timing][GeneratedResult][error]', {
        flowType,
        analysisId: result.analysisId,
        targetIdx,
        totalMs: Date.now() - flowStart,
        message: error instanceof Error ? error.message : String(error)
      });
      if (
        signal?.aborted ||
        (isBackendApiError(error) && error.status === 0 && error.message === 'Request aborted.')
      ) {
        return;
      }

      console.warn('[ShotCoach][Result][generation-error]', {
        analysisId: result.analysisId,
        flowType,
        suggestionIndex: targetIdx,
        toolId: directToolId ?? generationToolId,
        recipeId,
        message: error instanceof Error ? error.message : String(error)
      });
      setGeneratedImageUri(null);
      setGenerationError(toGuideImageMessage(error));
      setRetrySuggestionIndex(targetIdx);
      void TrackingManager.studio.genFail(
        trackingFlowType,
        trackingItemId,
        error,
        Date.now() - flowStart,
        isRetry
      );
    } finally {
      if (signal?.aborted) {
        return;
      }
      activeGenerationKeyRef.current = null;
      setIsGenerating(false);
    }
  };

  const handleSave = async () => {
    if (!generatedImageUri || isGenerating || busy || actionInFlightRef.current) return;
    actionInFlightRef.current = true;
    let saved = false;
    try {
      setBusy(true);
      await saveImageToLibrary(generatedImageUri);
      saved = true;
      void TrackingManager.studio.resultAction(
        'save',
        trackingFlowType,
        trackingItemId,
        openedFromHistory
      );
      showToast(t('result.savedToast'));
    } catch (error) {
      Alert.alert(
        t('common.error'),
        toSafeActionMessage(error, t('errors.saveImageFailed'), SAFE_MEDIA_ERROR_MESSAGES)
      );
    } finally {
      setBusy(false);
      actionInFlightRef.current = false;
    }
    if (saved) {
      const showedRating = await RatingManager.tryPromptAfterDelight({
        trigger: 'result_save',
        photoUri: generatedImageUri,
        caption: appliedLabel,
        flowType: trackingFlowType,
        itemId: trackingItemId,
        isRetry: retryCountRef.current > 0,
        hadGenerationError: Boolean(generationError),
        openedFromHistory
      });
      if (!showedRating) {
        await AdsManager.showInterstitialIfAppropriate('result_save', {
          flow_type: trackingFlowType,
          item_id: trackingItemId
        });
      }
    }
  };

  const handleShare = async () => {
    if (!generatedImageUri || isGenerating || busy || actionInFlightRef.current) return;
    actionInFlightRef.current = true;
    let shared = false;
    try {
      setBusy(true);
      await shareImage(generatedImageUri);
      shared = true;
      void TrackingManager.studio.resultAction(
        'share',
        trackingFlowType,
        trackingItemId,
        openedFromHistory
      );
    } catch (error) {
      Alert.alert(
        t('common.error'),
        toSafeActionMessage(error, t('errors.shareImageFailed'), SAFE_MEDIA_ERROR_MESSAGES)
      );
    } finally {
      setBusy(false);
      actionInFlightRef.current = false;
    }
    if (shared) {
      const showedRating = await RatingManager.tryPromptAfterDelight({
        trigger: 'result_share',
        photoUri: generatedImageUri,
        caption: appliedLabel,
        flowType: trackingFlowType,
        itemId: trackingItemId,
        isRetry: retryCountRef.current > 0,
        hadGenerationError: Boolean(generationError),
        openedFromHistory
      });
      if (!showedRating) {
        await AdsManager.showInterstitialIfAppropriate('result_share', {
          flow_type: trackingFlowType,
          item_id: trackingItemId
        });
      }
    }
  };

  const handleRetake = () => {
    void TrackingManager.studio.resultAction(
      'retake',
      trackingFlowType,
      trackingItemId,
      openedFromHistory
    );
    const referenceUri = generatedImageUri ?? result.originalImageUri;
    onRetake(referenceUri);
  };

  const selectedSuggestion = result.suggestions[suggestionIndex];

  const tipDetailBody = useMemo(() => {
    if (!selectedSuggestion) return 'Natural light, balanced tones, identity preserved.';
    const parts = [selectedSuggestion.concept, ...(selectedSuggestion.changes ?? [])].filter(
      Boolean
    );
    return parts.length ? parts.join('\n\n') : 'Studio adjustment applied.';
  }, [selectedSuggestion]);

  const openHeaderDetail = () => {
    void TrackingManager.studio.resultAction(
      'view_specs',
      trackingFlowType,
      trackingItemId,
      openedFromHistory
    );
    if (isPhotoRecipeResult) {
      if (recipe) {
        setRecipeSheetVisible(true);
      } else {
        onOpenRecipeDetail?.();
      }
      return;
    }
    setTipSheetVisible(true);
  };

  const retryGeneration = () => {
    if (retrySuggestionIndex === null || isGenerating) return;
    retryCountRef.current += 1;
    startGeneration(retrySuggestionIndex);
  };

  const closeGenerationError = () => {
    setGenerationError(null);
    setRetrySuggestionIndex(null);
    if (!canReturnToAnalysis || openedFromHistory) {
      onBack();
      return;
    }
    onBackToAnalysis();
  };

  const handleCancelGeneration = () => {
    generationAbortRef.current?.abort();
    generationAbortRef.current = null;
    activeGenerationKeyRef.current = null;
    setIsGenerating(false);
    if (!canReturnToAnalysis || openedFromHistory) {
      onBack();
      return;
    }
    onBackToAnalysis();
  };

  const studioHudConfig = useMemo(() => {
    if (isPhotoRecipeResult) {
      return {
        steps: FILM_RECIPE_HUD_STEPS,
        analyzingHeadline: 'Preparing film stock…',
        generatingHeadline: 'Applying film recipe…',
        readyHeadline: 'Film grade ready',
        footerLabel: 'FILM ENGINE'
      };
    }
    if (isDirectToolResult) {
      return {
        steps: DIRECT_TOOL_HUD_STEPS,
        analyzingHeadline: 'Analyzing source frame…',
        generatingHeadline: 'Synthesizing studio edit…',
        readyHeadline: 'Studio edit ready',
        footerLabel: 'STUDIO AI'
      };
    }
    return {
      steps: STUDIO_RENDER_HUD_STEPS,
      analyzingHeadline: 'Preparing studio frame…',
      generatingHeadline: 'Synthesizing studio frame…',
      readyHeadline: 'Studio frame ready',
      footerLabel: 'STUDIO AI'
    };
  }, [isDirectToolResult, isPhotoRecipeResult]);

  const saveDisabled = busy || isGenerating || !generatedImageUri;
  const shareDisabled = busy || isGenerating || !generatedImageUri;
  const headerActionsDisabled = isGenerating;
  const showComparisonSlider = Boolean(generatedImageUri);

  const appliedLabel =
    recipe?.title ??
    recipe?.name ??
    selectedSuggestion?.title ??
    'Studio Grade';

  const headerPillLabel = recipe
    ? getRecipeStockLabel(recipe)
    : flowType === 'aiCoach'
      ? 'COACH'
      : 'STUDIO';

  return (
    <Screen scroll={false}>
      <View style={[styles.root, { backgroundColor: tokens.bg }]}>
        <SubHeader
          title={t('result.analysisTitle')}
          subtitle={
            isGenerating
              ? t('result.generating')
              : t('slider.a11yLabel')
          }
          onBack={onBack}
          backDisabled={headerActionsDisabled}
          rightSlot={
            <Pressable
              accessibilityRole="button"
              disabled={headerActionsDisabled}
              onPress={openHeaderDetail}
              style={({ pressed }) => [
                styles.stockPill,
                {
                  backgroundColor: tokens.accentSoft,
                  borderColor: tokens.accentBorder
                },
                headerActionsDisabled && styles.disabled,
                pressed && styles.pressed
              ]}
            >
              <Text style={[styles.stockPillText, { color: tokens.accentText }]}>
                {headerPillLabel}
              </Text>
            </Pressable>
          }
        />

        {/* Interactive Before / After Split Enclosure */}
        <View style={styles.stageSection}>
          <DoubleBezel style={styles.bezelOuter} coreStyle={styles.bezelCore}>
            <View style={styles.comparisonClip}>
              {showComparisonSlider ? (
                <BeforeAfterSlider
                  beforeUri={result.originalImageUri}
                  afterUri={generatedImageUri}
                  isLoadingAfter={false}
                />
              ) : (
                <View style={styles.loadingHost}>
                  <Image
                    source={{ uri: result.originalImageUri }}
                    style={StyleSheet.absoluteFill}
                    resizeMode="cover"
                  />
                </View>
              )}

              <OpticalApertureLoadingHud
                visible={isGenerating}
                isAnalyzing={false}
                isGeneratingImage={isGenerating}
                autoAdvanceAllSteps
                stepThresholdsMs={[1200, 2800]}
                skipCompletionFlash={Boolean(generationError)}
                accentColor={tokens.accent}
                accentSoft={tokens.accentSoft}
                accentBorder={tokens.accentBorder}
                successColor={tokens.success}
                steps={studioHudConfig.steps}
                analyzingHeadline={studioHudConfig.analyzingHeadline}
                generatingHeadline={studioHudConfig.generatingHeadline}
                readyHeadline={studioHudConfig.readyHeadline}
                footerLabel={studioHudConfig.footerLabel}
                cancelAccessibilityLabel="Cancel studio image generation"
                onCancel={handleCancelGeneration}
              />

              {generationError ? (
                <View style={styles.errorOverlay}>
                  <View
                    style={[
                      styles.errorCard,
                      {
                        backgroundColor: tokens.card,
                        borderColor: tokens.cardBorder
                      },
                      cardShadow
                    ]}
                  >
                    <Text style={[styles.errorTitle, { color: tokens.text }]}>
                      {t('result.renderInterrupted')}
                    </Text>
                    <Text
                      style={[styles.errorBody, { color: tokens.muted }]}
                      selectable
                    >
                      {generationError}
                    </Text>
                    <View style={styles.errorActions}>
                      <Pressable
                        accessibilityRole="button"
                        disabled={isGenerating}
                        onPress={closeGenerationError}
                        style={({ pressed }) => [
                          styles.closeErrBtn,
                          {
                            backgroundColor: tokens.chipBg,
                            borderColor: tokens.chipBorder
                          },
                          pressed && styles.pressed
                        ]}
                      >
                        <Text style={[styles.closeErrText, { color: tokens.text }]}>
                          {t('common.close')}
                        </Text>
                      </Pressable>

                      <Pressable
                        accessibilityRole="button"
                        disabled={isGenerating || retrySuggestionIndex === null}
                        onPress={retryGeneration}
                        style={({ pressed }) => [
                          styles.retryBtn,
                          { backgroundColor: tokens.accent },
                          pressed && styles.pressed
                        ]}
                      >
                        <Text style={[styles.retryBtnText, { color: tokens.onAccent }]}>
                          {t('common.retry')}
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                </View>
              ) : null}
            </View>

            <Pressable
              accessibilityRole="button"
              onPress={openHeaderDetail}
              style={styles.bezelFooterRow}
            >
              <Text
                numberOfLines={1}
                style={[styles.appliedText, { color: tokens.text }]}
              >
                {appliedLabel}
              </Text>
              <Text style={[styles.identityMeta, { color: tokens.muted }]}>
                {t('result.identityPreserved')}
              </Text>
            </Pressable>
          </DoubleBezel>
        </View>

        {/* 4-Button Machined Result Action Dock */}
        <PhotoResultActionDock
          busy={busy}
          retakeDisabled={headerActionsDisabled}
          saveDisabled={saveDisabled}
          shareDisabled={shareDisabled}
          secondaryLabel={canReturnToAnalysis && !openedFromHistory ? 'Angles' : undefined}
          onSecondaryPress={
            canReturnToAnalysis && !openedFromHistory ? onBackToAnalysis : undefined
          }
          onRetake={handleRetake}
          onSave={() => void handleSave()}
          onShare={() => void handleShare()}
        />

        {/* Recipe Spec Sheet Modal */}
        <Modal
          animationType="slide"
          transparent
          visible={recipeSheetVisible}
          onRequestClose={() => setRecipeSheetVisible(false)}
        >
          <View style={styles.sheetOverlay}>
            <Pressable
              style={styles.sheetBackdrop}
              onPress={() => setRecipeSheetVisible(false)}
            />
            <View style={[styles.sheetContentWrap, { backgroundColor: tokens.bg }]}>
              {recipe ? (
                <RecipeDetailScreen
                  recipe={recipe}
                  onBack={() => setRecipeSheetVisible(false)}
                  onGenerate={() => undefined}
                  showGenerateAction={false}
                  asSheet
                  onClose={() => setRecipeSheetVisible(false)}
                />
              ) : null}
            </View>
          </View>
        </Modal>

        {/* Tip / Direction Spec Sheet Modal */}
        <Modal
          animationType="slide"
          transparent
          visible={tipSheetVisible}
          onRequestClose={() => setTipSheetVisible(false)}
        >
          <View style={styles.sheetOverlay}>
            <Pressable
              style={styles.sheetBackdrop}
              onPress={() => setTipSheetVisible(false)}
            />
            <View
              style={[
                styles.tipSheetWrap,
                {
                  backgroundColor: tokens.bg,
                  borderColor: tokens.cardBorder
                }
              ]}
            >
              <View
                style={[
                  styles.tipSheetHeader,
                  { borderBottomColor: tokens.cardBorder }
                ]}
              >
                <Text
                  numberOfLines={1}
                  style={[styles.tipSheetTitle, { color: tokens.text }]}
                >
                  {selectedSuggestion?.title ?? 'Studio Notes'}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Close"
                  hitSlop={8}
                  onPress={() => setTipSheetVisible(false)}
                  style={({ pressed }) => [
                    styles.tipCloseBtn,
                    {
                      backgroundColor: tokens.card,
                      borderColor: tokens.cardBorder
                    },
                    pressed && styles.pressed
                  ]}
                >
                  <X size={16} color={tokens.text} weight="bold" />
                </Pressable>
              </View>
              <ScrollView contentContainerStyle={styles.tipSheetContent}>
                <Text style={[styles.tipSheetBody, { color: tokens.muted }]} selectable>
                  {tipDetailBody}
                </Text>
              </ScrollView>
            </View>
          </View>
        </Modal>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'space-between'
  },
  stockPill: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 5
  },
  stockPillText: {
    fontFamily: monoFont,
    fontSize: 11,
    fontWeight: '800'
  },
  stageSection: {
    flex: 1,
    minHeight: 220,
    paddingBottom: 10,
    paddingHorizontal: 16,
    paddingTop: 2
  },
  bezelOuter: {
    flex: 1
  },
  bezelCore: {
    flex: 1,
    gap: 10,
    padding: 8
  },
  comparisonClip: {
    backgroundColor: '#000000',
    borderCurve: 'continuous',
    borderRadius: 16,
    flex: 1,
    overflow: 'hidden',
    position: 'relative'
  },
  loadingHost: {
    ...StyleSheet.absoluteFillObject
  },
  errorOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    backgroundColor: 'rgba(6, 8, 12, 0.65)',
    justifyContent: 'center',
    padding: 20,
    zIndex: 30
  },
  errorCard: {
    alignItems: 'center',
    borderCurve: 'continuous',
    borderRadius: 22,
    borderWidth: 1,
    gap: 10,
    padding: 18,
    width: '100%'
  },
  errorTitle: {
    fontSize: 16,
    fontWeight: '800',
    textAlign: 'center'
  },
  errorBody: {
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center'
  },
  errorActions: {
    flexDirection: 'row',
    gap: 8,
    paddingTop: 4,
    width: '100%'
  },
  closeErrBtn: {
    alignItems: 'center',
    borderRadius: 999,
    borderWidth: 1,
    flex: 1,
    justifyContent: 'center',
    minHeight: 42
  },
  closeErrText: {
    fontSize: 13,
    fontWeight: '800'
  },
  retryBtn: {
    alignItems: 'center',
    borderRadius: 999,
    flex: 1,
    justifyContent: 'center',
    minHeight: 42
  },
  retryBtnText: {
    fontSize: 13,
    fontWeight: '800'
  },
  bezelFooterRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'space-between',
    paddingBottom: 4,
    paddingHorizontal: 6
  },
  appliedText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '700'
  },
  identityMeta: {
    fontFamily: monoFont,
    fontSize: 11,
    fontWeight: '600'
  },
  sheetOverlay: {
    backgroundColor: 'rgba(6, 8, 12, 0.56)',
    flex: 1,
    justifyContent: 'flex-end'
  },
  sheetBackdrop: {
    ...StyleSheet.absoluteFillObject
  },
  sheetContentWrap: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    height: '82%',
    overflow: 'hidden'
  },
  tipSheetWrap: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    maxHeight: '65%',
    overflow: 'hidden',
    paddingBottom: 28
  },
  tipSheetHeader: {
    alignItems: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14
  },
  tipSheetTitle: {
    flex: 1,
    fontSize: 16,
    fontWeight: '800',
    marginRight: 10
  },
  tipCloseBtn: {
    alignItems: 'center',
    borderRadius: 18,
    borderWidth: 1,
    height: 36,
    justifyContent: 'center',
    width: 36
  },
  tipSheetContent: {
    padding: 18
  },
  tipSheetBody: {
    fontSize: 14,
    lineHeight: 21
  },
  disabled: {
    opacity: 0.45
  },
  pressed: {
    opacity: 0.75
  }
});
