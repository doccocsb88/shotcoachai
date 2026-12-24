import { I18nManager, NativeModules, Platform } from 'react-native';

import { type SupportedLocale } from './types';

export function resolveSupportedLocale(rawLocale?: string | null): SupportedLocale {
  if (!rawLocale || typeof rawLocale !== 'string') {
    return 'en';
  }
  const normalized = rawLocale.trim().toLowerCase();
  if (!normalized) {
    return 'en';
  }
  const primarySubtag = normalized.split(/[-_]/)[0];
  if (primarySubtag === 'ja') return 'ja';
  if (primarySubtag === 'ko') return 'ko';
  return 'en';
}

function readRawDeviceLocale(): string | undefined {
  try {
    if (Platform.OS === 'ios') {
      const settings = NativeModules.SettingsManager?.settings as
        | { AppleLanguages?: unknown; AppleLocale?: unknown }
        | undefined;
      if (Array.isArray(settings?.AppleLanguages) && typeof settings.AppleLanguages[0] === 'string') {
        return settings.AppleLanguages[0];
      }
      if (typeof settings?.AppleLocale === 'string') {
        return settings.AppleLocale;
      }
    }

    if (Platform.OS === 'android') {
      const constants = I18nManager.getConstants?.() as
        | { localeIdentifier?: string | null }
        | undefined;
      if (typeof constants?.localeIdentifier === 'string' && constants.localeIdentifier.trim()) {
        return constants.localeIdentifier;
      }
      const legacyLocale = (
        NativeModules.I18nManager as { localeIdentifier?: string | null } | undefined
      )?.localeIdentifier;
      if (typeof legacyLocale === 'string' && legacyLocale.trim()) {
        return legacyLocale;
      }
    }
  } catch {
    // Fall back to Intl below
  }

  try {
    return Intl.DateTimeFormat().resolvedOptions().locale;
  } catch {
    return undefined;
  }
}

export function detectDeviceLocale(): SupportedLocale {
  return resolveSupportedLocale(readRawDeviceLocale());
}

export function getIntlLocaleTag(locale: SupportedLocale): string {
  switch (locale) {
    case 'ja':
      return 'ja-JP';
    case 'ko':
      return 'ko-KR';
    default:
      return 'en-US';
  }
}
