import {
  fetchAndActivate,
  getRemoteConfig,
  getValue,
  setConfigSettings,
  setDefaults
} from '@react-native-firebase/remote-config';

import {
  ALL_ADS_PLACEMENT_IDS,
  type AdsPlacementConfig,
  type AdsPlacementId,
  cloneDefaultAdsPlacements,
  DEFAULT_ADS_PLACEMENTS
} from '../ads/adsPlacements';
import {
  normalizePurchaseProductId,
  type PurchaseProductId,
  purchaseProductIds
} from '../purchase/PurchaseService';
import { type OnboardingVariant } from '../storage/onboardingStorage';

export const REMOTE_CONFIG_KEYS = {
  ONBOARDING_VERSION: 'onboarding_version',
  PAYWALL_CONFIG: 'paywall_configV2',
  FILM_RECIPE_ENGINE: 'film_recipe_engine',
  ADS_CONFIG: 'ads_config',
  LOCK_CONFIG: 'lock_config'
} as const;

export type OnboardingVersion = 1 | 2 | 3 | 4;

export const DEFAULT_ONBOARDING_VERSION: OnboardingVersion = 2;

export type FilmRecipeEngineMode = 'local' | 'ai';

export const DEFAULT_FILM_RECIPE_ENGINE: FilmRecipeEngineMode = 'local';

export type PaywallRemoteConfigType = 'direct' | 'store' | (string & {});

export type PaywallDesignVariant = 'v1' | 'v2';

export const DEFAULT_PAYWALL_DESIGN: PaywallDesignVariant = 'v2';

export interface PaywallRemoteConfig {
  name: string;
  trackingName: string;
  items: string[];
  type: PaywallRemoteConfigType;
  design: PaywallDesignVariant;
  enabled: boolean;
}

export const DEFAULT_PAYWALL_CONFIG: PaywallRemoteConfig = {
  name: 'default',
  trackingName: 'default',
  items: ['yearly1', 'monthly2', 'weekly2'],
  type: 'direct',
  design: DEFAULT_PAYWALL_DESIGN,
  enabled: true
};

export interface AdsRemoteConfig {
  enabled: boolean;
  cooldownSec: number;
  sessionGraceSec: number;
  postPaywallGraceSec: number;
  postRatingGraceSec: number;
  blockFirstSession: boolean;
  maxPerSession: number;
  placements: Record<AdsPlacementId, AdsPlacementConfig>;
}

export const DEFAULT_ADS_CONFIG: AdsRemoteConfig = {
  enabled: true,
  cooldownSec: 45,
  sessionGraceSec: 20,
  postPaywallGraceSec: 30,
  postRatingGraceSec: 45,
  blockFirstSession: false,
  maxPerSession: 12,
  placements: cloneDefaultAdsPlacements()
};

export type CreditResetPeriod = 'none' | 'daily';
export type NonAiPoolMode = 'shared' | 'separate';
export type LocalFilmLockMode = 'all_with_credit' | 'premium_with_credit' | 'premium_locked';
export type PoseLockMode = 'all_with_credit' | 'premium_with_credit' | 'premium_locked' | 'free';

export interface LockRemoteConfig {
  ai: {
    limit: number;
    resetPeriod: CreditResetPeriod;
    lockExtraCoachDirections: boolean;
  };
  nonAi: {
    poolMode: NonAiPoolMode;
    limit: number;
    resetPeriod: CreditResetPeriod;
    film: {
      enabled: boolean;
      limit: number;
      mode: LocalFilmLockMode;
      freeRecipeCount: number;
    };
    pose: {
      enabled: boolean;
      limit: number;
      mode: PoseLockMode;
      freePosesPerCollection: number;
    };
  };
}

export const DEFAULT_LOCK_CONFIG: LockRemoteConfig = {
  ai: {
    limit: 2,
    resetPeriod: 'none',
    lockExtraCoachDirections: true
  },
  nonAi: {
    poolMode: 'separate',
    limit: 4,
    resetPeriod: 'daily',
    film: {
      enabled: true,
      limit: 2,
      mode: 'premium_locked',
      freeRecipeCount: 2
    },
    pose: {
      enabled: true,
      limit: 2,
      mode: 'premium_locked',
      freePosesPerCollection: 1
    }
  }
};

function resolveNonNegativeNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : fallback;
}

function resolveBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function resolvePositiveInt(value: unknown, fallback: number): number {
  return Math.max(1, Math.floor(resolveNonNegativeNumber(value, fallback)));
}

function resolveNonNegativeInt(value: unknown, fallback: number): number {
  return Math.max(0, Math.floor(resolveNonNegativeNumber(value, fallback)));
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export function parseAdsConfig(raw: string): AdsRemoteConfig {
  const trimmed = raw.trim();
  if (!trimmed) {
    return {
      ...DEFAULT_ADS_CONFIG,
      placements: cloneDefaultAdsPlacements()
    };
  }

  try {
    const parsed: unknown = JSON.parse(trimmed);
    if (!isPlainRecord(parsed)) {
      return {
        ...DEFAULT_ADS_CONFIG,
        placements: cloneDefaultAdsPlacements()
      };
    }

    const placements = cloneDefaultAdsPlacements();
    const rawPlacements = isPlainRecord(parsed.placements) ? parsed.placements : null;

    if (rawPlacements) {
      for (const id of ALL_ADS_PLACEMENT_IDS) {
        const defaultCfg = DEFAULT_ADS_PLACEMENTS[id];
        const candidate = rawPlacements[id];
        if (typeof candidate === 'boolean') {
          placements[id] = { ...defaultCfg, enabled: candidate };
          continue;
        }
        if (isPlainRecord(candidate)) {
          const cooldownSec =
            typeof candidate.cooldownSec === 'number' &&
            Number.isFinite(candidate.cooldownSec) &&
            candidate.cooldownSec >= 0
              ? candidate.cooldownSec
              : undefined;
          placements[id] = {
            enabled: resolveBoolean(candidate.enabled, defaultCfg.enabled),
            minCount: resolvePositiveInt(candidate.minCount, defaultCfg.minCount),
            everyN: resolvePositiveInt(candidate.everyN, defaultCfg.everyN),
            ...(cooldownSec !== undefined ? { cooldownSec } : {})
          };
        }
      }
    }

    // Legacy fallback: support poseEntryMinCount if placements.pose_entry was not specified.
    if (
      (!rawPlacements || rawPlacements.pose_entry === undefined) &&
      typeof parsed.poseEntryMinCount === 'number' &&
      Number.isFinite(parsed.poseEntryMinCount) &&
      parsed.poseEntryMinCount >= 0
    ) {
      placements.pose_entry = {
        ...placements.pose_entry,
        minCount: Math.max(1, Math.floor(parsed.poseEntryMinCount))
      };
    }

    return {
      enabled: resolveBoolean(parsed.enabled, DEFAULT_ADS_CONFIG.enabled),
      cooldownSec: resolveNonNegativeNumber(parsed.cooldownSec, DEFAULT_ADS_CONFIG.cooldownSec),
      sessionGraceSec: resolveNonNegativeNumber(
        parsed.sessionGraceSec,
        DEFAULT_ADS_CONFIG.sessionGraceSec
      ),
      postPaywallGraceSec: resolveNonNegativeNumber(
        parsed.postPaywallGraceSec,
        DEFAULT_ADS_CONFIG.postPaywallGraceSec
      ),
      postRatingGraceSec: resolveNonNegativeNumber(
        parsed.postRatingGraceSec,
        DEFAULT_ADS_CONFIG.postRatingGraceSec
      ),
      blockFirstSession: resolveBoolean(
        parsed.blockFirstSession,
        DEFAULT_ADS_CONFIG.blockFirstSession
      ),
      maxPerSession: resolveNonNegativeInt(parsed.maxPerSession, DEFAULT_ADS_CONFIG.maxPerSession),
      placements
    };
  } catch (error) {
    console.warn('[Firebase][RemoteConfig] invalid ads_config JSON:', error);
    return {
      ...DEFAULT_ADS_CONFIG,
      placements: cloneDefaultAdsPlacements()
    };
  }
}

function resolveResetPeriod(value: unknown, fallback: CreditResetPeriod): CreditResetPeriod {
  return value === 'none' || value === 'daily' ? value : fallback;
}

function resolvePoolMode(value: unknown, fallback: NonAiPoolMode): NonAiPoolMode {
  return value === 'shared' || value === 'separate' ? value : fallback;
}

function resolveLocalFilmMode(value: unknown, fallback: LocalFilmLockMode): LocalFilmLockMode {
  return value === 'all_with_credit' ||
    value === 'premium_with_credit' ||
    value === 'premium_locked'
    ? value
    : fallback;
}

function resolvePoseMode(value: unknown, fallback: PoseLockMode): PoseLockMode {
  return value === 'all_with_credit' ||
    value === 'premium_with_credit' ||
    value === 'premium_locked' ||
    value === 'free'
    ? value
    : fallback;
}

export function parseLockConfig(raw: string): LockRemoteConfig {
  const trimmed = raw.trim();
  if (!trimmed) {
    return DEFAULT_LOCK_CONFIG;
  }

  try {
    const parsed: unknown = JSON.parse(trimmed);
    if (!isPlainRecord(parsed)) {
      return DEFAULT_LOCK_CONFIG;
    }

    const rawAi = isPlainRecord(parsed.ai) ? parsed.ai : {};
    const rawNonAi = isPlainRecord(parsed.nonAi) ? parsed.nonAi : {};
    const rawFilm = isPlainRecord(rawNonAi.film) ? rawNonAi.film : {};
    const rawPose = isPlainRecord(rawNonAi.pose) ? rawNonAi.pose : {};

    return {
      ai: {
        limit: resolveNonNegativeInt(rawAi.limit, DEFAULT_LOCK_CONFIG.ai.limit),
        resetPeriod: resolveResetPeriod(rawAi.resetPeriod, DEFAULT_LOCK_CONFIG.ai.resetPeriod),
        lockExtraCoachDirections: resolveBoolean(
          rawAi.lockExtraCoachDirections,
          DEFAULT_LOCK_CONFIG.ai.lockExtraCoachDirections
        )
      },
      nonAi: {
        poolMode: resolvePoolMode(rawNonAi.poolMode, DEFAULT_LOCK_CONFIG.nonAi.poolMode),
        limit: resolveNonNegativeInt(rawNonAi.limit, DEFAULT_LOCK_CONFIG.nonAi.limit),
        resetPeriod: resolveResetPeriod(
          rawNonAi.resetPeriod,
          DEFAULT_LOCK_CONFIG.nonAi.resetPeriod
        ),
        film: {
          enabled: resolveBoolean(rawFilm.enabled, DEFAULT_LOCK_CONFIG.nonAi.film.enabled),
          limit: resolveNonNegativeInt(rawFilm.limit, DEFAULT_LOCK_CONFIG.nonAi.film.limit),
          mode: resolveLocalFilmMode(rawFilm.mode, DEFAULT_LOCK_CONFIG.nonAi.film.mode),
          freeRecipeCount: resolveNonNegativeInt(
            rawFilm.freeRecipeCount,
            DEFAULT_LOCK_CONFIG.nonAi.film.freeRecipeCount
          )
        },
        pose: {
          enabled: resolveBoolean(rawPose.enabled, DEFAULT_LOCK_CONFIG.nonAi.pose.enabled),
          limit: resolveNonNegativeInt(rawPose.limit, DEFAULT_LOCK_CONFIG.nonAi.pose.limit),
          mode: resolvePoseMode(rawPose.mode, DEFAULT_LOCK_CONFIG.nonAi.pose.mode),
          freePosesPerCollection: resolveNonNegativeInt(
            rawPose.freePosesPerCollection,
            DEFAULT_LOCK_CONFIG.nonAi.pose.freePosesPerCollection
          )
        }
      }
    };
  } catch (error) {
    console.warn('[Firebase][RemoteConfig] invalid lock_config JSON:', error);
    return DEFAULT_LOCK_CONFIG;
  }
}

function resolvePaywallDesignField(raw: unknown): PaywallDesignVariant {
  if (raw === 1) return 'v1';
  if (raw === 2) return 'v2';
  if (typeof raw === 'string') {
    const normalized = raw.trim().toLowerCase();
    if (normalized === 'v1' || normalized === '1') return 'v1';
    if (normalized === 'v2' || normalized === '2') return 'v2';
  }
  return DEFAULT_PAYWALL_DESIGN;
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
  const design = resolvePaywallDesignField(record.design ?? record.variant ?? record.version);

  return {
    name,
    trackingName,
    items,
    type,
    design,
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
  } catch (error) {
    console.warn('[Firebase][RemoteConfig] invalid paywall_config JSON:', error);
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
  private hasCompletedInitialFetch = false;
  private activationGeneration = 0;
  private readyPromise: Promise<void> | null = null;
  private cachedPaywall: { gen: number; raw: string; value: PaywallRemoteConfig } | null = null;
  private cachedAds: { gen: number; raw: string; value: AdsRemoteConfig } | null = null;
  private cachedLock: { gen: number; raw: string; value: LockRemoteConfig } | null = null;

  private invalidateCaches(): void {
    this.activationGeneration += 1;
    this.cachedPaywall = null;
    this.cachedAds = null;
    this.cachedLock = null;
  }

  async ensureReady(options?: { forceFetch?: boolean }): Promise<void> {
    if (!remoteConfigInstance) {
      return;
    }

    if (options?.forceFetch) {
      this.hasCompletedInitialFetch = false;
    } else {
      if (this.readyPromise) {
        return this.readyPromise;
      }
      if (this.hasCompletedInitialFetch) {
        return;
      }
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
          [REMOTE_CONFIG_KEYS.ADS_CONFIG]: JSON.stringify(DEFAULT_ADS_CONFIG),
          [REMOTE_CONFIG_KEYS.LOCK_CONFIG]: JSON.stringify(DEFAULT_LOCK_CONFIG)
        });
        this.configured = true;
        this.invalidateCaches();
      }

      let timeoutId: ReturnType<typeof setTimeout> | null = null;
      try {
        const fetchTask = fetchAndActivate(instance).then(
          activated => {
            if (activated) {
              this.invalidateCaches();
            }
            return activated;
          },
          error => {
            console.warn('[Firebase][RemoteConfig] fetchAndActivate failed:', error);
            return false;
          }
        );
        await Promise.race([
          fetchTask,
          new Promise<boolean>(resolve => {
            timeoutId = setTimeout(() => resolve(false), REMOTE_CONFIG_FETCH_TIMEOUT_MS);
          })
        ]);
      } finally {
        if (timeoutId) {
          clearTimeout(timeoutId);
        }
        this.hasCompletedInitialFetch = true;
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
      return value === 1 || value === 3 || value === 4 ? value : DEFAULT_ONBOARDING_VERSION;
    } catch {
      return DEFAULT_ONBOARDING_VERSION;
    }
  }

  getOnboardingVariant(): OnboardingVariant {
    const version = this.getOnboardingVersion();
    if (version === 1) return 'classic';
    if (version === 4) return 'live_analysis';
    return version === 3 ? 'viewfinder_motion' : 'viewfinder_b03';
  }

  getPaywallConfig(): PaywallRemoteConfig {
    if (!remoteConfigInstance) {
      return DEFAULT_PAYWALL_CONFIG;
    }

    try {
      const raw = getValue(remoteConfigInstance, REMOTE_CONFIG_KEYS.PAYWALL_CONFIG).asString();
      if (this.cachedPaywall && this.cachedPaywall.gen === this.activationGeneration && this.cachedPaywall.raw === raw) {
        return this.cachedPaywall.value;
      }
      const value = parsePaywallConfig(raw);
      this.cachedPaywall = { gen: this.activationGeneration, raw, value };
      return value;
    } catch {
      return DEFAULT_PAYWALL_CONFIG;
    }
  }

  getPaywallDesign(): PaywallDesignVariant {
    return this.getPaywallConfig().design;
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
      if (this.cachedAds && this.cachedAds.gen === this.activationGeneration && this.cachedAds.raw === raw) {
        return this.cachedAds.value;
      }
      const value = parseAdsConfig(raw);
      this.cachedAds = { gen: this.activationGeneration, raw, value };
      return value;
    } catch {
      return DEFAULT_ADS_CONFIG;
    }
  }

  getLockConfig(): LockRemoteConfig {
    if (!remoteConfigInstance) {
      return DEFAULT_LOCK_CONFIG;
    }

    try {
      const raw = getValue(remoteConfigInstance, REMOTE_CONFIG_KEYS.LOCK_CONFIG).asString();
      if (this.cachedLock && this.cachedLock.gen === this.activationGeneration && this.cachedLock.raw === raw) {
        return this.cachedLock.value;
      }
      const value = parseLockConfig(raw);
      this.cachedLock = { gen: this.activationGeneration, raw, value };
      return value;
    } catch {
      return DEFAULT_LOCK_CONFIG;
    }
  }
}

export const RemoteConfigService = new RemoteConfigManager();
