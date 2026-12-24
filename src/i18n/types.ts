export type SupportedLocale = 'en' | 'ja' | 'ko';

export type LanguagePreference = 'system' | SupportedLocale;

export type TranslationParams = Record<string, string | number>;
