import AsyncStorage from '@react-native-async-storage/async-storage';

import { isDebugUsageEnvironment } from '../user/usageLimits';

const ONBOARDING_KEY = '@shotcoach/onboarding_complete';
const ONBOARDING_VARIANT_KEY = '@shotcoach/onboarding_variant';

export type OnboardingVariant = 'live_analysis' | 'viewfinder_motion' | 'viewfinder_b03' | 'classic';

export const DEFAULT_ONBOARDING_VARIANT: OnboardingVariant = 'viewfinder_b03';

export async function getOnboardingComplete(): Promise<boolean> {
  try {
    const value = await AsyncStorage.getItem(ONBOARDING_KEY);
    return value === '1';
  } catch {
    return false;
  }
}

export async function setOnboardingComplete(): Promise<void> {
  await AsyncStorage.setItem(ONBOARDING_KEY, '1');
}

export async function clearOnboardingComplete(): Promise<void> {
  await AsyncStorage.removeItem(ONBOARDING_KEY);
}

export async function getOnboardingVariantOverride(): Promise<OnboardingVariant | null> {
  try {
    const value = await AsyncStorage.getItem(ONBOARDING_VARIANT_KEY);
    if (value === 'live_analysis' || value === 'viewfinder_motion' || value === 'viewfinder_b03' || value === 'classic') {
      return value;
    }
    return null;
  } catch {
    return null;
  }
}

export async function setOnboardingVariantOverride(variant: OnboardingVariant | null): Promise<void> {
  if (variant === null) {
    await AsyncStorage.removeItem(ONBOARDING_VARIANT_KEY);
    return;
  }
  await AsyncStorage.setItem(ONBOARDING_VARIANT_KEY, variant);
}

export async function resolveOnboardingVariant(
  remoteVariant: OnboardingVariant
): Promise<OnboardingVariant> {
  if (!isDebugUsageEnvironment()) {
    return remoteVariant;
  }
  return (await getOnboardingVariantOverride()) ?? remoteVariant;
}
