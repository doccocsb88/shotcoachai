import { CoachMode } from '../../core/store/analysisStore';
import { PoseSceneAnalysisResponse } from '../../features/pose-reference/poseSceneTypes';
import { AnalysisResult, ImageQualityEvaluation } from '../../models/analysis';
import { CoachPreferences } from '../../models/coachPreferences';
import { PhotoAiToolId } from '../../models/photoAiTool';
import { PhotoRecipe } from '../../models/photoRecipe';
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
const POSE_SCENE_IMAGE_PRESET: ResizeImageOptions = {
  maxLongEdge: 768,
  maxFileSizeBytes: 900_000,
  jpegCompression: 0.78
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
  const effectiveToolId = input.toolId ?? 'ai_coach';
  const prepared = await prepareImagePayload(
    input.originalImageUri,
    input.originalImageMimeType ?? 'image/jpeg',
    effectiveToolId === 'ai_coach' ? COACH_IMAGE_PRESET : undefined
  );
  const hasRecipeMarker = input.prompt.includes('Selected flow: Photo Recipes.');

  const apiStart = Date.now();
  const response = await withTimeout(
    client.editImage({
      imageBase64: prepared.imageBase64,
      mimeType: prepared.mimeType,
      prompt: input.prompt,
      toolId: effectiveToolId,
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
    toolId: effectiveToolId,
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
    toolId: effectiveToolId,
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

export async function analyzePoseSceneWithBackend(input: {
  imageUri: string;
  mimeType?: string;
  subjectCountHint?: 1 | 2;
  client?: ApiClient;
  signal?: AbortSignal;
}): Promise<PoseSceneAnalysisResponse> {
  const totalStart = Date.now();
  const client = input.client ?? shotCoachApiClient;
  const prepared = await prepareImagePayload(
    input.imageUri,
    input.mimeType ?? 'image/jpeg',
    POSE_SCENE_IMAGE_PRESET
  );

  const apiStart = Date.now();
  const response = await withTimeout(
    client.analyzePoseScene(
      {
        imageBase64: prepared.imageBase64,
        mimeType: prepared.mimeType,
        subjectCountHint: input.subjectCountHint
      },
      input.signal
    ),
    ANALYSIS_TIMEOUT_MS,
    'Pose scene analysis timeout'
  );
  const apiMs = Date.now() - apiStart;
  const totalMs = Date.now() - totalStart;

  if (!response || typeof response.primaryLocation !== 'string') {
    throw new AppError('INVALID_RESPONSE', 'Invalid pose scene analysis response from backend.');
  }

  const normalized: PoseSceneAnalysisResponse = {
    analysisId: response.analysisId,
    subjectCount:
      typeof response.subjectCount === 'number' && Number.isFinite(response.subjectCount)
        ? Math.max(0, Math.round(response.subjectCount))
        : input.subjectCountHint ?? 1,
    detectedPeopleCount:
      typeof response.detectedPeopleCount === 'number' ? response.detectedPeopleCount : undefined,
    primaryLocation: response.primaryLocation.trim() || 'other',
    sceneSlugs: Array.isArray(response.sceneSlugs) ? response.sceneSlugs : [],
    environment: response.environment === 'indoor' ? 'indoor' : 'outdoor',
    timeOfDay: response.timeOfDay,
    bodyPositions: Array.isArray(response.bodyPositions) ? response.bodyPositions : [],
    framing: response.framing,
    cameraAngle: response.cameraAngle,
    styles: Array.isArray(response.styles) ? response.styles : [],
    moods: Array.isArray(response.moods) ? response.moods : [],
    tags: Array.isArray(response.tags) ? response.tags : [],
    presentationHints: Array.isArray(response.presentationHints)
      ? response.presentationHints
      : undefined,
    sceneSummary:
      typeof response.sceneSummary === 'string' && response.sceneSummary.trim().length > 0
        ? response.sceneSummary.trim()
        : 'Scene analyzed for pose matching.',
    model: response.model
  };

  logStepTiming('pose-scene-analyze', {
    route: '/api/v1/poses/analyze-scene',
    resizeMs: prepared.resizeMs,
    base64Ms: prepared.base64Ms,
    apiMs,
    totalMs,
    imageBase64Length: prepared.imageBase64.length,
    subjectCount: normalized.subjectCount,
    primaryLocation: normalized.primaryLocation
  });

  return normalized;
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
  stage: 'analyze' | 'direct-edit' | 'image-edit',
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
