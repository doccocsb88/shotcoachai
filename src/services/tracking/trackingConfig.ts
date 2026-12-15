import { Platform } from 'react-native';

import { AppError } from '../errors/appError';

/**
 * Controls whether the client emits GA4's standard `purchase` ecommerce event for
 * paid (non-free-trial) transactions.
 *
 * Set `EXPO_PUBLIC_GA4_EMIT_PURCHASE_ANDROID=0` once Google Play Console ↔ Firebase/GA4
 * auto-linking is active so Android revenue is not double-counted alongside GA4's
 * automatic `in_app_purchase` event, while keeping iOS client `purchase` independent.
 * `EXPO_PUBLIC_GA4_EMIT_PURCHASE_IOS` and `EXPO_PUBLIC_GA4_EMIT_PURCHASE` are also
 * supported. `billing_purchase_success` and `start_trial` always fire so
 * `paywall_source` funnel breakdowns remain intact.
 */
const androidEmitPurchaseFlag = process.env.EXPO_PUBLIC_GA4_EMIT_PURCHASE_ANDROID;
const iosEmitPurchaseFlag = process.env.EXPO_PUBLIC_GA4_EMIT_PURCHASE_IOS;
const globalEmitPurchaseFlag = process.env.EXPO_PUBLIC_GA4_EMIT_PURCHASE;
const platformEmitPurchaseFlag =
  Platform.OS === 'android' ? androidEmitPurchaseFlag : iosEmitPurchaseFlag;

export const EMIT_STANDARD_GA4_PURCHASE_EVENT =
  (platformEmitPurchaseFlag ?? globalEmitPurchaseFlag) !== '0';

/**
 * Reserved / automatically-collected GA4 event names that must never be logged
 * manually as custom events.
 */
export const RESERVED_GA4_EVENTS = new Set<string>([
  'app_open',
  'first_open',
  'session_start',
  'screen_view',
  'in_app_purchase',
  'app_remove',
  'app_update',
  'os_update',
  'user_engagement'
]);

/**
 * Maps arbitrary JS/API/native errors to a finite, low-cardinality GA4 `error_code`.
 */
export function normalizeErrorCode(error: unknown): string {
  if (error instanceof AppError && error.code) {
    const code = error.code.toLowerCase();
    if (code === 'timeout') return 'timeout';
    if (code.includes('appcheck') || code.includes('app_check')) return 'app_check_failed';
    if (code.includes('auth')) return 'unauthorized';
    return code.slice(0, 40);
  }

  if (error && typeof error === 'object') {
    const status = (error as { status?: unknown }).status;
    if (typeof status === 'number') {
      if (status === 0) return 'aborted';
      if (status === 401 || status === 403) return 'unauthorized';
      if (status === 429) return 'rate_limited';
      if (status >= 500) return 'server_busy';
      if (status >= 400) return 'client_error';
    }

    const rawCode = (error as { code?: unknown }).code;
    if (typeof rawCode === 'string' && rawCode.trim()) {
      const normalized = rawCode.trim().toLowerCase();
      if (normalized.startsWith('googlemobileads/')) {
        const suffix = normalized.slice('googlemobileads/'.length).replace(/[^a-z0-9]+/g, '_');
        if (suffix === 'network_error') return 'network_offline';
        if (suffix === 'no_fill') return 'ad_no_fill';
        if (suffix === 'internal_error') return 'ad_internal_error';
        if (suffix === 'invalid_request') return 'ad_invalid_request';
        if (suffix === 'app_id_missing') return 'ad_app_id_missing';
        return `ad_${suffix}`.slice(0, 40);
      }
    }
  }

  const message =
    error instanceof Error
      ? error.message.toLowerCase()
      : typeof error === 'string'
        ? error.toLowerCase()
        : '';

  if (!message) return 'unknown_error';
  if (error instanceof Error && error.name === 'AbortError') return 'aborted';
  if (message.includes('aborted') || message.includes('cancel')) return 'aborted';
  if (/timed?\s*out/.test(message) || message.includes('taking too long')) return 'timeout';
  if (
    message.includes('network request failed') ||
    message.includes('failed to fetch') ||
    message.includes('network error') ||
    message.includes('offline')
  ) {
    return 'network_offline';
  }
  if (message.includes('app check') || message.includes('appcheck')) return 'app_check_failed';
  if (message.includes('permission')) return 'permission_denied';
  if (message.includes('parse') || message.includes('json') || message.includes('invalid')) {
    return 'invalid_response';
  }
  if (message.includes('busy') || message.includes('503') || message.includes('429')) {
    return 'server_busy';
  }

  return 'unknown_error';
}
