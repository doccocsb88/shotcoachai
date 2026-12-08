import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View
} from 'react-native';
import { ArrowRight, X } from 'phosphor-react-native';

import { BeforeAfterSlider } from '../../components/beforeAfter/BeforeAfterSlider';
import { PhotoResultActionDock } from '../../components/common/PhotoResultActionDock';
import { Screen } from '../../components/common/Screen';
import { DoubleBezel } from '../../components/v3/DoubleBezel';
import { getRecipeStockLabel } from '../../components/v3/recipeUiHelpers';
import { SubHeader } from '../../components/v3/SubHeader';
import { monoFont } from '../../constants/theme';
import { getPoseIdFromReposeResult } from '../../core/navigation/createFlowResult';
import { useAnalysisStore } from '../../core/store/analysisStore';
import { useV3Theme } from '../../core/store/studioThemeStore';
import {
  AnalysisResult,
  createGeneratedHistoryResult,
  getFlowType,
  getStoredGenerationUri,
  ImageQualityEvaluation,
  mergeSuggestionGeneration
} from '../../models/analysis';
import { PHOTO_AI_TOOLS, PhotoAiToolId } from '../../models/photoAiTool';
import { Pose } from '../../models/pose';
import {
  applyRecipeWithBackend,
  generateToolEditedImageWithBackend,
  isBackendApiError,
  reposeWithPoseReference
} from '../../services/api/shotCoachBackendService';
import { toGuideImageMessage, toSafeActionMessage } from '../../services/errors/appError';
import { AdsManager } from '../../services/ads/AdsManager';
import { generateEditedImage } from '../../services/openai/generateImage';
import { PHOTO_RECIPES } from '../../services/photo-recipes/photoRecipeLibrary';
import { RatingManager } from '../../services/rating/RatingManager';
import { saveImageToLibrary, shareImage } from '../../services/share/shareGuide';
import { TrackingFlowType, TrackingManager } from '../../services/tracking/TrackingManager';
import { UserAccessState, UserManager } from '../../services/user/UserManager';
import { withTimeout } from '../../utils/async';
import { RecipeDetailScreen } from '../photo-recipes/RecipeDetailScreen';
import { getPoseById } from '../pose-collection/poseCollectionCatalog';
import { RecommendedPosesStrip } from './RecommendedPosesStrip';
import { usePoseRecommendations } from './usePoseRecommendations';

const IMAGE_GENERATION_TIMEOUT_MS = 300_000;
const GENERATE_EDIT_ERROR_MESSAGE =
  "We couldn't create your AI edit right now. Please check your connection and try again.";
const SAFE_MEDIA_ERROR_MESSAGES = [
  'Photo library permission was denied.',
  'Sharing is not available on this device.'
] as const;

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
  onTryRecommendedPose?: (pose: Pose) => void;
  onReposeRecommendedPose?: (pose: Pose) => void;
  onOpenRecipeDetail?: () => void;
  openedFromHistory?: boolean;
  canReturnToAnalysis?: boolean;
  isExternalResult?: boolean;
}

export function GeneratedResultScreen({
  result,
  suggestionIndex,
  onBack,
  onBackToAnalysis,
  onRetake,
  onTryRecommendedPose,
  onReposeRecommendedPose,
  onOpenRecipeDetail,
  openedFromHistory = false,
  canReturnToAnalysis = true,
  isExternalResult = false
}: Props) {
  const { tokens, cardShadow, showToast } = useV3Theme();
  const [_accessState, setAccessState] = useState<UserAccessState>(UserManager.getState());

  useEffect(() => {
    const unsubscribe = UserManager.subscribe(setAccessState);
    void UserManager.refresh();
    return unsubscribe;
  }, []);

  const [isGenerating, setIsGenerating] = useState(false);
  const [generatedImageUri, setGeneratedImageUri] = useState<string | null>(null);
  const [generationError, setGenerationError] = useState<string | null>(null);
  const [retrySuggestionIndex, setRetrySuggestionIndex] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [recipeSheetVisible, setRecipeSheetVisible] = useState(false);
  const [tipSheetVisible, setTipSheetVisible] = useState(false);
  const [poseSheetVisible, setPoseSheetVisible] = useState(false);
  const activeGenerationKeyRef = useRef<string | null>(null);
  const generationAbortRef = useRef<AbortController | null>(null);

  const setCurrentResult = useAnalysisStore(state => state.setCurrentResult);
  const addRecentResult = useAnalysisStore(state => state.addRecentResult);
  const coachPreferences = useAnalysisStore(state => state.coachPreferences);

  const flowType = getFlowType(result);
  const reposePoseId = getPoseIdFromReposeResult(result);
  const reposePose = reposePoseId ? getPoseById(reposePoseId) : undefined;
  const isPoseReposeResult = Boolean(reposePoseId);
  const isDirectCoachResult = flowType === 'aiCoach' && result.analysisId.startsWith('direct_coach:');
  const trackingFlowType: TrackingFlowType =
    isPoseReposeResult
      ? 'ai_repose'
      : flowType === 'aiCoach'
        ? isDirectCoachResult
          ? 'ai_coach_live'
          : 'ai_coach_critique'
        : flowType === 'editingTool'
          ? 'darkroom_tool'
          : 'photo_recipe';
  const isDirectToolResult = flowType === 'editingTool' && !isPoseReposeResult;
  const isPhotoRecipeResult = flowType === 'photoRecipe';
  const {
    recommendations: recommendedPoses,
    isRefreshing: isRefreshingPoses,
    source: poseRecommendationSource
  } = usePoseRecommendations(result, {
    enabled: Boolean(onTryRecommendedPose) && flowType === 'aiCoach'
  });
  const showPoseTriggerBar =
    flowType === 'aiCoach' &&
    Boolean(onTryRecommendedPose) &&
    recommendedPoses.length > 0 &&
    !isGenerating &&
    !generationError;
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
    reposePoseId ??
    recipeId ??
    directToolId ??
    (isDirectCoachResult ? 'direct_coach' : `suggestion_${suggestionIndex}`);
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
      let qualityEvaluation: ImageQualityEvaluation | undefined;
      if (isPoseReposeResult && reposePose) {
        const reposeOutput = await withTimeout(
          reposeWithPoseReference({
            pose: reposePose,
            originalImageUri: result.originalImageUri,
            originalImageMimeType: result.originalImageMimeType,
            evaluateQuality: true,
            signal
          }),
          IMAGE_GENERATION_TIMEOUT_MS,
          'The AI edit is taking too long. Please check your connection and try again.'
        );
        uri = reposeOutput.generatedImageUri;
        qualityEvaluation = reposeOutput.qualityEvaluation;
      } else if (flowType === 'aiCoach' && result.analysisId.startsWith('direct_coach:')) {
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

      if (isPoseReposeResult) {
        await Promise.all([UserManager.trackCaptureCompleted(), UserManager.trackAiReposeUsed()]);
        if (qualityEvaluation?.retry_required) {
          showToast('Large pose shift detected — tap Retry or compare closely.');
        }
      } else if (isDirectToolResult && directToolId) {
        await Promise.all([
          UserManager.trackCaptureCompleted(),
          UserManager.trackAiToolUsed(directToolId)
        ]);
      } else if (isPhotoRecipeResult && recipeId) {
        await Promise.all([
          UserManager.trackCaptureCompleted(),
          UserManager.trackRecipeUsed(recipeId)
        ]);
      } else if (flowType === 'aiCoach' && result.analysisId.startsWith('direct_coach:')) {
        await UserManager.trackCaptureCompleted();
      }

      const updatedResult = mergeSuggestionGeneration(result, targetIdx, uri, qualityEvaluation);
      const historyResult = createGeneratedHistoryResult(
        updatedResult,
        targetIdx,
        uri,
        qualityEvaluation
      );
      if (!isExternalResult) {
        setCurrentResult(updatedResult);
      }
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
    if (!generatedImageUri || isGenerating) return;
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
      showToast('Saved high-res photo to Library ✓');
    } catch (error) {
      Alert.alert(
        'Save failed',
        toSafeActionMessage(error, 'Could not save this image.', SAFE_MEDIA_ERROR_MESSAGES)
      );
    } finally {
      setBusy(false);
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
    if (!generatedImageUri || isGenerating) return;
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
        'Share failed',
        toSafeActionMessage(error, 'Could not share this image.', SAFE_MEDIA_ERROR_MESSAGES)
      );
    } finally {
      setBusy(false);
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
    : isPoseReposeResult
      ? 'REPOSE'
      : flowType === 'aiCoach'
        ? 'COACH'
        : 'STUDIO';

  return (
    <Screen scroll={false}>
      <View style={[styles.root, { backgroundColor: tokens.bg }]}>
        <SubHeader
          title="Studio Result"
          subtitle={
            isGenerating
              ? 'RENDERING STUDIO GRADE...'
              : 'DRAG TO COMPARE BEFORE / AFTER'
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
                  <View style={styles.loadingScrim}>
                    <View
                      style={[
                        styles.loadingCard,
                        {
                          backgroundColor: tokens.card,
                          borderColor: tokens.cardBorder
                        },
                        cardShadow
                      ]}
                    >
                      <ActivityIndicator size="large" color={tokens.accent} />
                      <Text style={[styles.loadingTitle, { color: tokens.text }]}>
                        {isPoseReposeResult ? 'Reposing to reference…' : 'Synthesizing studio frame…'}
                      </Text>
                      <Text
                        style={[styles.loadingSubtitle, { color: tokens.accentText }]}
                      >
                        {isPoseReposeResult
                          ? 'IDENTITY & SCENE LOCKED'
                          : 'IDENTITY LOCKED · NON-DESTRUCTIVE'}
                      </Text>
                    </View>
                  </View>
                </View>
              )}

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
                      Studio render interrupted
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
                          Close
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
                          Retry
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
                Applied: {appliedLabel}
              </Text>
              <Text style={[styles.identityMeta, { color: tokens.muted }]}>
                Identity 100% Preserved
              </Text>
            </Pressable>
          </DoubleBezel>
        </View>

        {showPoseTriggerBar ? (
          <View style={styles.poseTriggerWrap}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Try matched poses live"
              onPress={() => {
                setPoseSheetVisible(true);
                void TrackingManager.studio.poseRecommendationView(
                  'generated_result',
                  recommendedPoses.length,
                  poseRecommendationSource
                );
              }}
              style={({ pressed }) => [
                styles.poseTriggerBtn,
                {
                  backgroundColor: tokens.card,
                  borderColor: tokens.cardBorder
                },
                cardShadow,
                pressed && styles.pressed
              ]}
            >
              <View style={styles.poseMiniStack}>
                {recommendedPoses.slice(0, 3).map((item, idx) => (
                  <Image
                    key={item.pose.id}
                    source={item.pose.browsingImage.source}
                    style={[
                      styles.poseMiniThumb,
                      {
                        borderColor: tokens.card,
                        marginLeft: idx === 0 ? 0 : -10,
                        zIndex: 3 - idx
                      }
                    ]}
                    resizeMode="cover"
                  />
                ))}
              </View>
              <View style={styles.poseTriggerTextCol}>
                <Text numberOfLines={1} style={[styles.poseTriggerTitle, { color: tokens.text }]}>
                  Try {recommendedPoses.length} Matched Poses Live
                </Text>
                <Text numberOfLines={1} style={[styles.poseTriggerSubtitle, { color: tokens.muted }]}>
                  {isRefreshingPoses
                    ? 'Refining pose matches with AI…'
                    : 'Open camera with silhouette guide'}
                </Text>
              </View>
              <ArrowRight size={16} color={tokens.accentText} weight="bold" />
            </Pressable>
          </View>
        ) : null}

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

        {/* Matched Pose Recommendations Sheet Modal */}
        <Modal
          animationType="slide"
          transparent
          visible={poseSheetVisible}
          onRequestClose={() => setPoseSheetVisible(false)}
        >
          <View style={styles.sheetOverlay}>
            <Pressable
              style={styles.sheetBackdrop}
              onPress={() => setPoseSheetVisible(false)}
            />
            <View
              style={[
                styles.poseSheetWrap,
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
                <Text numberOfLines={1} style={[styles.tipSheetTitle, { color: tokens.text }]}>
                  Matched Poses
                </Text>
                <Pressable
                  onPress={() => setPoseSheetVisible(false)}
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
              <ScrollView
                contentContainerStyle={styles.tipSheetContent}
                showsVerticalScrollIndicator={false}
              >
                <RecommendedPosesStrip
                  recommendations={recommendedPoses}
                  isRefreshing={isRefreshingPoses}
                  source={poseRecommendationSource}
                  layout="vertical"
                  reposeLocked={!UserManager.canUseAiRepose()}
                  onSelectPose={(item, rank) => {
                    setPoseSheetVisible(false);
                    void TrackingManager.studio.poseRecommendationSelect(
                      item.pose.id,
                      rank,
                      'generated_result',
                      item.source
                    );
                    onTryRecommendedPose?.(item.pose);
                  }}
                  onReposePose={
                    onReposeRecommendedPose
                      ? item => {
                          setPoseSheetVisible(false);
                          onReposeRecommendedPose(item.pose);
                        }
                      : undefined
                  }
                />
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
  loadingScrim: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    backgroundColor: 'rgba(6, 8, 12, 0.48)',
    justifyContent: 'center',
    padding: 20
  },
  loadingCard: {
    alignItems: 'center',
    borderCurve: 'continuous',
    borderRadius: 22,
    borderWidth: 1,
    gap: 8,
    maxWidth: 280,
    paddingHorizontal: 22,
    paddingVertical: 20
  },
  loadingTitle: {
    fontSize: 15,
    fontWeight: '800',
    marginTop: 4,
    textAlign: 'center'
  },
  loadingSubtitle: {
    fontFamily: monoFont,
    fontSize: 10.5,
    fontWeight: '800',
    textAlign: 'center'
  },
  errorOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    backgroundColor: 'rgba(6, 8, 12, 0.65)',
    justifyContent: 'center',
    padding: 20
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
  poseTriggerWrap: {
    paddingBottom: 8,
    paddingHorizontal: 16
  },
  poseTriggerBtn: {
    alignItems: 'center',
    borderCurve: 'continuous',
    borderRadius: 18,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 9
  },
  poseMiniStack: {
    alignItems: 'center',
    flexDirection: 'row'
  },
  poseMiniThumb: {
    borderRadius: 10,
    borderWidth: 1.5,
    height: 34,
    width: 28
  },
  poseTriggerTextCol: {
    flex: 1,
    gap: 1,
    minWidth: 0
  },
  poseTriggerTitle: {
    fontSize: 13,
    fontWeight: '800'
  },
  poseTriggerSubtitle: {
    fontSize: 11.5
  },
  poseSheetWrap: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    maxHeight: '78%',
    overflow: 'hidden',
    paddingBottom: 24
  },
  disabled: {
    opacity: 0.45
  },
  pressed: {
    opacity: 0.75
  }
});
