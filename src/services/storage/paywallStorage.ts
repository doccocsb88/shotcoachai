import AsyncStorage from '@react-native-async-storage/async-storage';

import { type PaywallDesignVariant } from '../firebase/remoteConfigService';
import { isDebugUsageEnvironment } from '../user/usageLimits';

const PAYWALL_DESIGN_OVERRIDE_KEY = '@shotcoach/paywall_design_override';

let cachedOverride: PaywallDesignVariant | null | undefined = undefined;

function parseOverride(value: string | null): PaywallDesignVariant | null {
  if (value === 'v1' || value === 'v2') {
    return value;
  }
  return null;
}

export async function hydratePaywallDesignOverride(): Promise<PaywallDesignVariant | null> {
  try {
    const value = await AsyncStorage.getItem(PAYWALL_DESIGN_OVERRIDE_KEY);
    cachedOverride = parseOverride(value);
    return cachedOverride;
  } catch {
    cachedOverride = null;
    return null;
  }
}

export async function getPaywallDesignOverride(): Promise<PaywallDesignVariant | null> {
  if (cachedOverride !== undefined) {
    return cachedOverride;
  }
  return hydratePaywallDesignOverride();
}

export async function setPaywallDesignOverride(
  variant: PaywallDesignVariant | null
): Promise<void> {
  cachedOverride = variant;
  if (variant === null) {
    await AsyncStorage.removeItem(PAYWALL_DESIGN_OVERRIDE_KEY);
    return;
  }
  await AsyncStorage.setItem(PAYWALL_DESIGN_OVERRIDE_KEY, variant);
}

export function resolvePaywallDesignSync(
  remoteDesign: PaywallDesignVariant
): PaywallDesignVariant {
  if (!isDebugUsageEnvironment()) {
    return remoteDesign;
  }
  return cachedOverride ?? remoteDesign;
}

export async function resolvePaywallDesign(
  remoteDesign: PaywallDesignVariant
): Promise<PaywallDesignVariant> {
  if (!isDebugUsageEnvironment()) {
    return remoteDesign;
  }
  return (await getPaywallDesignOverride()) ?? remoteDesign;
}
