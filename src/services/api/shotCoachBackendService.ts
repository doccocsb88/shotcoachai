import { Asset } from 'expo-asset';
import { CoachMode } from '../../core/store/analysisStore';
import { getPoseById } from '../../features/pose-collection/poseCollectionCatalog';
import { AnalysisResult, ImageQualityEvaluation } from '../../models/analysis';
import { CoachPreferences } from '../../models/coachPreferences';
import { PhotoAiToolId } from '../../models/photoAiTool';
import { PhotoRecipe } from '../../models/photoRecipe';
import { Pose } from '../../models/pose';
import {
  buildAngleTipForPose,
  buildPoseCandidatesForApi,
  extractSceneSummaryForApi,
  PoseRecommendationEngineSource,
  RecommendedPoseItem,
  recommendPosesLocally
} from '../coach/poseRecommendationEngine';
import { AppError } from '../errors/appError';
import { fileToBase64 } from '../image/fileToBase64';
import { normalizeFileUri, persistImageFile } from '../image/persistentImage';
import { COACH_IMAGE_PRESET, ResizeImageOptions, resizeImageIfNeeded } from '../image/resizeImage';
import { saveBase64ImageToCache } from '../image/saveBase64Image';
import { withTimeout } from '../../utils/async';
import {
  ApiClient,
  CoachAnalyzeResponse,
  GeneratedImageResponse,
  PromptImageEditResponse,
  ShotCoachApiError,
  shotCoachApiClient
} from './ApiClient';
import { shouldDebugOpenAIFlow } from '../openai/debugOpenAIFlow';
import { recordShotCoachTiming } from './timingLogger';

const ANALYSIS_TIMEOUT_MS = 90_000;
const GENERATION_TIMEOUT_MS = 300_000;
const LOCAL_STEP_TIMEOUT_MS = 20_000;
const POSE_RECOMMEND_TIMEOUT_MS = 30_000;

const POSE_RECOMMEND_IMAGE_PRESET: ResizeImageOptions = {
  maxLongEdge: 768,
  maxFileSizeBytes: 500_000,
  jpegCompression: 0.72
};

const POSE_REFERENCE_IMAGE_PRESET: ResizeImageOptions = {
  maxLongEdge: 1024,
  maxFileSizeBytes: 800_000,
  jpegCompression: 0.85
};

const BENCHMARK_REFERENCE_MS = {
  baselineTotalMs: 62_816,
  baselineCoachMs: 33_812,
  baselineEditMs: 29_005,
  latestTotalMs: 36_572,
  latestCoachMs: 27_451,
  latestEditMs: 9_121
} as const;

export async function analyzePhotoWithBackend(input: {
  imageUri: string;
  mimeType: string;
  toolId?: PhotoAiToolId;
  coachMode?: CoachMode;
  coachPreferences?: CoachPreferences;
  client?: ApiClient;
  signal?: AbortSignal;
}): Promise<AnalysisResult> {
  const totalStart = Date.now();
  const client = input.client ?? shotCoachApiClient;

  const resizeStart = Date.now();
  const optimized = await withTimeout(
    resizeImageIfNeeded(input.imageUri, input.mimeType, input.toolId === 'ai_coach' ? COACH_IMAGE_PRESET : undefined),
    LOCAL_STEP_TIMEOUT_MS,
    'Image resize timeout'
  );
  const resizeMs = Date.now() - resizeStart;

  const base64Start = Date.now();
  const imageBase64 = await withTimeout(
    fileToBase64(normalizeFileUri(optimized.uri)),
    LOCAL_STEP_TIMEOUT_MS,
    'Image read timeout'
  );
  const base64Ms = Date.now() - base64Start;

  const persistStart = Date.now();
  const persistedOriginalUri = await withTimeout(
    persistImageFile(input.imageUri, 'original-photo'),
    LOCAL_STEP_TIMEOUT_MS,
    'Image persist timeout'
  );
  const persistMs = Date.now() - persistStart;

  const apiStart = Date.now();
  const response = await withTimeout(
    client.analyzePhoto({
      imageBase64,
      mimeType: optimized.mimeType,
      toolId: input.toolId ?? 'ai_coach',
      coachMode: input.coachMode ?? 'comprehensive',
      coachPreferences: input.coachPreferences,
      flowVersion: 'v2',
      originalImageUri: persistedOriginalUri,
      originalImageMimeType: input.mimeType
    }, input.signal),
    ANALYSIS_TIMEOUT_MS,
    'Backend analysis timeout'
  );
  if (!response || !Array.isArray(response.suggestions) || response.suggestions.length === 0) {
    throw new AppError('INVALID_RESPONSE', 'Invalid analysis response from backend.');
  }
  const apiMs = Date.now() - apiStart;
  const totalMs = Date.now() - totalStart;

  logStepTiming('analyze', {
    route: '/api/v1/coach/analyze',
    toolId: input.toolId ?? 'ai_coach',
    coachMode: input.coachMode ?? 'comprehensive',
    resizeMs,
    base64Ms,
    persistMs,
    apiMs,
    totalMs,
    imageBase64Length: imageBase64.length
  });

  logBackendRequestResponse('analyze', {
    route: '/api/v1/coach/analyze',
    toolId: input.toolId ?? 'ai_coach',
    mimeType: optimized.mimeType,
    imageBase64Length: imageBase64.length,
    coachMode: input.coachMode ?? 'comprehensive',
    hasCoachPreferences: Boolean(input.coachPreferences && Object.keys(input.coachPreferences).length > 0),
    timings: { resizeMs, base64Ms, persistMs, apiMs, totalMs },
    responseSummary: {
      analysisId: response.analysisId,
      suggestionCount: response.suggestions.length,
      flowType: response.flowType ?? 'aiCoach'
    }
  });

  return mapAnalyzeResponseToResult(response, persistedOriginalUri, input.mimeType);
}

export async function generateDirectCoachImageWithBackend(input: {
  imageUri: string;
  mimeType: string;
  coachMode: CoachMode;
  coachPreferences?: CoachPreferences;
  client?: ApiClient;
  signal?: AbortSignal;
}): Promise<string> {
  const totalStart = Date.now();
  const client = input.client ?? shotCoachApiClient;
  const prepared = await prepareImagePayload(input.imageUri, input.mimeType, COACH_IMAGE_PRESET);
  const apiStart = Date.now();
  try {
    const response = await withTimeout(
      client.directEdit({
        imageBase64: prepared.imageBase64,
        mimeType: prepared.mimeType,
        coachMode: input.coachMode,
        coachPreferences: input.coachPreferences
      }, input.signal),
      GENERATION_TIMEOUT_MS,
      'Direct coach generation timeout'
    );
    const apiMs = Date.now() - apiStart;

    const saveStart = Date.now();
    const savedUri = await saveGeneratedImageResponse(response, 'shotcoach-direct');
    const saveMs = Date.now() - saveStart;
    const totalMs = Date.now() - totalStart;

    logStepTiming('direct-edit', {
      route: '/api/v1/coach/direct-edit',
      toolId: 'ai_coach',
      coachMode: input.coachMode,
      resizeMs: prepared.resizeMs,
      base64Ms: prepared.base64Ms,
      apiMs,
      saveMs,
      totalMs,
      imageBase64Length: prepared.imageBase64.length,
      generatedBase64Length: response.generatedImageBase64?.length ?? 0,
      model: response.model,
      size: response.size,
      coachUsed: response.coachUsed,
      benchmarkDeltaVsLatestMs: apiMs - BENCHMARK_REFERENCE_MS.latestTotalMs,
      benchmarkDeltaVsBaselineMs: apiMs - BENCHMARK_REFERENCE_MS.baselineTotalMs
    });

    logBackendRequestResponse('direct-edit', {
      route: '/api/v1/coach/direct-edit',
      toolId: 'ai_coach',
      mimeType: prepared.mimeType,
      imageBase64Length: prepared.imageBase64.length,
      coachMode: input.coachMode,
      hasCoachPreferences: Boolean(input.coachPreferences && Object.keys(input.coachPreferences).length > 0),
      timings: {
        resizeMs: prepared.resizeMs,
        base64Ms: prepared.base64Ms,
        apiMs,
        saveMs,
        totalMs
      },
      responseSummary: summarizeImageResponse(response)
    });

    return savedUri;
  } catch (error) {
    const apiMs = Date.now() - apiStart;
    const totalMs = Date.now() - totalStart;
    logStepTiming('direct-edit-error', {
      route: '/api/v1/coach/direct-edit',
      coachMode: input.coachMode,
      resizeMs: prepared.resizeMs,
      base64Ms: prepared.base64Ms,
      apiMs,
      totalMs,
      error: summarizeError(error)
    });
    logBackendRequestError('direct-edit', {
      route: '/api/v1/coach/direct-edit',
      toolId: 'ai_coach',
      mimeType: prepared.mimeType,
      imageBase64Length: prepared.imageBase64.length,
      coachMode: input.coachMode,
      hasCoachPreferences: Boolean(input.coachPreferences && Object.keys(input.coachPreferences).length > 0),
      timings: {
        resizeMs: prepared.resizeMs,
        base64Ms: prepared.base64Ms,
        apiMs,
        totalMs
      },
      error: summarizeError(error)
    });
    throw error;
  }
}

export async function generateEditedImageWithBackend(input: {
  prompt: string;
  originalImageUri: string;
  originalImageMimeType?: string;
  toolId?: PhotoAiToolId;
  evaluateQuality?: boolean;
  selectedDirection?: unknown;
  client?: ApiClient;
  signal?: AbortSignal;
}): Promise<{ generatedImageUri: string; qualityEvaluation?: ImageQualityEvaluation }> {
  const totalStart = Date.now();
  const client = input.client ?? shotCoachApiClient;
  const prepared = await prepareImagePayload(input.originalImageUri, input.originalImageMimeType ?? 'image/jpeg');
  const hasRecipeMarker = input.prompt.includes('Selected flow: Photo Recipes.');

  const apiStart = Date.now();
  const response = await withTimeout(
    client.editImage({
      imageBase64: prepared.imageBase64,
      mimeType: prepared.mimeType,
      prompt: input.prompt,
      toolId: input.toolId ?? 'ai_coach',
      evaluateQuality: input.evaluateQuality ?? false,
      selectedDirection: input.selectedDirection as { title: string } | undefined,
      originalImageBase64: input.evaluateQuality ? prepared.imageBase64 : undefined
    }, input.signal),
    GENERATION_TIMEOUT_MS,
    'Backend image generation timeout'
  );
  const apiMs = Date.now() - apiStart;

  const saveStart = Date.now();
  const generatedImageUri = await saveGeneratedImageResponse(response, 'shotcoach-edit');
  const saveMs = Date.now() - saveStart;
  const totalMs = Date.now() - totalStart;

  logStepTiming('image-edit', {
    route: '/api/v1/images/edit',
    toolId: input.toolId ?? 'ai_coach',
    resizeMs: prepared.resizeMs,
    base64Ms: prepared.base64Ms,
    apiMs,
    saveMs,
    totalMs,
    imageBase64Length: prepared.imageBase64.length,
    generatedBase64Length: response.generatedImageBase64?.length ?? 0,
    model: response.model,
    size: response.size
  });

  logBackendRequestResponse('image-edit', {
    route: '/api/v1/images/edit',
    toolId: input.toolId ?? 'ai_coach',
    mimeType: prepared.mimeType,
    imageBase64Length: prepared.imageBase64.length,
    evaluateQuality: input.evaluateQuality ?? false,
    hasRecipeMarker,
    promptPreview: input.prompt.slice(0, 280),
    timings: {
      resizeMs: prepared.resizeMs,
      base64Ms: prepared.base64Ms,
      apiMs,
      saveMs,
      totalMs
    },
    responseSummary: summarizeImageResponse(response)
  });

  return {
    generatedImageUri,
    qualityEvaluation: response.qualityEvaluation
  };
}

export async function generateToolEditedImageWithBackend(input: {
  toolId: Exclude<PhotoAiToolId, 'ai_coach' | 'photo_recipe'>;
  instruction?: string;
  originalImageUri: string;
  originalImageMimeType?: string;
  evaluateQuality?: boolean;
  selectedDirection?: unknown;
  client?: ApiClient;
  signal?: AbortSignal;
}): Promise<{ generatedImageUri: string; qualityEvaluation?: ImageQualityEvaluation }> {
  const totalStart = Date.now();
  const client = input.client ?? shotCoachApiClient;
  const prepared = await prepareImagePayload(input.originalImageUri, input.originalImageMimeType ?? 'image/jpeg');

  const apiStart = Date.now();
  const response = await withTimeout(
    client.toolEdit({
      imageBase64: prepared.imageBase64,
      mimeType: prepared.mimeType,
      toolId: input.toolId,
      instruction: input.instruction,
      evaluateQuality: input.evaluateQuality ?? false,
      selectedDirection: input.selectedDirection as { title: string } | undefined,
      originalImageBase64: input.evaluateQuality ? prepared.imageBase64 : undefined
    }, input.signal),
    GENERATION_TIMEOUT_MS,
    'Backend tool edit timeout'
  );
  const apiMs = Date.now() - apiStart;

  const saveStart = Date.now();
  const generatedImageUri = await saveGeneratedImageResponse(response, 'shotcoach-tool');
  const saveMs = Date.now() - saveStart;
  const totalMs = Date.now() - totalStart;

  logStepTiming('tool-edit', {
    route: '/api/v1/tools/edit',
    toolId: input.toolId,
    resizeMs: prepared.resizeMs,
    base64Ms: prepared.base64Ms,
    apiMs,
    saveMs,
    totalMs,
    imageBase64Length: prepared.imageBase64.length,
    generatedBase64Length: response.generatedImageBase64?.length ?? 0,
    model: response.model,
    size: response.size
  });

  logBackendRequestResponse('image-edit', {
    route: '/api/v1/tools/edit',
    toolId: input.toolId,
    mimeType: prepared.mimeType,
    imageBase64Length: prepared.imageBase64.length,
    evaluateQuality: input.evaluateQuality ?? false,
    instructionPreview: input.instruction?.slice(0, 280),
    timings: {
      resizeMs: prepared.resizeMs,
      base64Ms: prepared.base64Ms,
      apiMs,
      saveMs,
      totalMs
    },
    responseSummary: summarizeImageResponse(response)
  });

  return {
    generatedImageUri,
    qualityEvaluation: response.qualityEvaluation
  };
}

export async function applyRecipeWithBackend(input: {
  recipe: PhotoRecipe;
  originalImageUri: string;
  originalImageMimeType?: string;
  evaluateQuality?: boolean;
  selectedDirection?: unknown;
  client?: ApiClient;
  signal?: AbortSignal;
}): Promise<{ generatedImageUri: string; qualityEvaluation?: ImageQualityEvaluation }> {
  const totalStart = Date.now();
  const client = input.client ?? shotCoachApiClient;
  const prepared = await prepareImagePayload(input.originalImageUri, input.originalImageMimeType ?? 'image/jpeg');

  const apiStart = Date.now();
  const response = await withTimeout(
    client.recipeApply({
      imageBase64: prepared.imageBase64,
      mimeType: prepared.mimeType,
      recipe: input.recipe,
      evaluateQuality: input.evaluateQuality ?? false,
      selectedDirection: input.selectedDirection as { title: string } | undefined,
      originalImageBase64: input.evaluateQuality ? prepared.imageBase64 : undefined
    }, input.signal),
    GENERATION_TIMEOUT_MS,
    'Backend recipe apply timeout'
  );
  const apiMs = Date.now() - apiStart;

  const saveStart = Date.now();
  const generatedImageUri = await saveGeneratedImageResponse(response, 'shotcoach-recipe');
  const saveMs = Date.now() - saveStart;
  const totalMs = Date.now() - totalStart;

  logStepTiming('recipe-apply', {
    route: '/api/v1/recipes/apply',
    toolId: 'photo_recipe',
    recipeId: input.recipe.id,
    resizeMs: prepared.resizeMs,
    base64Ms: prepared.base64Ms,
    apiMs,
    saveMs,
    totalMs,
    imageBase64Length: prepared.imageBase64.length,
    generatedBase64Length: response.generatedImageBase64?.length ?? 0,
    model: response.model,
    size: response.size
  });

  logBackendRequestResponse('image-edit', {
    route: '/api/v1/recipes/apply',
    toolId: 'photo_recipe',
    mimeType: prepared.mimeType,
    imageBase64Length: prepared.imageBase64.length,
    evaluateQuality: input.evaluateQuality ?? false,
    recipeId: input.recipe.id,
    recipeName: input.recipe.name ?? input.recipe.title,
    timings: {
      resizeMs: prepared.resizeMs,
      base64Ms: prepared.base64Ms,
      apiMs,
      saveMs,
      totalMs
    },
    responseSummary: summarizeImageResponse(response)
  });

  return {
    generatedImageUri,
    qualityEvaluation: response.qualityEvaluation
  };
}

export async function recommendPosesWithBackend(input: {
  result: AnalysisResult;
  limit?: number;
  coachMode?: CoachMode;
  client?: ApiClient;
  signal?: AbortSignal;
}): Promise<{ items: RecommendedPoseItem[]; source: PoseRecommendationEngineSource }> {
  const limit = input.limit ?? 3;
  const localFallback = recommendPosesLocally(input.result, limit);
  const candidates = buildPoseCandidatesForApi(input.result, 28);

  if (!input.result.originalImageUri || candidates.length === 0) {
    return { items: localFallback, source: 'local' };
  }

  const totalStart = Date.now();
  const client = input.client ?? shotCoachApiClient;

  try {
    const prepared = await prepareImagePayload(
      input.result.originalImageUri,
      input.result.originalImageMimeType ?? 'image/jpeg',
      POSE_RECOMMEND_IMAGE_PRESET
    );

    const apiStart = Date.now();
    const response = await withTimeout(
      client.recommendPoses(
        {
          imageBase64: prepared.imageBase64,
          mimeType: prepared.mimeType,
          limit,
          coachMode: input.coachMode,
          sceneSummary: extractSceneSummaryForApi(input.result),
          candidates
        },
        input.signal
      ),
      POSE_RECOMMEND_TIMEOUT_MS,
      'Pose recommendation timeout'
    );
    const apiMs = Date.now() - apiStart;
    const totalMs = Date.now() - totalStart;

    const mapped: RecommendedPoseItem[] = [];
    const seenPoseIds = new Set<string>();

    for (const entry of response.recommendations ?? []) {
      if (!entry?.poseId || seenPoseIds.has(entry.poseId)) continue;
      const pose = getPoseById(entry.poseId);
      if (!pose || pose.status !== 'published' || !pose.overlayImage) continue;

      seenPoseIds.add(pose.id);
      const normalizedScore =
        typeof entry.matchScore === 'number' && Number.isFinite(entry.matchScore)
          ? Math.max(55, Math.min(99, Math.round(entry.matchScore)))
          : 90 - mapped.length * 3;

      mapped.push({
        pose,
        matchScore: normalizedScore,
        reason: entry.reason?.trim() || 'Matched to your photo environment and framing',
        angleTip: entry.cameraAngleTip?.trim() || buildAngleTipForPose(pose),
        source: 'api'
      });

      if (mapped.length >= limit) break;
    }

    if (mapped.length === 0) {
      return { items: localFallback, source: 'local' };
    }

    for (const fallbackItem of localFallback) {
      if (mapped.length >= limit) break;
      if (!seenPoseIds.has(fallbackItem.pose.id)) {
        mapped.push(fallbackItem);
        seenPoseIds.add(fallbackItem.pose.id);
      }
    }

    logStepTiming('pose-recommend', {
      route: '/api/v1/pose/recommend',
      resizeMs: prepared.resizeMs,
      base64Ms: prepared.base64Ms,
      apiMs,
      totalMs,
      candidateCount: candidates.length,
      returnedCount: mapped.length,
      model: response.model
    });

    return { items: mapped, source: 'api' };
  } catch (error) {
    if (input.signal?.aborted) {
      throw error;
    }
    console.warn('[ShotCoach][PoseRecommend] Falling back to local recommendations', summarizeError(error));
    return { items: localFallback, source: 'local' };
  }
}

export async function reposeWithPoseReference(input: {
  pose: Pose;
  originalImageUri: string;
  originalImageMimeType?: string;
  evaluateQuality?: boolean;
  client?: ApiClient;
  signal?: AbortSignal;
}): Promise<{ generatedImageUri: string; qualityEvaluation?: ImageQualityEvaluation }> {
  const totalStart = Date.now();
  const client = input.client ?? shotCoachApiClient;
  const evaluateQuality = input.evaluateQuality ?? true;

  const [prepared, poseRef] = await Promise.all([
    prepareImagePayload(input.originalImageUri, input.originalImageMimeType ?? 'image/jpeg', COACH_IMAGE_PRESET),
    prepareBundledPoseAssetPayload(input.pose)
  ]);

  const apiStart = Date.now();
  const response = await withTimeout(
    client.poseRepose(
      {
        imageBase64: prepared.imageBase64,
        mimeType: prepared.mimeType,
        poseReferenceImageBase64: poseRef.imageBase64,
        poseReferenceMimeType: poseRef.mimeType,
        poseId: input.pose.id,
        poseMetadata: {
          title: input.pose.title,
          howToPose: input.pose.howToPose,
          cameraGuidance: input.pose.cameraGuidance,
          framing: input.pose.framing,
          bodyPosition: input.pose.bodyPosition,
          cameraAngle: input.pose.cameraAngle,
          subjectCount: input.pose.subjectCount
        },
        evaluateQuality,
        originalImageBase64: evaluateQuality ? prepared.imageBase64 : undefined
      },
      input.signal
    ),
    GENERATION_TIMEOUT_MS,
    'AI Repose request timeout'
  );
  const apiMs = Date.now() - apiStart;

  const saveStart = Date.now();
  const generatedImageUri = await saveGeneratedImageResponse(response, 'shotcoach-repose');
  const saveMs = Date.now() - saveStart;
  const totalMs = Date.now() - totalStart;

  logStepTiming('pose-repose', {
    route: '/api/v1/pose/repose',
    poseId: input.pose.id,
    resizeMs: prepared.resizeMs,
    base64Ms: prepared.base64Ms,
    apiMs,
    saveMs,
    totalMs,
    imageBase64Length: prepared.imageBase64.length,
    poseReferenceBase64Length: poseRef.imageBase64.length,
    generatedBase64Length: response.generatedImageBase64?.length ?? 0,
    model: response.model,
    size: response.size
  });

  logBackendRequestResponse('pose-repose', {
    route: '/api/v1/pose/repose',
    poseId: input.pose.id,
    mimeType: prepared.mimeType,
    poseReferenceMimeType: poseRef.mimeType,
    imageBase64Length: prepared.imageBase64.length,
    poseReferenceBase64Length: poseRef.imageBase64.length,
    evaluateQuality,
    timings: {
      resizeMs: prepared.resizeMs,
      base64Ms: prepared.base64Ms,
      apiMs,
      saveMs,
      totalMs
    },
    responseSummary: summarizeImageResponse(response)
  });

  return {
    generatedImageUri,
    qualityEvaluation: response.qualityEvaluation
  };
}

async function prepareBundledPoseAssetPayload(pose: Pose): Promise<{ imageBase64: string; mimeType: string }> {
  const source = pose.browsingImage.source;
  let localUri: string | null = null;

  if (typeof source === 'number') {
    const asset = Asset.fromModule(source);
    await asset.downloadAsync();
    localUri = asset.localUri ?? asset.uri;
  } else if (source && !Array.isArray(source) && typeof source === 'object' && 'uri' in source && typeof source.uri === 'string') {
    localUri = source.uri;
  }

  if (!localUri) {
    throw new AppError('INVALID_ASSET', `Could not resolve reference asset for pose "${pose.id}".`);
  }

  try {
    const prepared = await prepareImagePayload(localUri, 'image/webp', POSE_REFERENCE_IMAGE_PRESET);
    return {
      imageBase64: prepared.imageBase64,
      mimeType: prepared.mimeType
    };
  } catch {
    const imageBase64 = await withTimeout(
      fileToBase64(normalizeFileUri(localUri)),
      LOCAL_STEP_TIMEOUT_MS,
      'Pose reference read timeout'
    );
    return {
      imageBase64,
      mimeType: 'image/webp'
    };
  }
}

async function prepareImagePayload(imageUri: string, mimeType: string, options?: ResizeImageOptions) {
  const resizeStart = Date.now();
  const optimized = await withTimeout(
    resizeImageIfNeeded(imageUri, mimeType, options),
    LOCAL_STEP_TIMEOUT_MS,
    'Image resize timeout'
  );
  const resizeMs = Date.now() - resizeStart;

  const base64Start = Date.now();
  const imageBase64 = await withTimeout(
    fileToBase64(normalizeFileUri(optimized.uri)),
    LOCAL_STEP_TIMEOUT_MS,
    'Image read timeout'
  );
  const base64Ms = Date.now() - base64Start;

  return {
    imageBase64,
    mimeType: optimized.mimeType,
    resizeMs,
    base64Ms
  };
}

async function saveGeneratedImageResponse(
  response: GeneratedImageResponse | PromptImageEditResponse,
  filePrefix: string
): Promise<string> {
  if (!response.generatedImageBase64) {
    const backendMessage = response.imageEditError?.trim();
    throw new AppError(
      'INVALID_RESPONSE',
      backendMessage || 'No generated image returned from backend.'
    );
  }

  return saveBase64ImageToCache(response.generatedImageBase64, filePrefix);
}

function mapAnalyzeResponseToResult(
  response: CoachAnalyzeResponse,
  originalImageUri: string,
  originalImageMimeType: string
): AnalysisResult {
  return {
    analysisId: response.analysisId,
    flowType: response.flowType ?? 'aiCoach',
    overallAssessment: response.overallAssessment,
    suggestions: response.suggestions,
    coachAnalysisV2: response.coachAnalysisV2,
    coachDirectionsV2: response.coachDirectionsV2,
    createdAt: response.createdAt,
    originalImageUri: response.originalImageUri ?? originalImageUri,
    originalImageMimeType: response.originalImageMimeType ?? originalImageMimeType
  };
}

export function isBackendApiError(error: unknown): error is ShotCoachApiError {
  return error instanceof ShotCoachApiError;
}

function logStepTiming(stage: string, payload: Record<string, unknown>) {
  recordShotCoachTiming(stage, payload);
}

function logBackendRequestResponse(
  stage: 'analyze' | 'direct-edit' | 'image-edit' | 'pose-repose',
  payload: Record<string, unknown>
) {
  if (!shouldDebugOpenAIFlow()) {
    return;
  }

  console.log(`[ShotCoach][Backend][${stage}]`, payload);
}

function logBackendRequestError(
  stage: 'analyze' | 'direct-edit' | 'image-edit',
  payload: Record<string, unknown>
) {
  if (!shouldDebugOpenAIFlow()) {
    return;
  }

  console.error(`[ShotCoach][Backend][${stage}][error]`, payload);
}

function summarizeImageResponse(response: GeneratedImageResponse | PromptImageEditResponse) {
  return {
    model: response.model,
    size: response.size,
    generatedImageBase64Length: response.generatedImageBase64?.length ?? 0,
    promptUsedPreview: response.promptUsed?.slice(0, 280),
    coachUsed: response.coachUsed,
    renderPromptType: response.renderPromptType,
    imageEditError: response.imageEditError,
    hasQualityEvaluation: 'qualityEvaluation' in response && Boolean(response.qualityEvaluation)
  };
}

function summarizeError(error: unknown) {
  if (error instanceof ShotCoachApiError) {
    return {
      name: error.name,
      message: error.message,
      status: error.status,
      details: error.details
    };
  }

  if (error instanceof Error) {
    return {
      name: error.name,
      message: error.message
    };
  }

  return {
    message: String(error)
  };
}
