import {
  fetchAndActivate,
  getRemoteConfig,
  getValue,
  setConfigSettings,
  setDefaults
} from '@react-native-firebase/remote-config';

import {
  normalizePurchaseProductId,
  type PurchaseProductId,
  purchaseProductIds
} from '../purchase/PurchaseService';
import { type OnboardingVariant } from '../storage/onboardingStorage';

export const REMOTE_CONFIG_KEYS = {
  ONBOARDING_VERSION: 'onboarding_version',
  PAYWALL_CONFIG: 'paywall_config',
  FILM_RECIPE_ENGINE: 'film_recipe_engine',
  ADS_CONFIG: 'ads_config'
} as const;

export type OnboardingVersion = 1 | 2;

export const DEFAULT_ONBOARDING_VERSION: OnboardingVersion = 2;

export type FilmRecipeEngineMode = 'local' | 'ai';

export const DEFAULT_FILM_RECIPE_ENGINE: FilmRecipeEngineMode = 'local';

export type PaywallRemoteConfigType = 'direct' | 'store' | (string & {});

export interface PaywallRemoteConfig {
  name: string;
  trackingName: string;
  items: string[];
  type: PaywallRemoteConfigType;
  enabled: boolean;
}

export const DEFAULT_PAYWALL_CONFIG: PaywallRemoteConfig = {
  name: 'default',
  trackingName: 'default',
  items: ['weekly1', 'monthlytrial1', 'lifetime1'],
  type: 'direct',
  enabled: true
};

export interface AdsRemoteConfig {
  cooldownSec: number;
  sessionGraceSec: number;
  postPaywallGraceSec: number;
  postRatingGraceSec: number;
  blockFirstSession: boolean;
  poseEntryMinCount: number;
}

export const DEFAULT_ADS_CONFIG: AdsRemoteConfig = {
  cooldownSec: 45,
  sessionGraceSec: 30,
  postPaywallGraceSec: 30,
  postRatingGraceSec: 45,
  blockFirstSession: false,
  poseEntryMinCount: 1
};

function resolveNonNegativeNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : fallback;
}

export function parseAdsConfig(raw: string): AdsRemoteConfig {
  const trimmed = raw.trim();
  if (!trimmed) {
    return DEFAULT_ADS_CONFIG;
  }

  try {
    const parsed: unknown = JSON.parse(trimmed);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return DEFAULT_ADS_CONFIG;
    }

    const record = parsed as Record<string, unknown>;
    const rawPoseMin = resolveNonNegativeNumber(
      record.poseEntryMinCount,
      DEFAULT_ADS_CONFIG.poseEntryMinCount
    );

    return {
      cooldownSec: resolveNonNegativeNumber(record.cooldownSec, DEFAULT_ADS_CONFIG.cooldownSec),
      sessionGraceSec: resolveNonNegativeNumber(
        record.sessionGraceSec,
        DEFAULT_ADS_CONFIG.sessionGraceSec
      ),
      postPaywallGraceSec: resolveNonNegativeNumber(
        record.postPaywallGraceSec,
        DEFAULT_ADS_CONFIG.postPaywallGraceSec
      ),
      postRatingGraceSec: resolveNonNegativeNumber(
        record.postRatingGraceSec,
        DEFAULT_ADS_CONFIG.postRatingGraceSec
      ),
      blockFirstSession:
        typeof record.blockFirstSession === 'boolean'
          ? record.blockFirstSession
          : DEFAULT_ADS_CONFIG.blockFirstSession,
      poseEntryMinCount: Math.max(1, Math.floor(rawPoseMin))
    };
  } catch {
    return DEFAULT_ADS_CONFIG;
  }
}

function normalizePaywallConfigObject(candidate: unknown): PaywallRemoteConfig | null {
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
    return null;
  }

  const record = candidate as Record<string, unknown>;
  if (record.enabled === false) {
    return null;
  }

  if (!Array.isArray(record.items)) {
    return null;
  }

  const seen = new Set<string>();
  const items: string[] = [];
  for (const rawItem of record.items) {
    if (typeof rawItem !== 'string') continue;
    const trimmed = rawItem.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    items.push(trimmed);
  }

  if (items.length === 0) {
    return null;
  }

  const name =
    typeof record.name === 'string' && record.name.trim()
      ? record.name.trim()
      : DEFAULT_PAYWALL_CONFIG.name;
  const trackingName =
    typeof record.trackingName === 'string' && record.trackingName.trim()
      ? record.trackingName.trim()
      : name;
  const type =
    typeof record.type === 'string' && record.type.trim()
      ? record.type.trim()
      : DEFAULT_PAYWALL_CONFIG.type;

  return {
    name,
    trackingName,
    items,
    type,
    enabled: true
  };
}

export function parsePaywallConfig(raw: string): PaywallRemoteConfig {
  const trimmed = raw.trim();
  if (!trimmed) {
    return DEFAULT_PAYWALL_CONFIG;
  }

  try {
    const parsed: unknown = JSON.parse(trimmed);
    if (Array.isArray(parsed)) {
      for (const entry of parsed) {
        const normalized = normalizePaywallConfigObject(entry);
        if (normalized) {
          return normalized;
        }
      }
      return DEFAULT_PAYWALL_CONFIG;
    }

    return normalizePaywallConfigObject(parsed) ?? DEFAULT_PAYWALL_CONFIG;
  } catch {
    return DEFAULT_PAYWALL_CONFIG;
  }
}

const REMOTE_CONFIG_FETCH_TIMEOUT_MS = 3_200;

let remoteConfigInstance: ReturnType<typeof getRemoteConfig> | null = null;

try {
  remoteConfigInstance = getRemoteConfig();
} catch (error) {
  console.warn('[Firebase][RemoteConfig] not available:', error);
}

class RemoteConfigManager {
  private configured = false;
  private readyPromise: Promise<void> | null = null;

  async ensureReady(options?: { forceFetch?: boolean }): Promise<void> {
    if (!remoteConfigInstance) {
      return;
    }

    if (this.readyPromise && !options?.forceFetch) {
      return this.readyPromise;
    }

    const instance = remoteConfigInstance;
    const run = async () => {
      if (!this.configured) {
        await setConfigSettings(instance, {
          minimumFetchIntervalMillis: __DEV__ ? 0 : 3_600_000,
          fetchTimeMillis: 3_000
        });
        await setDefaults(instance, {
          [REMOTE_CONFIG_KEYS.ONBOARDING_VERSION]: DEFAULT_ONBOARDING_VERSION,
          [REMOTE_CONFIG_KEYS.PAYWALL_CONFIG]: JSON.stringify(DEFAULT_PAYWALL_CONFIG),
          [REMOTE_CONFIG_KEYS.FILM_RECIPE_ENGINE]: DEFAULT_FILM_RECIPE_ENGINE,
          [REMOTE_CONFIG_KEYS.ADS_CONFIG]: JSON.stringify(DEFAULT_ADS_CONFIG)
        });
        this.configured = true;
      }

      let timeoutId: ReturnType<typeof setTimeout> | null = null;
      try {
        await Promise.race([
          fetchAndActivate(instance),
          new Promise<boolean>(resolve => {
            timeoutId = setTimeout(() => resolve(false), REMOTE_CONFIG_FETCH_TIMEOUT_MS);
          })
        ]);
      } catch (error) {
        console.warn('[Firebase][RemoteConfig] fetchAndActivate failed:', error);
      } finally {
        if (timeoutId) {
          clearTimeout(timeoutId);
        }
      }
    };

    const promise = run();
    this.readyPromise = promise;
    try {
      await promise;
    } finally {
      if (this.readyPromise === promise) {
        this.readyPromise = null;
      }
    }
  }

  getOnboardingVersion(): OnboardingVersion {
    if (!remoteConfigInstance) {
      return DEFAULT_ONBOARDING_VERSION;
    }

    try {
      const value = getValue(remoteConfigInstance, REMOTE_CONFIG_KEYS.ONBOARDING_VERSION).asNumber();
      return value === 1 ? 1 : DEFAULT_ONBOARDING_VERSION;
    } catch {
      return DEFAULT_ONBOARDING_VERSION;
    }
  }

  getOnboardingVariant(): OnboardingVariant {
    return this.getOnboardingVersion() === 1 ? 'classic' : 'viewfinder_b03';
  }

  getPaywallConfig(): PaywallRemoteConfig {
    if (!remoteConfigInstance) {
      return DEFAULT_PAYWALL_CONFIG;
    }

    try {
      const raw = getValue(remoteConfigInstance, REMOTE_CONFIG_KEYS.PAYWALL_CONFIG).asString();
      return parsePaywallConfig(raw);
    } catch {
      return DEFAULT_PAYWALL_CONFIG;
    }
  }

  getPaywallProductIds(): PurchaseProductId[] {
    const config = this.getPaywallConfig();
    const seen = new Set<string>();
    const resolved: PurchaseProductId[] = [];

    for (const rawItem of config.items) {
      const normalized = normalizePurchaseProductId(rawItem);
      if (!normalized || seen.has(normalized)) continue;
      seen.add(normalized);
      resolved.push(normalized);
    }

    return resolved.length > 0 ? resolved : purchaseProductIds;
  }

  getFilmRecipeEngineMode(): FilmRecipeEngineMode {
    if (!remoteConfigInstance) {
      return DEFAULT_FILM_RECIPE_ENGINE;
    }

    try {
      const value = getValue(remoteConfigInstance, REMOTE_CONFIG_KEYS.FILM_RECIPE_ENGINE)
        .asString()
        .trim()
        .toLowerCase();
      return value === 'ai' ? 'ai' : 'local';
    } catch {
      return DEFAULT_FILM_RECIPE_ENGINE;
    }
  }

  getAdsConfig(): AdsRemoteConfig {
    if (!remoteConfigInstance) {
      return DEFAULT_ADS_CONFIG;
    }

    try {
      const raw = getValue(remoteConfigInstance, REMOTE_CONFIG_KEYS.ADS_CONFIG).asString();
      return parseAdsConfig(raw);
    } catch {
      return DEFAULT_ADS_CONFIG;
    }
  }
}

export const RemoteConfigService = new RemoteConfigManager();
