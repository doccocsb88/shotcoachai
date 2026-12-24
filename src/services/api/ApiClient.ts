import { CoachMode } from '../../models/coach';
import {
  PoseSceneAnalysisResponse,
  PoseSceneAnalyzeRequest
} from '../../models/poseSceneTypes';
import { AnalysisResult, CoachDirectionV2, CoachPhotoAnalysisV2, ImageQualityEvaluation, Suggestion } from '../../models/analysis';
import { CoachPreferences } from '../../models/coachPreferences';
import { PhotoAiToolId } from '../../models/photoAiTool';
import { PhotoRecipe } from '../../models/photoRecipe';
import { FirebaseSession } from '../firebase/firebaseSession';
import { recordShotCoachTiming } from './timingLogger';

const DEFAULT_BASE_URL = 'https://shotcoachai-backend.vercel.app';
const DEFAULT_TIMEOUT_MS = 90_000;
const IMAGE_GENERATION_TIMEOUT_MS = 90_000;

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

export class ApiClient {
  private readonly baseUrl: string;
  private readonly timeoutMs: number;
  private readonly defaultHeaders: Record<string, string>;
  private readonly fetchImpl: typeof fetch;
  private readonly authHeadersProvider?: (forceRefresh?: boolean) => Promise<Record<string, string>>;

  constructor(options: ApiClientOptions = {}) {
    this.baseUrl = (options.baseUrl ?? process.env.EXPO_PUBLIC_SHOTCOACH_API_URL ?? DEFAULT_BASE_URL).replace(/\/+$/, '');
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.defaultHeaders = {
      'Content-Type': 'application/json',
      ...options.defaultHeaders
    };
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.authHeadersProvider = options.authHeadersProvider;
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

  analyzePoseScene(
    request: PoseSceneAnalyzeRequest,
    signal?: AbortSignal
  ): Promise<PoseSceneAnalysisResponse> {
    return this.post(
      '/api/v1/poses/analyze-scene',
      {
        imageBase64: request.imageBase64,
        mimeType: request.mimeType ?? 'image/jpeg',
        subjectCountHint: request.subjectCountHint
      },
      signal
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
    const { signal, cleanup: cleanupSignals } = this.mergeSignals(controller.signal, externalSignal);
    const totalStart = Date.now();
    let authMs = 0;
    let fetchMs = 0;
    let bodyReadMs = 0;
    let serializedBody = '';

    try {
      const authStart = Date.now();
      const authHeaders = this.authHeadersProvider
        ? await this.withAbortSignal(this.authHeadersProvider(didRetry), signal)
        : undefined;
      authMs = Date.now() - authStart;

      serializedBody = JSON.stringify(this.removeUndefined(body));
      console.log(`[ShotCoach][API][start] ${path}`, {
        baseUrl: this.baseUrl,
        payloadBytes: serializedBody.length,
        timeoutMs,
        didRetry,
        authMs
      });

      const fetchStart = Date.now();
      const response = await this.fetchImpl(`${this.baseUrl}${path}`, {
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
        return this.post(path, body, externalSignal, true, timeoutMs);
      }

      const bodyStart = Date.now();
      const rawText = await response.text();
      const parsedResult = this.parseJson(rawText);
      const parsed = parsedResult.value;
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

      if (!parsedResult.ok) {
        throw new ShotCoachApiError(
          'Received an invalid non-JSON response from the server.',
          response.status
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
      cleanupSignals();
    }
  }

  private withAbortSignal<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
    if (signal.aborted) {
      const err = new Error('Aborted');
      err.name = 'AbortError';
      return Promise.reject(err);
    }
    return new Promise<T>((resolve, reject) => {
      const onAbort = () => {
        const err = new Error('Aborted');
        err.name = 'AbortError';
        reject(err);
      };
      signal.addEventListener('abort', onAbort, { once: true });
      promise.then(
        value => {
          signal.removeEventListener('abort', onAbort);
          resolve(value);
        },
        reason => {
          signal.removeEventListener('abort', onAbort);
          reject(reason);
        }
      );
    });
  }

  private parseJson(rawText: string): { ok: boolean; value: unknown } {
    if (!rawText.trim()) {
      return { ok: true, value: {} };
    }

    try {
      return { ok: true, value: JSON.parse(rawText) };
    } catch {
      return { ok: false, value: {} };
    }
  }

  private removeUndefined<T extends Record<string, unknown>>(value: T): T {
    return Object.fromEntries(Object.entries(value).filter(([, item]) => item !== undefined)) as T;
  }

  private mergeSignals(
    internalSignal: AbortSignal,
    externalSignal?: AbortSignal
  ): { signal: AbortSignal; cleanup: () => void } {
    if (!externalSignal) {
      return { signal: internalSignal, cleanup: () => {} };
    }

    if (externalSignal.aborted) {
      return { signal: externalSignal, cleanup: () => {} };
    }

    const controller = new AbortController();
    const abort = () => controller.abort();

    internalSignal.addEventListener('abort', abort, { once: true });
    externalSignal.addEventListener('abort', abort, { once: true });

    return {
      signal: controller.signal,
      cleanup: () => {
        internalSignal.removeEventListener('abort', abort);
        externalSignal.removeEventListener('abort', abort);
      }
    };
  }

  private isAbortError(error: unknown): boolean {
    return error instanceof Error && error.name === 'AbortError';
  }
}

export const shotCoachApiClient = new ApiClient({
  authHeadersProvider: (forceRefresh?: boolean) => FirebaseSession.getRequestHeaders(forceRefresh)
});
