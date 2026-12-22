import AsyncStorage from '@react-native-async-storage/async-storage';

import { AnalysisResult, FlowType, getFlowType } from '../../models/analysis';
import { deletePersistedImages, persistImageFile, resolveLocalImageUri } from '../image/persistentImage';

const HISTORY_KEY = '@shotcoach/history';
/** Per flow type, so free Pose/Coach captures never push paid AI results out of Saved Studio. */
export const HISTORY_LIMIT = 60;

/** Keeps the newest HISTORY_LIMIT entries of each flow type (input is newest-first). */
export function capHistory(results: AnalysisResult[]): AnalysisResult[] {
  const counts = new Map<FlowType, number>();
  return results.filter(result => {
    const flow = getFlowType(result);
    const count = (counts.get(flow) ?? 0) + 1;
    counts.set(flow, count);
    return count <= HISTORY_LIMIT;
  });
}

function historyImageUris(result: AnalysisResult): string[] {
  return [
    result.originalImageUri,
    result.generatedImageUri,
    result.visualOutput?.generatedImageUri,
    ...(result.suggestionGenerations ?? []).map(entry => entry.generatedImageUri)
  ].filter((uri): uri is string => Boolean(uri));
}

/** Deletes image files of dropped entries unless something kept still points at the same file name. */
export async function deleteUnreferencedHistoryImages(
  dropped: AnalysisResult[],
  kept: (AnalysisResult | undefined)[]
): Promise<void> {
  const keptJson = JSON.stringify(kept);
  const orphans = dropped.flatMap(historyImageUris).filter(uri => {
    const fileName = uri.split('/').pop();
    return Boolean(fileName) && !keptJson.includes(fileName as string);
  });
  await deletePersistedImages(orphans);
}

export async function loadHistory(): Promise<AnalysisResult[]> {
  const raw = await AsyncStorage.getItem(HISTORY_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    
    // Fix changing iOS simulator/device UUIDs
    const resolved = parsed.map(result => resolveHistoryImageUris(result));
    return normalizeLoadedHistory(resolved);
  } catch {
    return [];
  }
}

function resolveHistoryImageUris(result: any): any {
  if (!result) return result;
  
  const originalImageUri = resolveLocalImageUri(result.originalImageUri) || result.originalImageUri;
  const generatedImageUri = result.generatedImageUri ? resolveLocalImageUri(result.generatedImageUri) : undefined;
  
  const suggestionGenerations = result.suggestionGenerations?.map((entry: any) => ({
    ...entry,
    generatedImageUri: entry.generatedImageUri ? resolveLocalImageUri(entry.generatedImageUri) : undefined
  }));

  const visualOutput = result.visualOutput ? {
    ...result.visualOutput,
    generatedImageUri: result.visualOutput.generatedImageUri ? resolveLocalImageUri(result.visualOutput.generatedImageUri) : undefined
  } : result.visualOutput;

  return {
    ...result,
    originalImageUri,
    generatedImageUri,
    suggestionGenerations,
    visualOutput
  };
}

function normalizeHistoryShape(result: any, index: number): AnalysisResult | undefined {
  if (!result || typeof result !== 'object') {
    return undefined;
  }

  const legacyOriginalImageUri =
    typeof result.originalImageUri === 'string' && result.originalImageUri.length > 0
      ? result.originalImageUri
      : typeof result.original_image_url === 'string' && result.original_image_url.length > 0
        ? result.original_image_url
        : undefined;

  const legacyGeneratedImageUri =
    typeof result.generatedImageUri === 'string' && result.generatedImageUri.length > 0
      ? result.generatedImageUri
      : typeof result.suggestions?.[0]?.result_image_url === 'string' &&
          result.suggestions[0].result_image_url.length > 0
        ? result.suggestions[0].result_image_url
        : undefined;

  const legacyAnalysisId =
    typeof result.analysisId === 'string' && result.analysisId.length > 0
      ? result.analysisId
      : typeof result.id === 'string' && result.id.length > 0
        ? result.id
        : undefined;

  const fallbackId =
    [result.sourceAnalysisId, legacyAnalysisId, legacyGeneratedImageUri, legacyOriginalImageUri]
      .find((value): value is string => typeof value === 'string' && value.length > 0) ??
    `legacy-history:${index}`;

  const suggestions = Array.isArray(result.suggestions) ? result.suggestions : [];
  const createdAt =
    typeof result.createdAt === 'string' && result.createdAt.length > 0
      ? result.createdAt
      : typeof result.created_at === 'string' && result.created_at.length > 0
        ? result.created_at
        : new Date(0).toISOString();

  const flowType =
    result.flowType ??
    (legacyAnalysisId?.startsWith('pose:')
      ? 'poseGuide'
      : result.tool_id === 'ai_coach' || legacyAnalysisId?.startsWith('direct_coach:')
        ? 'aiCoach'
        : undefined);

  return {
    ...result,
    analysisId: legacyAnalysisId ?? fallbackId,
    sourceAnalysisId:
      typeof result.sourceAnalysisId === 'string' && result.sourceAnalysisId.length > 0
        ? result.sourceAnalysisId
        : undefined,
    originalImageUri: legacyOriginalImageUri ?? '',
    generatedImageUri: legacyGeneratedImageUri,
    flowType,
    createdAt,
    suggestions
  };
}

export async function persistHistory(results: AnalysisResult[]): Promise<void> {
  await AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(capHistory(results)));
}

async function normalizeLoadedHistory(results: AnalysisResult[]): Promise<AnalysisResult[]> {
  const normalized = results.flatMap((rawResult, index) => {
    const result = normalizeHistoryShape(rawResult, index);
    if (!result) {
      return [];
    }

    const generations = result.suggestionGenerations ?? [];
    if (generations.length <= 1) {
      return [result];
    }

    const sourceAnalysisId = result.sourceAnalysisId ?? result.analysisId;
    return generations.map(entry => {
      const historyResult: AnalysisResult = {
        ...result,
        analysisId: `${sourceAnalysisId}:generated:${entry.suggestionIndex}:${entry.generatedImageUri}`,
        sourceAnalysisId,
        selectedSuggestionIndex: entry.suggestionIndex,
        generatedImageUri: entry.generatedImageUri,
        suggestionGenerations: [entry],
        visualOutput: {
          type: 'generated_image',
          generatedImageUri: entry.generatedImageUri,
          generationStatus: 'completed'
        }
      };
      return historyResult;
    });
  });

  const withImages = capHistory(normalized).filter(
    result => Boolean(result.originalImageUri || result.generatedImageUri)
  );

  return Promise.all(withImages.map(persistHistoryResultImages));
}

async function persistHistoryResultImages(result: AnalysisResult): Promise<AnalysisResult> {
  const [originalImageUri, generatedImageUri] = await Promise.all([
    persistImageFile(result.originalImageUri, 'original-photo'),
    result.generatedImageUri ? persistImageFile(result.generatedImageUri, 'openai-edit') : Promise.resolve(undefined)
  ]);
  const suggestionGenerations = result.suggestionGenerations?.map(entry =>
    entry.generatedImageUri === result.generatedImageUri && generatedImageUri
      ? { ...entry, generatedImageUri }
      : entry
  );
  const visualOutput =
    result.visualOutput && result.visualOutput.generatedImageUri === result.generatedImageUri && generatedImageUri
      ? { ...result.visualOutput, generatedImageUri }
      : result.visualOutput;

  return {
    ...result,
    originalImageUri,
    generatedImageUri,
    suggestionGenerations,
    visualOutput
  };
}
