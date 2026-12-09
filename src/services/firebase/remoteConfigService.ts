import {
  fetchAndActivate,
  getRemoteConfig,
  getValue,
  setConfigSettings,
  setDefaults
} from '@react-native-firebase/remote-config';

import { type OnboardingVariant } from '../storage/onboardingStorage';

export const REMOTE_CONFIG_KEYS = {
  ONBOARDING_VERSION: 'onboarding_version'
} as const;

export type OnboardingVersion = 1 | 2;

export const DEFAULT_ONBOARDING_VERSION: OnboardingVersion = 2;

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
          [REMOTE_CONFIG_KEYS.ONBOARDING_VERSION]: DEFAULT_ONBOARDING_VERSION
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
}

export const RemoteConfigService = new RemoteConfigManager();
