import { t } from '../../i18n';

export class AppError extends Error {
  code: string;

  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

const SAFE_MEDIA_MESSAGE_KEYS = {
  'Photo library permission was denied.': 'errors.photoLibraryDenied',
  'Sharing is not available on this device.': 'errors.sharingUnavailable'
} as const;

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
  const isAllowed = Boolean(rawMessage && allowedUserMessages.includes(rawMessage));
  const translatedAllowed =
    isAllowed && rawMessage in SAFE_MEDIA_MESSAGE_KEYS
      ? t(SAFE_MEDIA_MESSAGE_KEYS[rawMessage as keyof typeof SAFE_MEDIA_MESSAGE_KEYS])
      : rawMessage;
  const baseMessage = isAllowed ? translatedAllowed : fallbackMessage;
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
    return t('errors.analysisTimeout');
  }

  if (isNetworkOfflineError(error)) {
    return t('errors.networkOffline');
  }

  if (isServerBusyError(error)) {
    return t('errors.serverBusy');
  }

  return t('errors.analysisDefault');
}

function resolveGenerationBaseMessage(error: unknown): string {
  if (isTimeoutError(error)) {
    return t('errors.generationTimeout');
  }

  if (isNetworkOfflineError(error)) {
    return t('errors.networkOffline');
  }

  if (isServerBusyError(error)) {
    return t('errors.serverBusy');
  }

  return t('errors.generationDefault');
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
