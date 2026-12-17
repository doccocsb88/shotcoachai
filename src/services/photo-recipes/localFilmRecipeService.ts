import { NativeModules } from 'react-native';

import { PhotoRecipe } from '../../models/photoRecipe';
import { recordShotCoachTiming } from '../api/timingLogger';
import { RemoteConfigService } from '../firebase/remoteConfigService';
import { normalizeFileUri, resolveLocalImageUri } from '../image/persistentImage';
import { LocalFilmRecipeParams, normalizeRecipeForLocalEngine } from './localFilmRecipeParams';

interface NativeFilmRecipeResult {
  uri: string;
  width: number;
  height: number;
  elapsedMs: number;
  engine: string;
}

interface NativeFilmRecipeModule {
  isAvailable?: () => Promise<boolean>;
  applyRecipe?: (
    imageUri: string,
    params: LocalFilmRecipeParams
  ) => Promise<NativeFilmRecipeResult>;
}

const nativeFilmRecipeModule = NativeModules.FilmRecipeModule as
  | NativeFilmRecipeModule
  | undefined;

export function isLocalFilmEngineAvailable(): boolean {
  return Boolean(nativeFilmRecipeModule?.applyRecipe);
}

export function shouldUseLocalFilmEngine(): boolean {
  return (
    isLocalFilmEngineAvailable() &&
    RemoteConfigService.getFilmRecipeEngineMode() === 'local'
  );
}

export async function applyRecipeLocally(input: {
  recipe: PhotoRecipe;
  originalImageUri: string;
  intensity?: number;
  maxOutputEdge?: number;
  exposureBias?: number;
  vignette?: number;
  signal?: AbortSignal;
}): Promise<{ generatedImageUri: string; elapsedMs: number; engine: string }> {
  const applyFn = nativeFilmRecipeModule?.applyRecipe;
  if (!applyFn) {
    throw new Error('Local FilmRecipeModule is unavailable on this build.');
  }

  if (input.signal?.aborted) {
    throw new Error('Request aborted.');
  }

  const resolvedUri = resolveLocalImageUri(input.originalImageUri) ?? input.originalImageUri;
  const sourceUri = normalizeFileUri(resolvedUri);
  const params = normalizeRecipeForLocalEngine(input.recipe, {
    intensity: input.intensity,
    maxOutputEdge: input.maxOutputEdge,
    exposureBias: input.exposureBias,
    vignette: input.vignette
  });

  const startMs = Date.now();
  const result = await applyFn(sourceUri, params);

  if (input.signal?.aborted) {
    throw new Error('Request aborted.');
  }

  const totalMs = Date.now() - startMs;
  recordShotCoachTiming('local-recipe-apply', {
    recipeId: input.recipe.id,
    lutId: params.lutId,
    engine: result.engine,
    width: result.width,
    height: result.height,
    nativeMs: result.elapsedMs,
    totalMs
  });

  return {
    generatedImageUri: result.uri,
    elapsedMs: result.elapsedMs,
    engine: result.engine
  };
}
