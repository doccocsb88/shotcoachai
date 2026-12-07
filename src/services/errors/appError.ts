export class AppError extends Error {
  code: string;

  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

const DEFAULT_ANALYSIS_ERROR_MESSAGE =
  "We couldn't complete the optical analysis. Your photo is untouched—please check your connection and try again.";

const DEFAULT_GENERATION_ERROR_MESSAGE =
  "We couldn't create your AI edit right now. Please check your connection and try again.";

const NETWORK_OFFLINE_ERROR_MESSAGE =
  'Could not reach ShotCoach servers. Please check your internet connection and try again.';

const SERVER_BUSY_ERROR_MESSAGE =
  'ShotCoach servers are busy right now. Please wait a moment and try again.';

export function toUserMessage(error: unknown): string {
  const debugMessage = toDebugMessage(error);
  const baseMessage = resolveAnalysisBaseMessage(error);
  return appendDebug(baseMessage, debugMessage);
}

export function toGuideImageMessage(error: unknown): string {
  const debugMessage = toDebugMessage(error);
  const baseMessage = resolveGenerationBaseMessage(error);
  return appendDebug(baseMessage, debugMessage);
}

export function toSafeActionMessage(
  error: unknown,
  fallbackMessage: string,
  allowedUserMessages: readonly string[] = []
): string {
  const debugMessage = toDebugMessage(error);
  const rawMessage = error instanceof Error ? error.message.trim() : '';
  const baseMessage =
    rawMessage && allowedUserMessages.includes(rawMessage) ? rawMessage : fallbackMessage;
  return appendDebug(baseMessage, debugMessage);
}

export function shouldShowDebugErrors(): boolean {
  return (
    process.env.EXPO_PUBLIC_DEBUG_ERRORS === '1' ||
    (typeof __DEV__ !== 'undefined' && __DEV__)
  );
}

function resolveAnalysisBaseMessage(error: unknown): string {
  if (isTimeoutError(error)) {
    return 'Analysis took longer than expected. Your photo is untouched and ready to retry.';
  }

  if (isNetworkOfflineError(error)) {
    return NETWORK_OFFLINE_ERROR_MESSAGE;
  }

  if (isServerBusyError(error)) {
    return SERVER_BUSY_ERROR_MESSAGE;
  }

  return DEFAULT_ANALYSIS_ERROR_MESSAGE;
}

function resolveGenerationBaseMessage(error: unknown): string {
  if (isTimeoutError(error)) {
    return 'AI image generation took longer than expected. Please try again.';
  }

  if (isNetworkOfflineError(error)) {
    return NETWORK_OFFLINE_ERROR_MESSAGE;
  }

  if (isServerBusyError(error)) {
    return SERVER_BUSY_ERROR_MESSAGE;
  }

  return DEFAULT_GENERATION_ERROR_MESSAGE;
}

function isTimeoutError(error: unknown): boolean {
  if (error instanceof AppError && error.code === 'TIMEOUT') {
    return true;
  }

  if (error instanceof Error) {
    if (error.name === 'AbortError') {
      return true;
    }

    return /timed?\s*out/i.test(error.message);
  }

  return false;
}

function isNetworkOfflineError(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false;
  }

  return /network request failed|failed to fetch|network error/i.test(error.message);
}

function isServerBusyError(error: unknown): boolean {
  if (!error || typeof error !== 'object' || !('status' in error)) {
    return false;
  }

  const status = (error as { status?: unknown }).status;
  return status === 429 || status === 503;
}

function appendDebug(message: string, debugMessage: string): string {
  if (!shouldShowDebugErrors() || !debugMessage || debugMessage === message) {
    return message;
  }

  return `${message}\n\n[Debug] ${debugMessage}`;
}

function toDebugMessage(error: unknown): string {
  if (error instanceof Error) {
    return truncate(error.message, 500);
  }

  if (typeof error === 'string') {
    return truncate(error, 500);
  }

  try {
    return truncate(JSON.stringify(error), 500);
  } catch {
    return '';
  }
}

function truncate(value: string, maxLength: number): string {
  if (value.length <= maxLength) {
    return value;
  }

  return `${value.slice(0, maxLength)}...`;
}
