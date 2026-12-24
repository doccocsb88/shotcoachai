import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback } from 'react';
import { create } from 'zustand';

import { detectDeviceLocale, getIntlLocaleTag } from './deviceLocale';
import { en, type TranslationDictionary, type TranslationKey } from './locales/en';
import { ja } from './locales/ja';
import { ko } from './locales/ko';
import {
  type LanguagePreference,
  type SupportedLocale,
  type TranslationParams
} from './types';

const LANGUAGE_PREF_STORAGE_KEY = '@shotcoach/language_pref_v1';

const DICTIONARIES: Record<SupportedLocale, TranslationDictionary> = {
  en,
  ja,
  ko
};

function isValidLanguagePreference(value: unknown): value is LanguagePreference {
  return value === 'system' || value === 'en' || value === 'ja' || value === 'ko';
}

function interpolate(template: string, params?: TranslationParams): string {
  if (!params) return template;
  return template.replace(/\{\{(\w+)\}\}/g, (match, key: string) => {
    const value = params[key];
    return value === undefined || value === null ? match : String(value);
  });
}

export function translate(
  locale: SupportedLocale,
  key: TranslationKey,
  params?: TranslationParams
): string {
  const dict = DICTIONARIES[locale] ?? en;
  const raw = dict[key] ?? en[key] ?? key;
  return interpolate(raw, params);
}

interface LanguageStore {
  preference: LanguagePreference;
  systemLocale: SupportedLocale;
  locale: SupportedLocale;
  hydrated: boolean;
  hydrateLanguagePref: () => Promise<void>;
  setLanguagePreference: (preference: LanguagePreference) => Promise<void>;
}

const initialSystemLocale = detectDeviceLocale();
let hydratePromise: Promise<void> | null = null;

export const useLanguageStore = create<LanguageStore>((set, get) => ({
  preference: 'system',
  systemLocale: initialSystemLocale,
  locale: initialSystemLocale,
  hydrated: false,

  hydrateLanguagePref: async () => {
    if (get().hydrated) return;
    if (hydratePromise) return hydratePromise;

    hydratePromise = (async () => {
      const freshSystemLocale = detectDeviceLocale();
      try {
        const stored = await AsyncStorage.getItem(LANGUAGE_PREF_STORAGE_KEY);
        if (isValidLanguagePreference(stored)) {
          set({
            preference: stored,
            systemLocale: freshSystemLocale,
            locale: stored === 'system' ? freshSystemLocale : stored,
            hydrated: true
          });
          return;
        }
      } catch {
        // Fall back to system locale
      }
      set({
        preference: 'system',
        systemLocale: freshSystemLocale,
        locale: freshSystemLocale,
        hydrated: true
      });
    })().finally(() => {
      hydratePromise = null;
    });

    return hydratePromise;
  },

  setLanguagePreference: async preference => {
    const freshSystemLocale = detectDeviceLocale();
    const nextLocale = preference === 'system' ? freshSystemLocale : preference;
    set({
      preference,
      systemLocale: freshSystemLocale,
      locale: nextLocale
    });
    try {
      await AsyncStorage.setItem(LANGUAGE_PREF_STORAGE_KEY, preference);
    } catch {
      // Non-blocking storage fallback
    }
  }
}));

export function t(key: TranslationKey, params?: TranslationParams): string {
  return translate(useLanguageStore.getState().locale, key, params);
}

export type TranslateFn = (key: TranslationKey, params?: TranslationParams) => string;

export function useI18n(): {
  t: TranslateFn;
  locale: SupportedLocale;
  preference: LanguagePreference;
  systemLocale: SupportedLocale;
  intlLocale: string;
  setLanguagePreference: (preference: LanguagePreference) => Promise<void>;
} {
  const locale = useLanguageStore(state => state.locale);
  const preference = useLanguageStore(state => state.preference);
  const systemLocale = useLanguageStore(state => state.systemLocale);
  const setLanguagePreference = useLanguageStore(state => state.setLanguagePreference);

  const boundT = useCallback<TranslateFn>(
    (key, params) => translate(locale, key, params),
    [locale]
  );

  return {
    t: boundT,
    locale,
    preference,
    systemLocale,
    intlLocale: getIntlLocaleTag(locale),
    setLanguagePreference
  };
}
