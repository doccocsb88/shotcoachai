import {
  type ConsentSettings,
  getAnalytics,
  logEvent as firebaseLogEvent,
  logScreenView as firebaseLogScreenView,
  setConsent as firebaseSetConsent,
  setUserId as firebaseSetUserId,
  setUserProperties as firebaseSetUserProperties
} from '@react-native-firebase/analytics';

import { RESERVED_GA4_EVENTS } from './trackingConfig';
import { TrackingScreenName, UserPropertyMap } from './trackingTypes';

type ScalarParam = string | number;
export type AnalyticsItem = {
  item_id?: string;
  item_name?: string;
  item_category?: string;
  item_variant?: string;
  price?: number;
  quantity?: number;
};
type AnalyticsParams = Record<string, ScalarParam | AnalyticsItem[] | undefined>;

const MAX_EVENT_PARAMS = 25;

let analytics: ReturnType<typeof getAnalytics> | null = null;
try {
  analytics = getAnalytics();
} catch (e) {
  console.warn('[Firebase] Analytics not available:', e);
}

let lastTrackedScreen: TrackingScreenName | null = null;
const lastUserProperties: Record<string, string | null> = {};

function sanitizeKey(key: string): string {
  return key.replace(/[^a-zA-Z0-9_]/g, '_').slice(0, 40);
}

export function sanitizeScalarParams(
  params?: Record<string, unknown>
): Record<string, ScalarParam> | undefined {
  if (!params) return undefined;

  const sanitized: Record<string, ScalarParam> = {};
  let count = 0;
  for (const [rawKey, value] of Object.entries(params)) {
    if (count >= MAX_EVENT_PARAMS) break;
    if (value === undefined || value === null || Array.isArray(value)) continue;
    const key = sanitizeKey(rawKey);
    if (!key) continue;

    if (typeof value === 'number') {
      if (!Number.isFinite(value)) continue;
      sanitized[key] = value;
      count += 1;
      continue;
    }
    if (typeof value === 'boolean') {
      sanitized[key] = value ? 1 : 0;
      count += 1;
      continue;
    }
    const text = String(value).trim();
    if (!text) continue;
    sanitized[key] = text.slice(0, 100);
    count += 1;
  }

  return Object.keys(sanitized).length > 0 ? sanitized : undefined;
}

function sanitizeItems(items: AnalyticsItem[]): AnalyticsItem[] {
  return items.slice(0, 10).map(item => ({
    ...(item.item_id ? { item_id: String(item.item_id).slice(0, 100) } : {}),
    ...(item.item_name ? { item_name: String(item.item_name).slice(0, 100) } : {}),
    ...(item.item_category ? { item_category: String(item.item_category).slice(0, 100) } : {}),
    ...(item.item_variant ? { item_variant: String(item.item_variant).slice(0, 100) } : {}),
    ...(typeof item.price === 'number' && Number.isFinite(item.price) ? { price: item.price } : {}),
    ...(typeof item.quantity === 'number' && Number.isFinite(item.quantity)
      ? { quantity: item.quantity }
      : {})
  }));
}

export async function trackEvent(name: string, params?: Record<string, unknown>) {
  if (!analytics) return;
  if (RESERVED_GA4_EVENTS.has(name)) {
    if (__DEV__) {
      console.warn(`[Tracking] Blocked reserved GA4 event name: "${name}"`);
    }
    return;
  }
  try {
    const safeName = sanitizeKey(name);
    await firebaseLogEvent(analytics, safeName, sanitizeScalarParams(params));
  } catch (e) {
    console.warn('[Firebase] trackEvent failed:', e);
  }
}

export async function trackCommerceEvent(name: string, params?: Record<string, unknown>) {
  if (!analytics) return;
  if (RESERVED_GA4_EVENTS.has(name)) {
    if (__DEV__) {
      console.warn(`[Tracking] Blocked reserved GA4 event name: "${name}"`);
    }
    return;
  }
  try {
    const payload: AnalyticsParams = {};
    let count = 0;
    for (const [rawKey, value] of Object.entries(params ?? {})) {
      if (count >= MAX_EVENT_PARAMS) break;
      if (value === undefined || value === null) continue;
      const key = sanitizeKey(rawKey);
      if (!key) continue;

      if (key === 'items' && Array.isArray(value)) {
        payload.items = sanitizeItems(value as AnalyticsItem[]);
        count += 1;
        continue;
      }
      if (typeof value === 'number') {
        if (!Number.isFinite(value)) continue;
        payload[key] = value;
        count += 1;
        continue;
      }
      if (typeof value === 'boolean') {
        payload[key] = value ? 1 : 0;
        count += 1;
        continue;
      }
      const text = String(value).trim();
      if (!text) continue;
      payload[key] = text.slice(0, 100);
      count += 1;
    }

    await firebaseLogEvent(analytics, sanitizeKey(name), payload);
  } catch (e) {
    console.warn('[Firebase] trackCommerceEvent failed:', e);
  }
}

export async function trackScreenView(screenName: TrackingScreenName) {
  if (!analytics) return;
  if (lastTrackedScreen === screenName) return;
  lastTrackedScreen = screenName;
  try {
    await firebaseLogScreenView(analytics, {
      screen_name: screenName,
      screen_class: screenName
    });
  } catch (e) {
    console.warn('[Firebase] trackScreenView failed:', e);
  }
}

export async function setTrackingUserId(userId: string | null) {
  if (!analytics) return;
  try {
    await firebaseSetUserId(analytics, userId);
  } catch (e) {
    console.warn('[Firebase] setTrackingUserId failed:', e);
  }
}

export async function setTrackingUserProperties(properties: UserPropertyMap) {
  if (!analytics) return;
  const changed: Record<string, string | null> = {};

  for (const [rawKey, rawValue] of Object.entries(properties)) {
    const key = sanitizeKey(rawKey);
    if (!key) continue;
    const normalized =
      rawValue === undefined || rawValue === null ? null : String(rawValue).slice(0, 36);
    if (lastUserProperties[key] === normalized) continue;
    lastUserProperties[key] = normalized;
    changed[key] = normalized;
  }

  if (Object.keys(changed).length === 0) return;

  try {
    await firebaseSetUserProperties(analytics, changed);
  } catch (e) {
    console.warn('[Firebase] setTrackingUserProperties failed:', e);
  }
}

export async function setTrackingConsent(consentSettings: ConsentSettings): Promise<void> {
  if (!analytics) return;
  try {
    await firebaseSetConsent(analytics, consentSettings);
  } catch (e) {
    console.warn('[Firebase] setTrackingConsent failed:', e);
  }
}
