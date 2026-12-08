import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

import { isDebugUsageEnvironment } from '../user/usageLimits';

export type ApiEnvironment = 'production' | 'staging' | 'test';

export const API_ENVIRONMENTS: readonly ApiEnvironment[] = ['production', 'staging', 'test'] as const;

export const API_ENVIRONMENT_LABELS: Record<ApiEnvironment, string> = {
  production: 'Production',
  staging: 'Staging',
  test: 'Test (Local)'
};

const API_ENV_OVERRIDE_KEY = '@shotcoach/api_environment_override';
const PRODUCTION_DEFAULT_URL = 'https://shotcoachai-backend.vercel.app';
const STAGING_DEFAULT_URL = 'https://shotcoachai-backend-staging.vercel.app';

export interface ApiEnvironmentState {
  environment: ApiEnvironment;
  baseUrl: string;
  isOverride: boolean;
}

type Listener = (state: ApiEnvironmentState) => void;

let runtimeOverride: ApiEnvironment | null = null;
const listeners = new Set<Listener>();

function normalizeBaseUrl(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

function getDefaultTestUrl(): string {
  return Platform.OS === 'android' ? 'http://10.0.2.2:3000' : 'http://localhost:3000';
}

export function parseApiEnvironment(raw?: string | null): ApiEnvironment | null {
  if (!raw) return null;
  const normalized = raw.trim().toLowerCase();
  if (normalized === 'production' || normalized === 'prod') return 'production';
  if (normalized === 'staging' || normalized === 'stage') return 'staging';
  if (normalized === 'test' || normalized === 'local' || normalized === 'dev') return 'test';
  return null;
}

export function getConfiguredApiEnvironment(): ApiEnvironment {
  return parseApiEnvironment(process.env.EXPO_PUBLIC_SHOTCOACH_API_ENV) ?? 'production';
}

export function getApiUrlForEnvironment(environment: ApiEnvironment): string {
  if (environment === 'production') {
    const raw = process.env.EXPO_PUBLIC_SHOTCOACH_API_URL_PRODUCTION?.trim();
    return normalizeBaseUrl(raw || PRODUCTION_DEFAULT_URL);
  }
  if (environment === 'staging') {
    const raw = process.env.EXPO_PUBLIC_SHOTCOACH_API_URL_STAGING?.trim();
    return normalizeBaseUrl(raw || STAGING_DEFAULT_URL);
  }
  const raw = process.env.EXPO_PUBLIC_SHOTCOACH_API_URL_TEST?.trim();
  return normalizeBaseUrl(raw || getDefaultTestUrl());
}

export function getActiveApiEnvironment(): ApiEnvironment {
  if (isDebugUsageEnvironment() && runtimeOverride) {
    return runtimeOverride;
  }
  return getConfiguredApiEnvironment();
}

export function getActiveApiBaseUrl(): string {
  if (isDebugUsageEnvironment() && runtimeOverride) {
    return getApiUrlForEnvironment(runtimeOverride);
  }

  if (parseApiEnvironment(process.env.EXPO_PUBLIC_SHOTCOACH_API_ENV)) {
    return getApiUrlForEnvironment(getConfiguredApiEnvironment());
  }

  const legacyUrl = process.env.EXPO_PUBLIC_SHOTCOACH_API_URL?.trim();
  if (legacyUrl) {
    return normalizeBaseUrl(legacyUrl);
  }

  return getApiUrlForEnvironment('production');
}

export function getApiEnvironmentState(): ApiEnvironmentState {
  const environment = getActiveApiEnvironment();
  return {
    environment,
    baseUrl: getActiveApiBaseUrl(),
    isOverride: Boolean(isDebugUsageEnvironment() && runtimeOverride)
  };
}

function notifyListeners(): void {
  const snapshot = getApiEnvironmentState();
  listeners.forEach(listener => listener(snapshot));
}

export function subscribeApiEnvironment(listener: Listener): () => void {
  listeners.add(listener);
  listener(getApiEnvironmentState());
  return () => {
    listeners.delete(listener);
  };
}

export async function hydrateApiEnvironment(): Promise<ApiEnvironment> {
  if (!isDebugUsageEnvironment()) {
    return getConfiguredApiEnvironment();
  }

  try {
    const stored = await AsyncStorage.getItem(API_ENV_OVERRIDE_KEY);
    runtimeOverride = parseApiEnvironment(stored);
  } catch {
    runtimeOverride = null;
  }

  notifyListeners();
  return getActiveApiEnvironment();
}

export async function setRuntimeApiEnvironment(env: ApiEnvironment | null): Promise<ApiEnvironment> {
  if (!isDebugUsageEnvironment()) {
    return getConfiguredApiEnvironment();
  }

  runtimeOverride = env;
  try {
    if (env) {
      await AsyncStorage.setItem(API_ENV_OVERRIDE_KEY, env);
    } else {
      await AsyncStorage.removeItem(API_ENV_OVERRIDE_KEY);
    }
  } catch {
    // Keep runtime override in memory even if AsyncStorage write fails.
  }

  notifyListeners();
  const active = getActiveApiEnvironment();
  console.log('[ShotCoach][API] Switched backend environment ->', {
    environment: active,
    baseUrl: getActiveApiBaseUrl()
  });
  return active;
}
