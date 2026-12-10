import { Platform } from 'react-native';

export type LegalDocumentKey = 'privacyPolicy' | 'termsOfUse';

export const WEBSITE_URL = 'https://shotcoachai.web.app';

/** Bundled legal HTML — offline fallback when remote legal pages are unreachable. */
export const LEGAL_DOCUMENT_MODULES: Record<LegalDocumentKey, number> = {
  privacyPolicy:
    Platform.OS === 'android'
      ? require('../../assets/legal/privacy-policy-android.html')
      : require('../../assets/legal/privacy-policy.html'),
  termsOfUse: require('../../assets/legal/terms-of-use.html')
};

/** Live legal URLs hosted on shotcoachai.web.app (used by in-app WebView and store listings). */
export const LEGAL_URLS = {
  privacyPolicy:
    Platform.OS === 'android'
      ? `${WEBSITE_URL}/privacy-policy-android.html`
      : `${WEBSITE_URL}/privacy-policy.html`,
  termsOfUse: `${WEBSITE_URL}/terms-of-use.html`
} as const;

export const SUPPORT_EMAIL = 'mrhaihcmus@gmail.com';
