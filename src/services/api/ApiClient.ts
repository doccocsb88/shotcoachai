import { CoachMode } from '../../core/store/analysisStore';
import { AnalysisResult, CoachDirectionV2, CoachPhotoAnalysisV2, ImageQualityEvaluation, Suggestion } from '../../models/analysis';
import { CoachPreferences } from '../../models/coachPreferences';
import { PhotoAiToolId } from '../../models/photoAiTool';
import { PhotoRecipe } from '../../models/photoRecipe';
import {
  PoseBodyPosition,
  PoseCameraAngle,
  PoseFraming,
  PoseLocation,
  PoseSubjectCount
} from '../../models/pose';
import type { PoseRecommendationCandidate, PoseRecommendSceneSummary } from '../coach/poseRecommendationEngine';
import { FirebaseSession } from '../firebase/firebaseSession';
import { getActiveApiBaseUrl } from './apiEnvironment';
import { recordShotCoachTiming } from './timingLogger';

const DEFAULT_TIMEOUT_MS = 90_000;
const POSE_RECOMMEND_TIMEOUT_MS = 30_000;
const IMAGE_GENERATION_TIMEOUT_MS = 300_000;

export interface ShotCoachApiErrorPayload {
  error?: {
    message?: string;
    details?: Record<string, unknown>;
  };
}

export class ShotCoachApiError extends Error {
  readonly status: number;
  readonly details?: Record<string, unknown>;

  constructor(message: string, status: number, details?: Record<string, unknown>) {
    super(message);
    this.name = 'ShotCoachApiError';
    this.status = status;
    this.details = details;
  }
}

export interface ApiClientOptions {
  baseUrl?: string;
  timeoutMs?: number;
  defaultHeaders?: Record<string, string>;
  fetchImpl?: typeof fetch;
  authHeadersProvider?: (forceRefresh?: boolean) => Promise<Record<string, string>>;
}

export type FlowVersion = 'v1' | 'v2';

export interface AnalyzePhotoRequest {
  imageBase64: string;
  mimeType?: string;
  toolId?: PhotoAiToolId;
  coachMode?: CoachMode;
  coachPreferences?: CoachPreferences;
  flowVersion?: FlowVersion;
  originalImageUri?: string;
  originalImageMimeType?: string;
}

export interface CoachAnalyzeResponse
  extends Pick<AnalysisResult, 'analysisId' | 'flowType' | 'overallAssessment' | 'suggestions' | 'createdAt'> {
  coachAnalysisV2?: CoachPhotoAnalysisV2;
  coachDirectionsV2?: CoachDirectionV2[];
  originalImageUri?: string;
  originalImageMimeType?: string;
}

export interface DirectEditRequest {
  imageBase64: string;
  mimeType?: string;
  coachMode?: CoachMode;
  coachPreferences?: CoachPreferences;
}

export interface SelectedDirectionInput {
  title: string;
}

export interface PromptImageEditRequest {
  imageBase64: string;
  mimeType?: string;
  prompt: string;
  toolId?: PhotoAiToolId;
  evaluateQuality?: boolean;
  selectedDirection?: SelectedDirectionInput;
  originalImageBase64?: string;
}

export interface GeneratedImageResponse {
  generatedImageBase64?: string | null;
  promptUsed?: string;
  model?: string;
  size?: string;
  imageEditError?: string | null;
  coachUsed?: boolean;
  renderPromptType?: string;
}

export interface PromptImageEditResponse extends GeneratedImageResponse {
  toolId?: PhotoAiToolId;
  qualityEvaluation?: ImageQualityEvaluation;
}

export interface SuggestionListItem extends Suggestion {}

export interface ToolEditRequest {
  imageBase64: string;
  mimeType?: string;
  toolId: Exclude<PhotoAiToolId, 'ai_coach' | 'photo_recipe'>;
  instruction?: string;
  evaluateQuality?: boolean;
  selectedDirection?: SelectedDirectionInput;
  originalImageBase64?: string;
}

export interface RecipeApplyRequest {
  imageBase64: string;
  mimeType?: string;
  recipe: PhotoRecipe;
  evaluateQuality?: boolean;
  selectedDirection?: SelectedDirectionInput;
  originalImageBase64?: string;
}

export interface PoseRecommendRequest {
  imageBase64: string;
  mimeType?: string;
  limit?: number;
  coachMode?: CoachMode;
  sceneSummary?: PoseRecommendSceneSummary;
  candidates: PoseRecommendationCandidate[];
}

export interface PoseRecommendApiItem {
  poseId: string;
  matchScore?: number;
  reason: string;
  cameraAngleTip?: string;
}

export interface PoseRecommendResponse {
  recommendations: PoseRecommendApiItem[];
  detectedScene?: {
    location?: PoseLocation;
    subjectCount?: number;
    framing?: PoseFraming;
  };
  model?: string;
  timings?: Record<string, unknown>;
}

export interface PoseReposeMetadata {
  title: string;
  howToPose?: string;
  cameraGuidance?: string;
  framing?: PoseFraming;
  bodyPosition?: PoseBodyPosition;
  cameraAngle?: PoseCameraAngle;
  subjectCount?: PoseSubjectCount;
}

export interface PoseReposeRequest {
  imageBase64: string;
  mimeType?: string;
  poseReferenceImageBase64: string;
  poseReferenceMimeType?: string;
  poseId: string;
  poseMetadata: PoseReposeMetadata;
  evaluateQuality?: boolean;
  originalImageBase64?: string;
}

export class ApiClient {
  private readonly explicitBaseUrl?: string;
  private readonly timeoutMs: number;
  private readonly defaultHeaders: Record<string, string>;
  private readonly fetchImpl: typeof fetch;
  private readonly authHeadersProvider?: (forceRefresh?: boolean) => Promise<Record<string, string>>;

  constructor(options: ApiClientOptions = {}) {
    this.explicitBaseUrl = options.baseUrl?.trim() ? options.baseUrl.replace(/\/+$/, '') : undefined;
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.defaultHeaders = {
      'Content-Type': 'application/json',
      ...options.defaultHeaders
    };
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.authHeadersProvider = options.authHeadersProvider;
  }

  private getBaseUrl(): string {
    return (this.explicitBaseUrl ?? getActiveApiBaseUrl()).replace(/\/+$/, '');
  }

  analyzePhoto(request: AnalyzePhotoRequest, signal?: AbortSignal): Promise<CoachAnalyzeResponse> {
    return this.post('/api/v1/coach/analyze', {
      imageBase64: request.imageBase64,
      mimeType: request.mimeType ?? 'image/jpeg',
      toolId: request.toolId ?? 'ai_coach',
      coachMode: request.coachMode ?? 'comprehensive',
      coachPreferences: request.coachPreferences,
      flowVersion: request.flowVersion ?? 'v2',
      originalImageUri: request.originalImageUri ?? 'source_photo',
      originalImageMimeType: request.originalImageMimeType
    }, signal);
  }

  directEdit(request: DirectEditRequest, signal?: AbortSignal): Promise<GeneratedImageResponse> {
    return this.post(
      '/api/v1/coach/direct-edit',
      {
        imageBase64: request.imageBase64,
        mimeType: request.mimeType ?? 'image/jpeg',
        coachMode: request.coachMode ?? 'comprehensive',
        coachPreferences: request.coachPreferences
      },
      signal,
      false,
      IMAGE_GENERATION_TIMEOUT_MS
    );
  }

  editImage(request: PromptImageEditRequest, signal?: AbortSignal): Promise<PromptImageEditResponse> {
    return this.post(
      '/api/v1/images/edit',
      {
        imageBase64: request.imageBase64,
        mimeType: request.mimeType ?? 'image/jpeg',
        prompt: request.prompt,
        toolId: request.toolId ?? 'ai_coach',
        evaluateQuality: request.evaluateQuality,
        selectedDirection: request.selectedDirection,
        originalImageBase64: request.originalImageBase64
      },
      signal,
      false,
      IMAGE_GENERATION_TIMEOUT_MS
    );
  }

  toolEdit(request: ToolEditRequest, signal?: AbortSignal): Promise<PromptImageEditResponse> {
    return this.post(
      '/api/v1/tools/edit',
      {
        imageBase64: request.imageBase64,
        mimeType: request.mimeType ?? 'image/jpeg',
        toolId: request.toolId,
        instruction: request.instruction,
        evaluateQuality: request.evaluateQuality,
        selectedDirection: request.selectedDirection,
        originalImageBase64: request.originalImageBase64
      },
      signal,
      false,
      IMAGE_GENERATION_TIMEOUT_MS
    );
  }

  recipeApply(request: RecipeApplyRequest, signal?: AbortSignal): Promise<PromptImageEditResponse> {
    return this.post(
      '/api/v1/recipes/apply',
      {
        imageBase64: request.imageBase64,
        mimeType: request.mimeType ?? 'image/jpeg',
        recipe: request.recipe,
        evaluateQuality: request.evaluateQuality,
        selectedDirection: request.selectedDirection,
        originalImageBase64: request.originalImageBase64
      },
      signal,
      false,
      IMAGE_GENERATION_TIMEOUT_MS
    );
  }

  recommendPoses(request: PoseRecommendRequest, signal?: AbortSignal): Promise<PoseRecommendResponse> {
    return this.post(
      '/api/v1/pose/recommend',
      {
        imageBase64: request.imageBase64,
        mimeType: request.mimeType ?? 'image/jpeg',
        limit: request.limit ?? 3,
        coachMode: request.coachMode,
        sceneSummary: request.sceneSummary,
        candidates: request.candidates
      },
      signal,
      false,
      POSE_RECOMMEND_TIMEOUT_MS
    );
  }

  poseRepose(request: PoseReposeRequest, signal?: AbortSignal): Promise<PromptImageEditResponse> {
    return this.post(
      '/api/v1/pose/repose',
      {
        imageBase64: request.imageBase64,
        mimeType: request.mimeType ?? 'image/jpeg',
        poseReferenceImageBase64: request.poseReferenceImageBase64,
        poseReferenceMimeType: request.poseReferenceMimeType ?? 'image/webp',
        poseId: request.poseId,
        poseMetadata: request.poseMetadata,
        evaluateQuality: request.evaluateQuality ?? true,
        originalImageBase64: request.originalImageBase64
      },
      signal,
      false,
      IMAGE_GENERATION_TIMEOUT_MS
    );
  }

  private async post<TResponse>(
    path: string,
    body: Record<string, unknown>,
    externalSignal?: AbortSignal,
    didRetry = false,
    timeoutMs = this.timeoutMs
  ): Promise<TResponse> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
    const signal = this.mergeSignals(controller.signal, externalSignal);
    const totalStart = Date.now();
    let authMs = 0;
    let fetchMs = 0;
    let bodyReadMs = 0;
    let serializedBody = '';

    try {
      const authStart = Date.now();
      const authHeaders = this.authHeadersProvider ? await this.authHeadersProvider(false) : undefined;
      authMs = Date.now() - authStart;

      const baseUrl = this.getBaseUrl();
      serializedBody = JSON.stringify(this.removeUndefined(body));
      console.log(`[ShotCoach][API][start] ${path}`, {
        baseUrl,
        payloadBytes: serializedBody.length,
        timeoutMs,
        didRetry,
        authMs
      });

      const fetchStart = Date.now();
      const response = await this.fetchImpl(`${baseUrl}${path}`, {
        method: 'POST',
        headers: {
          ...this.defaultHeaders,
          ...authHeaders
        },
        body: serializedBody,
        signal
      });
      fetchMs = Date.now() - fetchStart;

      if ((response.status === 401 || response.status === 403) && this.authHeadersProvider && !didRetry) {
        console.warn(`[ShotCoach][API][auth-retry] ${path}`, {
          status: response.status,
          authMs,
          fetchMs
        });
        await this.authHeadersProvider(true);
        return this.post(path, body, externalSignal, true, timeoutMs);
      }

      const bodyStart = Date.now();
      const rawText = await response.text();
      const parsed = this.parseJson(rawText);
      bodyReadMs = Date.now() - bodyStart;

      const totalMs = Date.now() - totalStart;
      const serverTiming = response.headers?.get?.('server-timing') ?? undefined;
      const vercelId = response.headers?.get?.('x-vercel-id') ?? undefined;
      const parsedRecord = parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : undefined;

      recordShotCoachTiming(`api:${path}`, {
        status: response.status,
        ok: response.ok,
        authMs,
        fetchMs,
        bodyReadMs,
        totalMs,
        payloadBytes: serializedBody.length,
        responseBytes: rawText.length,
        serverTiming,
        vercelId,
        model: parsedRecord?.model,
        size: parsedRecord?.size,
        timings: parsedRecord?.timings
      });

      if (!response.ok) {
        const payload = parsed as ShotCoachApiErrorPayload | undefined;
        throw new ShotCoachApiError(
          payload?.error?.message ?? `Request failed with status ${response.status}`,
          response.status,
          payload?.error?.details
        );
      }

      return parsed as TResponse;
    } catch (error) {
      const totalMs = Date.now() - totalStart;
      console.error(`[ShotCoach][API][error] ${path}`, {
        authMs,
        fetchMs,
        bodyReadMs,
        totalMs,
        payloadBytes: serializedBody.length,
        message: error instanceof Error ? error.message : String(error)
      });
      if (this.isAbortError(error)) {
        if (externalSignal?.aborted) {
          throw new ShotCoachApiError('Request aborted.', 0);
        }
        throw new ShotCoachApiError(`Request timed out after ${timeoutMs}ms`, 0);
      }
      throw error;
    } finally {
      clearTimeout(timeoutId);
    }
  }

  private parseJson(rawText: string): unknown {
    if (!rawText.trim()) {
      return {};
    }

    try {
      return JSON.parse(rawText);
    } catch {
      return {};
    }
  }

  private removeUndefined<T extends Record<string, unknown>>(value: T): T {
    return Object.fromEntries(Object.entries(value).filter(([, item]) => item !== undefined)) as T;
  }

  private mergeSignals(internalSignal: AbortSignal, externalSignal?: AbortSignal): AbortSignal {
    if (!externalSignal) {
      return internalSignal;
    }

    if (externalSignal.aborted) {
      return externalSignal;
    }

    const controller = new AbortController();
    const abort = () => controller.abort();

    internalSignal.addEventListener('abort', abort, { once: true });
    externalSignal.addEventListener('abort', abort, { once: true });

    return controller.signal;
  }

  private isAbortError(error: unknown): boolean {
    return error instanceof Error && error.name === 'AbortError';
  }
}

export const shotCoachApiClient = new ApiClient({
  authHeadersProvider: (forceRefresh?: boolean) => FirebaseSession.getRequestHeaders(forceRefresh)
});
